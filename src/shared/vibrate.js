import { Capacitor } from '@capacitor/core'
import { Haptics } from '@capacitor/haptics'

/**
 * Vibrates the phone in a pattern: [on, off, on, off, ...] in milliseconds,
 * the same shape as navigator.vibrate.
 *
 * On the Android app this uses the Capacitor Haptics plugin, because the
 * Android WebView doesn't reliably support navigator.vibrate. Haptics only
 * takes one duration at a time, so the pattern is played as timed pulses.
 * In a browser it falls back to navigator.vibrate (works in Chrome on
 * Android; desktop browsers just do nothing). Never throws.
 *
 * Returns a function that stops a pattern still playing (e.g. the turn
 * moved on before the alarm finished).
 */
export function vibrate(pattern) {
  const steps = Array.isArray(pattern) ? pattern : [pattern]

  if (Capacitor.getPlatform() === 'web') {
    try {
      navigator.vibrate?.(steps)
    } catch {
      // not supported
    }
    return () => {
      try {
        navigator.vibrate?.(0)
      } catch {
        // not supported
      }
    }
  }

  const timers = []
  let at = 0
  steps.forEach((ms, i) => {
    if (i % 2 === 0 && ms > 0) {
      timers.push(setTimeout(() => Haptics.vibrate({ duration: ms }).catch(() => {}), at))
    }
    at += ms
  })
  return () => timers.forEach(clearTimeout)
}

/** app/pour-sounds: a steady pulsing buzz for as long as something runs
 * (the pump), as short pulses so it can stop the moment it's told to:
 * Haptics can't cancel a long vibration already started. Stops by itself
 * after maxMs. Returns stop(). */
export function startRumble({ pulseMs = 110, gapMs = 70, maxMs = 30000 } = {}) {
  const startedAt = Date.now()
  let timer = null
  let stopped = false
  function pulse() {
    if (stopped || Date.now() - startedAt > maxMs) return
    vibrate(pulseMs)
    timer = setTimeout(pulse, pulseMs + gapMs)
  }
  pulse()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
