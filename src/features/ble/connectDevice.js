import { Capacitor } from '@capacitor/core'
import { BleClient } from '@capacitor-community/bluetooth-le'
import { DEVICE_NAME, SERVICE_UUID } from './protocol'
import { disconnectOnPurpose, getRememberedDevice, handleDisconnected, markConnecting, markIdle, openLink } from './deviceLink'

/**
 * app/ble-connect: finds the Lasenggo 3000 device over Bluetooth and
 * connects to it. ble/esp32-link: once connected, deviceLink.js subscribes
 * to its STATUS notifications and handles every COMMAND write; a device
 * without the Lasenggo 3000 service (wrong firmware) counts as
 * 'connect-failed'.
 *
 * app/ble-reconnect-handling: every connection reports drops to
 * deviceLink.handleDisconnected, which retries on its own. `auto: true`
 * (app launch, Android only) tries the remembered device directly first,
 * which skips the scan when it's nearby, and never pops a Bluetooth prompt.
 *
 * Failures are thrown as ConnectError with a `code` the start screen turns
 * into a plain explanation:
 *   unsupported    - no Bluetooth on this phone/browser
 *   bluetooth-off  - Bluetooth is off and the user didn't turn it on
 *   permission     - Bluetooth permission was denied
 *   not-found      - searched, no Lasenggo 3000 nearby
 *   connect-failed - found it but couldn't connect
 *   cancelled      - the user stopped the search
 */

export { DEVICE_NAME }
const SCAN_TIMEOUT_MS = 12000

export class ConnectError extends Error {
  constructor(code, cause) {
    super(code)
    this.code = code
    this.cause = cause
  }
}

let stopActiveSearch = null

const DIRECT_CONNECT_TIMEOUT_MS = 5000
const BLUETOOTH_ON_WAIT_MS = 6000

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** Is Bluetooth on right now? Android asks the adapter (after initialize);
 * web asks the browser (false when the laptop's Bluetooth is off or it has
 * none). Never throws. */
export async function isBluetoothOn() {
  const platform = Capacitor.getPlatform()
  try {
    if (platform === 'web') return Boolean(await navigator.bluetooth?.getAvailability?.())
    await BleClient.initialize({ androidNeverForLocation: true })
    return await BleClient.isEnabled()
  } catch {
    return false
  }
}

async function waitUntilBluetoothOn(ms) {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (await BleClient.isEnabled().catch(() => false)) return true
    await sleep(300)
  }
  return false
}

/**
 * Calls onOn() once when Bluetooth comes on (the user switched it on in
 * the quick settings, or Windows settings), so the start screen can carry
 * on without another tap. Returns a stop function.
 */
export function watchForBluetoothOn(onOn) {
  let stopped = false
  const fire = () => {
    if (stopped) return
    stop()
    onOn()
  }
  const onAvailability = (e) => e?.value && fire()
  if (Capacitor.getPlatform() === 'web') navigator.bluetooth?.addEventListener?.('availabilitychanged', onAvailability)
  const timer = setInterval(async () => {
    if (await isBluetoothOn()) fire()
  }, 1200)
  function stop() {
    stopped = true
    clearInterval(timer)
    navigator.bluetooth?.removeEventListener?.('availabilitychanged', onAvailability)
  }
  return stop
}

/** Android: show the "turn on Bluetooth?" prompt and wait for the radio.
 * Resolves true once it's on. Web: always false (browsers can't). */
export async function turnOnBluetooth() {
  if (Capacitor.getPlatform() === 'web') return false
  try {
    await BleClient.initialize({ androidNeverForLocation: true })
    if (await BleClient.isEnabled()) return true
    await BleClient.requestEnable()
    return await waitUntilBluetoothOn(BLUETOOTH_ON_WAIT_MS)
  } catch {
    return false
  }
}

/** Android only: open the phone's Bluetooth settings. */
export function openBluetoothSettings() {
  return BleClient.openBluetoothSettings().catch(() => {})
}

export async function connectToDevice({ auto = false } = {}) {
  markConnecting()
  cancelled = false
  try {
    return await connect(auto)
  } catch (err) {
    markIdle()
    throw err
  }
}

let cancelled = false

async function connect(auto) {
  const platform = Capacitor.getPlatform()

  try {
    // neverForLocation matches the AndroidManifest declaration, so Android
    // 12+ doesn't ask for location permission just to scan.
    await BleClient.initialize({ androidNeverForLocation: true })
  } catch (err) {
    throw classify(err, 'unsupported')
  }

  if (platform === 'android') {
    let enabled = await BleClient.isEnabled().catch(() => false)
    if (!enabled && !auto) {
      // Shows Android's own "Allow Lasenggo to turn on Bluetooth?" prompt.
      // Not on an automatic launch-time connect: nobody asked yet.
      // requestEnable resolves on Allow, rejects on Deny. The radio takes a
      // second or two to actually come on after Allow, so wait for it
      // instead of checking once (checking straight away read "off").
      const allowed = await BleClient.requestEnable().then(
        () => true,
        () => false,
      )
      if (allowed) enabled = await waitUntilBluetoothOn(BLUETOOTH_ON_WAIT_MS)
    }
    if (!enabled) throw new ConnectError('bluetooth-off')
  }

  let deviceId
  let alreadyConnected = false
  const remembered = auto ? getRememberedDevice() : null
  if (remembered?.id && platform !== 'web') {
    try {
      await BleClient.connect(remembered.id, handleDisconnected, { timeout: DIRECT_CONNECT_TIMEOUT_MS })
      deviceId = remembered.id
      alreadyConnected = true
    } catch {
      // Not nearby under that id (or it changed): fall back to a scan.
    }
    if (cancelled) {
      if (alreadyConnected) await BleClient.disconnect(remembered.id).catch(() => {})
      throw new ConnectError('cancelled')
    }
  }

  if (alreadyConnected) {
    // skip the search
  } else if (platform === 'web') {
    // Browsers can't scan silently; Web Bluetooth always shows its own
    // device picker. Closing it counts as not found.
    try {
      // Web Bluetooth only lets the page use services listed up front.
      const device = await BleClient.requestDevice({ name: DEVICE_NAME, optionalServices: [SERVICE_UUID] })
      deviceId = device.deviceId
    } catch (err) {
      throw classify(err, 'not-found')
    }
  } else {
    deviceId = await scanForDevice()
  }

  if (!alreadyConnected) {
    try {
      await BleClient.connect(deviceId, handleDisconnected)
    } catch (err) {
      throw new ConnectError('connect-failed', err)
    }
  }
  try {
    await openLink(deviceId)
  } catch (err) {
    await BleClient.disconnect(deviceId).catch(() => {})
    throw new ConnectError('connect-failed', err)
  }
  return deviceId
}

/** Stops a search in progress; connectToDevice then rejects with
 * 'cancelled'. Safe to call when nothing is running. */
export function cancelSearch() {
  cancelled = true
  stopActiveSearch?.()
}

function scanForDevice() {
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (settle) => {
      if (done) return
      done = true
      stopActiveSearch = null
      clearTimeout(timer)
      BleClient.stopLEScan().catch(() => {})
      settle()
    }
    const timer = setTimeout(() => finish(() => reject(new ConnectError('not-found'))), SCAN_TIMEOUT_MS)
    stopActiveSearch = () => finish(() => reject(new ConnectError('cancelled')))
    BleClient.requestLEScan({ name: DEVICE_NAME }, (result) => {
      const id = result?.device?.deviceId
      if (id) finish(() => resolve(id))
    }).catch((err) => finish(() => reject(classify(err, 'not-found'))))
  })
}

function classify(err, fallback) {
  const message = String(err?.message || err || '').toLowerCase()
  if (message.includes('cancel')) return new ConnectError('not-found', err)
  if (message.includes('permission') || message.includes('denied')) return new ConnectError('permission', err)
  if (message.includes('disabled') || message.includes('not enabled') || message.includes('turned off')) {
    return new ConnectError('bluetooth-off', err)
  }
  // Web: Chrome reports the laptop's Bluetooth being off as "No Bluetooth
  // radio available" / "Bluetooth adapter not available". (A browser with
  // no Web Bluetooth at all says "API not available": still 'unsupported'.)
  if (message.includes('radio') || message.includes('adapter')) return new ConnectError('bluetooth-off', err)
  if (message.includes('not supported') || message.includes('unsupported') || message.includes('not available')) {
    return new ConnectError('unsupported', err)
  }
  return new ConnectError(fallback, err)
}

/** Disconnects on purpose (Menu → Disconnect, or going back to the start
 * screen to switch modes): no reconnect, no auto-connect next launch.
 * Never throws. */
export function disconnectDevice() {
  return disconnectOnPurpose().catch(() => {})
}
