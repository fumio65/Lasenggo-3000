import { deleteAllLocalData } from '../storage/resetQueries'
import { deleteRemoteDataBefore, markRemoteResetPending } from '../sync/remoteReset'
import { clearPumpNeedsCleaning } from '../pour/pumpCleanReminder'
import { resetTheme } from '../theme/themeStore'
import { resetPortions } from '../pour/portions'

/**
 * app/reset-all-data: erases sessions/history, people, saved drinks, the
 * pump clean reminder and the theme, on this phone and in the online
 * backup. (Who's joining's unsaved draft lives in App state; App clears it.)
 *
 * Order matters for "nothing comes back":
 * 1. Mark the online delete as pending, so even if the app is closed
 *    mid-reset, the next pull deletes online data instead of re-downloading.
 * 2. Wipe this phone.
 * 3. Try the online delete now; if it fails (offline, permissions), it
 *    stays pending and is retried before every pull.
 *
 * Returns { remote: 'deleted' | 'pending' }.
 */
export async function resetAllData() {
  const resetAt = new Date().toISOString()
  markRemoteResetPending(resetAt)
  await deleteAllLocalData()
  clearPumpNeedsCleaning()
  resetTheme()
  resetPortions() // app/custom-portions: the group's own portion sizes
  const remote = await deleteRemoteDataBefore(resetAt)
  return { remote: remote.ok ? 'deleted' : 'pending' }
}
