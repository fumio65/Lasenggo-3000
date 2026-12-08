import { useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'
import { BleClient, dataViewToText, textToDataView } from '@capacitor-community/bluetooth-le'
import { COMMAND_CHAR_UUID, Command, SERVICE_UUID, STATUS_CHAR_UUID } from './protocol'

/**
 * ble/esp32-link: the one live connection to the Lasenggo 3000, shared by
 * every screen (only one device at a time, per the single-station MVP).
 *
 * connectDevice.js finds and connects; this module then subscribes to the
 * STATUS characteristic, is the only place that writes COMMANDs, and owns
 * what happens when the link drops (app/ble-reconnect-handling):
 *
 *   connection: 'idle'          not connected, nothing in progress
 *               'connecting'    a search/connect started from the start screen
 *               'connected'
 *               'reconnecting'  dropped unexpectedly; retrying on its own
 *               'lost'          retries ran out; waiting for Try again /
 *                               Continue by hand
 *
 * A drop the user asked for (disconnectOnPurpose) goes straight to 'idle'.
 * After "Continue by hand" or a disconnect, `lastDeviceId` stays set, so
 * retryReconnect() can bring the same device back in one tap (App then
 * switches back to device mode on the 'reconnected' event).
 * Screens read { deviceId, status, connection, droppedDuringPour } with
 * useDeviceLink(); onLinkEvent() reports 'lost' / 'reconnected' moments for
 * toasts and vibration.
 */

const RECONNECT_WINDOW_MS = 20000
const RECONNECT_ATTEMPT_TIMEOUT_MS = 6000
const RECONNECT_PAUSE_MS = 1500
const REMEMBER_KEY = 'lasenggo.lastDevice'

let link = {
  deviceId: null,
  status: null,
  connection: 'idle',
  // The device to reconnect to: the last one connected this run, or on
  // Android the one remembered from earlier (web can't reconnect to a
  // device it hasn't picked since the page loaded).
  lastDeviceId: Capacitor.getPlatform() !== 'web' ? (readRemembered()?.id ?? null) : null,
  // True if the drop cut off a pour in progress (the firmware stops the
  // pump on disconnect; nothing was logged).
  droppedDuringPour: false,
}
const storeListeners = new Set()
const statusListeners = new Set()
const eventListeners = new Set()
let pourInFlight = false
let retryToken = 0

function update(patch) {
  link = { ...link, ...patch }
  storeListeners.forEach((l) => l())
}

function emit(event) {
  eventListeners.forEach((l) => l(event))
}

function handleStatus(raw) {
  const status = String(raw || '').trim().toUpperCase()
  if (!status) return
  update({ status })
  statusListeners.forEach((l) => l(status))
}

// ---------------------------------------------------------------- remembered device

function readRemembered() {
  try {
    return JSON.parse(localStorage.getItem(REMEMBER_KEY)) || null
  } catch {
    return null
  }
}

/** { id, autoConnect } of the last Lasenggo 3000 used on this phone, or null. */
export function getRememberedDevice() {
  return readRemembered()
}

function rememberDevice(id) {
  try {
    localStorage.setItem(REMEMBER_KEY, JSON.stringify({ id, autoConnect: true }))
  } catch {
    // Storage unavailable: auto-connect just won't happen next time.
  }
}

/** Stop connecting on launch (the user chose manual, or disconnected on purpose). */
export function setAutoConnect(on) {
  const saved = getRememberedDevice()
  if (!saved) return
  try {
    localStorage.setItem(REMEMBER_KEY, JSON.stringify({ ...saved, autoConnect: on }))
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------- connect / drop

export function markConnecting() {
  retryToken += 1
  update({ connection: 'connecting' })
}

export function markIdle() {
  update({ connection: 'idle', deviceId: null, status: null })
}

/** Called right after BleClient.connect. Throws if the device isn't
 * running Lasenggo 3000 firmware (no service), so the caller can disconnect. */
export async function openLink(deviceId) {
  const services = await BleClient.getServices(deviceId)
  const hasService = services.some((s) => String(s.uuid).toLowerCase() === SERVICE_UUID)
  if (!hasService) throw new Error('Lasenggo 3000 service not found on this device')
  await BleClient.startNotifications(deviceId, SERVICE_UUID, STATUS_CHAR_UUID, (value) =>
    handleStatus(dataViewToText(value)),
  )
  update({ deviceId, lastDeviceId: deviceId, status: null, connection: 'connected', droppedDuringPour: false })
  rememberDevice(deviceId)
  try {
    handleStatus(dataViewToText(await BleClient.read(deviceId, SERVICE_UUID, STATUS_CHAR_UUID)))
  } catch {
    // The next notification will fill it in.
  }
}

/** Pass as BleClient.connect's onDisconnect for every connection. */
export function handleDisconnected(deviceId) {
  // Internal clean-ups while connecting/reconnecting fire this too.
  if (link.connection === 'connecting' || link.connection === 'reconnecting') return
  // Only a drop of the device we're linked to right now counts. A
  // disconnect on purpose clears deviceId first, so its callback (which
  // arrives a moment later on web) is ignored here instead of being taken
  // for a drop and starting a hidden reconnect.
  if (!link.deviceId || deviceId !== link.deviceId) return
  const wasPouring = pourInFlight
  update({ deviceId: null, status: null })
  statusListeners.forEach((l) => l('DISCONNECTED'))
  update({ connection: 'reconnecting', lastDeviceId: deviceId, droppedDuringPour: wasPouring })
  emit('lost')
  runReconnect(deviceId)
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function runReconnect(deviceId) {
  const token = ++retryToken
  // First Bluetooth use this launch (a one-tap Reconnect straight after
  // opening the app); harmless if already done.
  await BleClient.initialize({ androidNeverForLocation: true }).catch(() => {})
  const deadline = Date.now() + RECONNECT_WINDOW_MS
  while (token === retryToken && Date.now() < deadline) {
    try {
      await BleClient.connect(deviceId, handleDisconnected, { timeout: RECONNECT_ATTEMPT_TIMEOUT_MS })
      if (token !== retryToken) {
        await BleClient.disconnect(deviceId).catch(() => {})
        return
      }
      await openLink(deviceId)
      emit('reconnected')
      return
    } catch {
      await BleClient.disconnect(deviceId).catch(() => {})
      if (token === retryToken) await sleep(RECONNECT_PAUSE_MS)
    }
  }
  if (token === retryToken) update({ connection: 'lost' })
}

/** "Try again" after the automatic retries ran out, or the one-tap
 * Reconnect from manual mode. */
export function retryReconnect() {
  const id = link.lastDeviceId
  if (!id || link.connection === 'connected') return
  update({ connection: 'reconnecting' })
  runReconnect(id)
}

/** "Continue by hand": stop retrying. The caller switches to manual mode. */
export function stopReconnecting() {
  retryToken += 1
  update({ connection: 'idle', droppedDuringPour: false })
}

/** Menu → Disconnect: no reconnect, no auto-connect next launch. */
export async function disconnectOnPurpose() {
  retryToken += 1
  setAutoConnect(false)
  const id = link.deviceId
  // Safety: stop the pump before letting go (needs the link still open).
  if (id) await stopDevice()
  // Clear the link before disconnecting, so handleDisconnected ignores the
  // callback this triggers. lastDeviceId stays, for one-tap Reconnect.
  update({ connection: 'idle', deviceId: null, status: null, droppedDuringPour: false })
  statusListeners.forEach((l) => l('DISCONNECTED'))
  if (id) await BleClient.disconnect(id).catch(() => {})
}

// ---------------------------------------------------------------- reading state

export function isLinked() {
  return Boolean(link.deviceId)
}

/** Calls listener(status) for every STATUS the device sends (and
 * 'DISCONNECTED' if it drops). Returns an unsubscribe function. */
export function onDeviceStatus(listener) {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

/** Calls listener('lost' | 'reconnected'). Returns an unsubscribe function. */
export function onLinkEvent(listener) {
  eventListeners.add(listener)
  return () => eventListeners.delete(listener)
}

/** { deviceId, status, connection, lastDeviceId, droppedDuringPour } —
 * re-renders when any of them changes. */
export function useDeviceLink() {
  return useSyncExternalStore(
    (cb) => {
      storeListeners.add(cb)
      return () => storeListeners.delete(cb)
    },
    () => link,
  )
}

// ---------------------------------------------------------------- commands

export async function sendCommand(text) {
  if (!link.deviceId) throw new Error('not-connected')
  await BleClient.write(link.deviceId, SERVICE_UUID, COMMAND_CHAR_UUID, textToDataView(text))
}

// Longest a pour can take: the firmware's 3-minute pump cap plus settling.
const POUR_TIMEOUT_MS = 200000

/**
 * Sends POUR:<ml> and waits for how it ended:
 *   'POURED'  - the drink is in the cup
 *   'NO_CUP'  - refused, nothing poured
 *   'STOPPED' - stopped early (Stop button, or the cup was lifted)
 * Rejects with Error('disconnected' | 'timeout' | 'not-connected') or a
 * write error. The listener is attached before the write, so a fast
 * NO_CUP can't be missed.
 */
export function pourOnDevice(ml) {
  return new Promise((resolve, reject) => {
    let done = false
    pourInFlight = true
    const finish = (fn) => {
      if (done) return
      done = true
      pourInFlight = false
      unsubscribe()
      clearTimeout(timer)
      fn()
    }
    const unsubscribe = onDeviceStatus((status) => {
      if (status === 'POURED' || status === 'NO_CUP' || status === 'STOPPED') finish(() => resolve(status))
      else if (status === 'DISCONNECTED') finish(() => reject(new Error('disconnected')))
    })
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), POUR_TIMEOUT_MS)
    sendCommand(Command.pour(ml)).catch((err) => finish(() => reject(err)))
  })
}

/** Stops a pour or a clean cycle. Never throws. */
export function stopDevice() {
  return sendCommand(Command.stop()).catch((err) => console.error('Failed to send STOP', err))
}
