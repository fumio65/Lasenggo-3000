import { useSyncExternalStore } from 'react'

/**
 * app/pump-clean-reminder: remembers that the pump has had drink through it
 * since its last rinse, so the app can (a) only offer "Clean the pump?"
 * after a session that actually poured with the device, and (b) keep
 * reminding on the start screen and Who's joining until a rinse finishes.
 *
 * Set on the first device pour of a session (startPour), not at session
 * end, so it still holds if the app is closed mid-session. Cleared when a
 * rinse runs to the end in CleanPumpDialog, or by "Already cleaned".
 *
 * localStorage, not SQLite: per-phone UI state with nothing to sync, read
 * synchronously on the first screen. Storage errors just mean no reminder.
 */

const STORAGE_KEY = 'lasenggo.pumpNeedsCleaning'

/** Whether pours in this mode go through the pump. Dev builds simulate it. */
export function poursUsePump(mode) {
  return mode === 'hardware' || import.meta.env.DEV
}

let state = load()
const listeners = new Set()

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function set(next) {
  state = next
  try {
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage unavailable: the reminder still works for this run.
  }
  listeners.forEach((l) => l())
}

/** Called on every pour; only the first one since the last rinse writes.
 * `sessionId` lets resuming that same session skip the "clean first" gate
 * (the drink in the hose is that session's own). */
export function markPumpUsed(mode, sessionName = '', sessionId = null) {
  if (!poursUsePump(mode) || state) return
  set({ since: new Date().toISOString(), sessionName: sessionName || '', sessionId: sessionId ?? null })
}

/** The current reminder ({ since, sessionName, sessionId }) or null. */
export function getPumpReminder() {
  return state
}

/** True if the pump is dirty from this exact session (resume needs no rinse). */
export function reminderIsFor(sessionId) {
  return state != null && sessionId != null && state.sessionId === sessionId
}

export function clearPumpNeedsCleaning() {
  if (state) set(null)
}

export function pumpNeedsCleaning() {
  return state != null
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** { since, sessionName, sessionId } while the pump needs a rinse, else null. */
export function usePumpCleanReminder() {
  return useSyncExternalStore(subscribe, () => state)
}

/** "after Jojo's Birthday" / "after your last session", plus when. */
export function describeReminder(reminder) {
  const what = reminder.sessionName ? reminder.sessionName : 'your last session'
  const since = new Date(reminder.since)
  const days = Math.floor((startOfDay(new Date()) - startOfDay(since)) / 86400000)
  const when = days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
  return { what, when }
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
