/**
 * app/drink-timer-default: the drink timer is on by default (3:00) so a
 * drinker who forgets gets reminded. Whatever the group last picked, on
 * Who's joining or mid-session, becomes the default for the next session
 * (saved on this phone). null = Off.
 */
const KEY = 'lasenggo.drinkTimer'
export const DEFAULT_DRINK_TIMER = 180
export const DRINK_TIMER_PRESETS = [60, 120, 180, 300]
// The custom dial goes up to 59:55.
export const DRINK_TIMER_MAX = 59 * 60 + 55

export function getDrinkTimer() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw == null) return DEFAULT_DRINK_TIMER
    if (raw === 'off') return null
    const n = Number(raw)
    return Number.isFinite(n) && n > 0 ? Math.min(n, DRINK_TIMER_MAX) : DEFAULT_DRINK_TIMER
  } catch {
    return DEFAULT_DRINK_TIMER
  }
}

export function setDrinkTimer(seconds) {
  try {
    localStorage.setItem(KEY, seconds == null ? 'off' : String(seconds))
  } catch {
    // Not saved: lasts until the app closes.
  }
}

/** 180 → "3:00", 75 → "1:15", 9 → "0:09". */
export function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Short label for a preset/setting: 120 → "2 min", 90 → "1:30", null → "Off". */
export function formatDuration(seconds) {
  if (seconds == null) return 'Off'
  return seconds % 60 === 0 ? `${seconds / 60} min` : formatClock(seconds)
}
