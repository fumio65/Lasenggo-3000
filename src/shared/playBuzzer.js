/**
 * app/turn-timer: the clock ticks and the time's-up alarm (app/timer-alarm,
 * app/alarm-sounds: a choice of loud repeating alarms + vibration since
 * 2026-12-08; was a short two-beep buzzer). Synthesized with the Web Audio API instead of an audio file —
 * no asset to bundle or fail to load, and it matches this app's
 * offline-first stance (ARCHITECTURE.md): nothing here depends on a
 * network round-trip or even a successful file fetch.
 *
 * One `AudioContext` is created lazily and reused across calls (creating
 * a new one per beep is wasteful and some browsers cap how many can
 * exist at once); `resume()` is called every time since a context
 * created or left suspended by browser autoplay policy needs an explicit
 * resume from within a user-gesture call stack, which this always is
 * (the turn timer's own tick, triggered by a Pass/Pour the person just
 * made).
 */
import { vibrate } from './vibrate'

let audioCtx = null

function getAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return null
    audioCtx = new Ctx()
  }
  return audioCtx
}

/** app/turn-timer (ticking): one short clock tick per second while the
 * turn timer runs. Alternates a higher "tick" and lower "tock" so it reads
 * as a clock rather than a metronome beep. `urgent` (the last 5 seconds)
 * makes it higher and louder to build tension before the buzzer. A sine
 * wave with a very short decay sounds like a click, not a tone, and stays
 * quieter than the buzzer so the buzzer still stands out. */
export function playTick(isTock = false, urgent = false) {
  const ctx = getAudioContext()
  if (!ctx) return
  ctx.resume().catch(() => {})
  const now = ctx.currentTime
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.value = urgent ? (isTock ? 1500 : 1800) : isTock ? 900 : 1200
  const peak = urgent ? 0.22 : 0.12
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(peak, now + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(now)
  oscillator.stop(now + 0.07)
}

/** app/drink-timer-default: one gentle heads-up at 30s left: two soft
 * rising notes and a short buzz, a warning well below the alarm. */
export function playHeadsUp() {
  vibrate(150)
  const ctx = getAudioContext()
  if (!ctx) return
  ctx.resume().catch(() => {})
  const now = ctx.currentTime
  ;[
    [0, 880],
    [0.16, 1175],
  ].forEach(([offset, freq]) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0, now + offset)
    gain.gain.linearRampToValueAtTime(0.3, now + offset + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.45)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now + offset)
    osc.stop(now + offset + 0.5)
  })
}

/** Creates/resumes the shared AudioContext from inside a tap. Android's
 * WebView (and mobile browsers) keep audio suspended until a user gesture,
 * and the ticks themselves fire from a timer, not a tap. Calling this when
 * the person picks a timer duration unlocks sound for the ticks after it. */
export function primeAudio() {
  const ctx = getAudioContext()
  if (ctx) ctx.resume().catch(() => {})
}

// app/timer-alarm: the time's-up alarm. One "cycle" is ~1.5–2.2s of sound
// plus a vibration; startAlarm() repeats it until stopped. app/alarm-sounds:
// the group picks which sound (saved on this phone), all synthesized here
// like everything else in this file, so nothing to download.
const ALARM_VIBRATION = [500, 150, 500, 150, 900]
const ALARM_REPEAT_MS = 3200
const ALARM_MAX_MS = 2 * 60 * 1000
const SOUND_KEY = 'lasenggo.alarmSound'

export const ALARM_SOUNDS = [
  { id: 'siren', label: 'Siren', hint: 'Fast two-tone, very loud' },
  { id: 'digital', label: 'Digital clock', hint: 'Classic beep-beep-beep-beep' },
  { id: 'bell', label: 'School bell', hint: 'Rapid ringing bell' },
  { id: 'horn', label: 'Air horn', hint: 'Big, low and brassy' },
  { id: 'buzzer', label: 'Game buzzer', hint: 'Wrong-answer buzz' },
  { id: 'chime', label: 'Chime', hint: 'Gentle, rising notes' },
  { id: 'vibrate', label: 'Vibrate only', hint: 'No sound' },
]
const DEFAULT_SOUND = 'siren'

export function getAlarmSound() {
  try {
    const id = localStorage.getItem(SOUND_KEY)
    return ALARM_SOUNDS.some((s) => s.id === id) ? id : DEFAULT_SOUND
  } catch {
    return DEFAULT_SOUND
  }
}

export function setAlarmSound(id) {
  try {
    localStorage.setItem(SOUND_KEY, id)
  } catch {
    // Not saved: the choice lasts until the app closes.
  }
}

// Loud but clean: everything goes through a compressor, which raises how
// loud it sounds without the clipping a plain gain boost causes. It still
// follows the phone's media volume.
function alarmOutput(ctx) {
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -18
  compressor.knee.value = 6
  compressor.ratio.value = 8
  compressor.attack.value = 0.002
  compressor.release.value = 0.1
  const master = ctx.createGain()
  master.gain.value = 1
  compressor.connect(master)
  master.connect(ctx.destination)
  return { input: compressor, master }
}

/** One note. `decay` true = struck (fades out), false = held at `peak`. */
function note(ctx, out, oscillators, { at, dur, freq, type = 'square', peak = 0.9, decay = false, attack = 0.008 }) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(peak, at + attack)
  if (decay) {
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  } else {
    gain.gain.setValueAtTime(peak, Math.max(at + attack, at + dur - 0.012))
    gain.gain.linearRampToValueAtTime(0, at + dur)
  }
  osc.connect(gain)
  gain.connect(out)
  osc.start(at)
  osc.stop(at + dur + 0.01)
  oscillators.push(osc)
}

// Each sound schedules one cycle starting at t0.
const PATTERNS = {
  siren(ctx, out, oscs, t0) {
    for (let b = 0; b < 3; b++) {
      for (let t = 0; t < 4; t++) {
        note(ctx, out, oscs, { at: t0 + b * 0.69 + t * 0.11, dur: 0.11, freq: t % 2 ? 1280 : 960 })
      }
    }
  },
  digital(ctx, out, oscs, t0) {
    for (let g = 0; g < 3; g++) {
      for (let i = 0; i < 4; i++) {
        note(ctx, out, oscs, { at: t0 + g * 0.65 + i * 0.1, dur: 0.06, freq: 2050, peak: 0.8 })
      }
    }
  },
  bell(ctx, out, oscs, t0) {
    // A clapper hitting fast: short struck notes with a bright overtone.
    for (let i = 0; i < 26; i++) {
      const at = t0 + i * 0.07
      note(ctx, out, oscs, { at, dur: 0.12, freq: 1480, type: 'triangle', peak: 0.9, decay: true, attack: 0.002 })
      note(ctx, out, oscs, { at, dur: 0.08, freq: 3720, type: 'sine', peak: 0.35, decay: true, attack: 0.002 })
    }
  },
  horn(ctx, out, oscs, t0) {
    for (const [start, dur] of [
      [0, 0.7],
      [0.95, 0.9],
    ]) {
      for (const freq of [233, 294, 349]) {
        note(ctx, out, oscs, { at: t0 + start, dur, freq, type: 'sawtooth', peak: 0.55, attack: 0.03 })
      }
    }
  },
  buzzer(ctx, out, oscs, t0) {
    for (const start of [0, 0.85]) {
      note(ctx, out, oscs, { at: t0 + start, dur: 0.65, freq: 110, type: 'sawtooth', peak: 0.9, attack: 0.01 })
      note(ctx, out, oscs, { at: t0 + start, dur: 0.65, freq: 147, type: 'square', peak: 0.6, attack: 0.01 })
    }
  },
  chime(ctx, out, oscs, t0) {
    const notes = [1047, 1319, 1568, 2093] // C6 E6 G6 C7
    for (let r = 0; r < 2; r++) {
      notes.forEach((freq, i) => {
        note(ctx, out, oscs, { at: t0 + r * 1.0 + i * 0.18, dur: 0.7, freq, type: 'sine', peak: 0.9, decay: true, attack: 0.005 })
      })
    }
  },
  vibrate() {},
}

/**
 * Plays one alarm cycle and vibrates. `sound` defaults to the saved
 * choice; pass one to preview it (with { vibrate: false } to keep a
 * preview from buzzing). Returns stop(). Never throws.
 */
export function playBuzzer(sound = getAlarmSound(), { vibrate: withVibration = true } = {}) {
  const stopVibration = withVibration ? vibrate(ALARM_VIBRATION) : () => {}
  const pattern = PATTERNS[sound] ?? PATTERNS[DEFAULT_SOUND]
  const ctx = getAudioContext()
  if (!ctx || sound === 'vibrate') return stopVibration
  ctx.resume().catch(() => {})
  const { input, master } = alarmOutput(ctx)
  const oscillators = []
  pattern(ctx, input, oscillators, ctx.currentTime + 0.02)
  return () => {
    stopVibration()
    const now = ctx.currentTime
    master.gain.setValueAtTime(master.gain.value, now)
    master.gain.linearRampToValueAtTime(0, now + 0.03)
    oscillators.forEach((o) => {
      try {
        o.stop(now + 0.04)
      } catch {
        // already stopped
      }
    })
  }
}

/** Starts the repeating time's-up alarm (saved sound + vibration every
 * ~3s) until stop() is called. Stops by itself after 2 minutes so a
 * forgotten phone doesn't sound forever. */
export function startAlarm() {
  let stopCycle = playBuzzer()
  const startedAt = Date.now()
  const timer = setInterval(() => {
    if (Date.now() - startedAt >= ALARM_MAX_MS) {
      stop()
      return
    }
    stopCycle = playBuzzer()
  }, ALARM_REPEAT_MS)
  function stop() {
    clearInterval(timer)
    stopCycle()
  }
  return stop
}
