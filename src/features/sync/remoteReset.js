import { supabase } from './supabaseClient'
import { getDeviceId } from './auth'

/**
 * app/reset-all-data: the online half of "Reset all data". Deletes this
 * device's rows in Supabase that existed at the moment of the reset, so a
 * later pull (pull.js) can't bring the wiped data back.
 *
 * Only rows from before `resetAt` are deleted (sessions by started_at,
 * people / saved drinks by created_at), so a retry that runs after new
 * sessions were already recorded and pushed never touches them.
 *
 * Supabase returns no error when RLS silently filters a delete to zero
 * rows, so success is checked by counting what's left afterwards, not by
 * the absence of an error.
 *
 * While a remote reset is pending (offline, or the delete didn't stick),
 * the marker below stays in localStorage and pull.js skips pulling
 * entirely, retrying this first. The phone is already wiped either way.
 */

const PENDING_KEY = 'lasenggo.remoteResetPending'
const CHUNK = 100

export function markRemoteResetPending(resetAt) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ resetAt }))
  } catch {
    // Storage unavailable: nothing to persist the retry with.
  }
}

export function getPendingRemoteReset() {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function clearPendingRemoteReset() {
  try {
    localStorage.removeItem(PENDING_KEY)
  } catch {
    // ignore
  }
}

async function deleteIn(table, column, ids) {
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { error } = await supabase.from(table).delete().in(column, ids.slice(i, i + CHUNK))
    if (error) throw error
  }
}

/**
 * Deletes everything this device had online before `resetAt`. Returns
 * { ok: true } once nothing from before the reset is left, otherwise
 * { ok: false, reason } and the reset stays pending.
 */
export async function deleteRemoteDataBefore(resetAt) {
  if (!supabase) {
    // Sync was never configured: there is no online copy to delete.
    clearPendingRemoteReset()
    return { ok: true, reason: 'not-configured' }
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'offline' }
  }
  const deviceId = await getDeviceId()
  if (!deviceId) return { ok: false, reason: 'not-signed-in' }

  try {
    const { data: oldSessions, error: listError } = await supabase
      .from('sessions')
      .select('id')
      .eq('device_id', deviceId)
      .lt('started_at', resetAt)
    if (listError) throw listError
    const sessionIds = (oldSessions ?? []).map((s) => s.id)

    // Children before parents (Supabase has foreign keys): events and
    // drinks, then participants (events and people reference them / they
    // reference people), then sessions, then the roster tables.
    if (sessionIds.length) {
      await deleteIn('events', 'session_id', sessionIds)
      await deleteIn('drinks', 'session_id', sessionIds)
      await deleteIn('participants', 'session_id', sessionIds)
      await deleteIn('sessions', 'id', sessionIds)
    }
    for (const table of ['people', 'saved_drinks']) {
      const { error } = await supabase.from(table).delete().eq('device_id', deviceId).lt('created_at', resetAt)
      if (error) throw error
    }

    // Verify: RLS can turn a delete into a silent no-op.
    const left = await Promise.all([
      supabase.from('sessions').select('id', { count: 'exact', head: true }).eq('device_id', deviceId).lt('started_at', resetAt),
      supabase.from('people').select('id', { count: 'exact', head: true }).eq('device_id', deviceId).lt('created_at', resetAt),
      supabase.from('saved_drinks').select('id', { count: 'exact', head: true }).eq('device_id', deviceId).lt('created_at', resetAt),
    ])
    const failed = left.find((r) => r.error)
    if (failed) throw failed.error
    const remaining = left.reduce((n, r) => n + (r.count ?? 0), 0)
    if (remaining > 0) {
      console.warn(`Remote reset left ${remaining} rows (delete not permitted?); will retry`)
      return { ok: false, reason: 'not-deleted' }
    }

    clearPendingRemoteReset()
    return { ok: true }
  } catch (err) {
    console.error('Remote reset failed; will retry before the next pull', err)
    return { ok: false, reason: 'error', error: err }
  }
}

/** Called before every pull: finishes a pending reset first. */
export async function retryPendingRemoteReset() {
  const pending = getPendingRemoteReset()
  if (!pending) return { ok: true }
  return deleteRemoteDataBefore(pending.resetAt)
}
