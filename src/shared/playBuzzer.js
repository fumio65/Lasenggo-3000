/**
 * app/turn-timer: the clock ticks and the time's-up alarm (app/timer-alarm,
 * app/alarm-sounds: a choice of loud repeating alarms + vibration since
 * 2026-12-08; was a short two-beep buzzer). Synthesized with the Web Audio API instead of an audio file —
 * no asset to bundle or fail to load, and it matches this app's
 * offline-first stance (ARCHITECTURE.md): nothing here depends on a
 * network round-trip or even a successful file fetch. (app/real-pour-sound:
 * the clink and rinse chime are now two small bundled recordings, with these
 * synthesized versions as the fallback; see DECISIONS.md.)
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
import { renderPour } from './pourSynth'
// app/real-pour-sound: recorded glass taps (CC0, see sounds/CREDITS.txt),
// bundled with the app, so still nothing is fetched from the network.
import clinkUrl from './sounds/clink.mp3'
import doneUrl from './sounds/done.mp3'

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
  if (!ctx) return
  ctx.resume().catch(() => {})
  loadSamples(ctx)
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

/** app/pour-sounds: a live liquid sound that plays until stopped, used for a
 * real pour, the Clean pump rinse, the hose fill, and the start screen's
 * connect moment. app/real-pour-sound: rendered from a model of real liquid
 * (ringing air bubbles + the stream + the glass's air column, pourSynth.js)
 * instead of plain filtered noise and sine "glugs", which sounded fake.
 *   rise:   seconds the glass takes to fill (pitch climbs over it, a pour);
 *           0 is a flat stream into a sink or container (a rinse), looped.
 *   volume: peak gain.
 * Returns stop({ ending }): ending 'clink' (a finished pour), 'done' (a
 * finished rinse) or nothing (just fades out). Never throws; silent if
 * audio is unavailable or still locked. */
export function startPourSound({ rise = 1.2, volume = 0.45, style = getPourStyle() } = {}) {
  // app/pour-sound-style: the group's pick in Menu → Pour sound.
  if (style === 'vibrate' || style === 'off') return () => {}
  if (style === 'classic') return startClassicPourSound({ rise, volume: volume * 0.7 })
  const ctx = getAudioContext()
  if (!ctx) return () => {}
  ctx.resume().catch(() => {})
  loadSamples(ctx)
  const now = ctx.currentTime + 0.01

  const source = ctx.createBufferSource()
  source.buffer = takePourBuffer(ctx, rise)
  source.loop = rise <= 0
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(volume, now + 0.03)
  source.connect(gain)
  gain.connect(ctx.destination)
  source.start(now)

  let stopped = false
  return function stop({ ending } = {}) {
    if (stopped) return
    stopped = true
    const t = ctx.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(gain.gain.value, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    try {
      source.stop(t + 0.22)
    } catch {
      // already stopped
    }
    if (ending === 'clink') playClink(ctx, t + 0.08)
    else if (ending === 'done') playDoneChime(ctx, t + 0.08)
  }
}

// app/pour-sound-style: which pour sound plays (Menu → Pour sound), saved
// on this phone like the alarm. 'vibrate' keeps the buzz, 'off' drops both.
const POUR_STYLE_KEY = 'lasenggo.pourSound'
export const POUR_STYLES = [
  { id: 'real', label: 'Realistic', hint: 'Bubbling pour, real glass clink' },
  { id: 'classic', label: 'Classic', hint: 'The first version: synth pour and chime' },
  { id: 'vibrate', label: 'Vibrate only', hint: 'No sound, the phone buzzes' },
  { id: 'off', label: 'Off', hint: 'No sound, no vibration' },
]
const DEFAULT_POUR_STYLE = 'real'

export function getPourStyle() {
  try {
    const id = localStorage.getItem(POUR_STYLE_KEY)
    return POUR_STYLES.some((s) => s.id === id) ? id : DEFAULT_POUR_STYLE
  } catch {
    return DEFAULT_POUR_STYLE
  }
}

export function setPourStyle(id) {
  try {
    localStorage.setItem(POUR_STYLE_KEY, id)
  } catch {
    // storage unavailable: the choice lasts until the app closes
  }
}

/** Preview for the Pour sound picker: a short pour ending on its clink, in
 * the given style ('vibrate' buzzes instead). Returns stop(). */
export function previewPourSound(style) {
  if (style === 'vibrate') {
    vibrate([200, 80, 200, 80, 60, 80, 60])
    return () => {}
  }
  const stop = startPourSound({ rise: 1.6, style })
  const timer = setTimeout(() => stop({ ending: 'clink' }), 1600)
  return () => {
    clearTimeout(timer)
    stop()
  }
}

// app/pour-sound-style 'classic': the first pour sound (2026-12-09), kept as
// a choice: looping band-passed noise with small sine "glugs" on top, and
// the synthesized clink/chime.
function startClassicPourSound({ rise, volume }) {
  const ctx = getAudioContext()
  if (!ctx) return () => {}
  ctx.resume().catch(() => {})
  const now = ctx.currentTime + 0.02

  const len = ctx.sampleRate * 2
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  if (rise > 0) {
    band.Q.value = 2.2
    band.frequency.setValueAtTime(550, now)
    band.frequency.exponentialRampToValueAtTime(1700, now + rise)
  } else {
    band.Q.value = 1.1
    band.frequency.setValueAtTime(900, now)
  }
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(volume, now + 0.08)
  noise.connect(band)
  band.connect(gain)
  gain.connect(ctx.destination)
  noise.start(now)

  const startedAt = now
  function glug(t) {
    const progress = rise > 0 ? Math.min(1, (t - startedAt) / rise) : 0.3
    const base = 260 + progress * 420
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(base, t)
    osc.frequency.exponentialRampToValueAtTime(base * 1.8, t + 0.05)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(volume * 0.38, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.07)
  }
  let nextGlug = now + 0.1
  function scheduleGlugs() {
    while (nextGlug < ctx.currentTime + 0.3) {
      glug(nextGlug)
      nextGlug += (rise > 0 ? 0.11 : 0.22) + Math.random() * 0.08
    }
  }
  scheduleGlugs()
  const glugTimer = setInterval(scheduleGlugs, 100)

  let stopped = false
  return function stop({ ending } = {}) {
    if (stopped) return
    stopped = true
    clearInterval(glugTimer)
    const t = ctx.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(gain.gain.value, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
    noise.stop(t + 0.25)
    if (ending === 'clink') playClink(ctx, t + 0.1, { synth: true })
    else if (ending === 'done') playDoneChime(ctx, t + 0.1, { synth: true })
  }
}

/** Renders the pour for a portion ahead of time (in idle time), so the
 * sound can start the instant the pump does. Call it when the portion is
 * picked; startPourSound renders on the spot if nothing is ready. */
export function preparePourSound(rise) {
  if (getPourStyle() !== 'real') return
  const ctx = getAudioContext()
  if (!ctx) return
  loadSamples(ctx)
  const key = pourKey(rise)
  if (pourCache.has(key)) return
  setTimeout(() => {
    if (!pourCache.has(key)) cachePour(key, buildPourBuffer(ctx, rise))
  }, 0)
}

// Rendered pours by length, so the same portion doesn't re-render while
// the pump is starting. Each one is used once and replaced in the
// background, so no two pours sound exactly alike.
const pourCache = new Map()
const POUR_CACHE_MAX = 6

function pourKey(rise) {
  return rise > 0 ? `fill:${rise.toFixed(2)}` : 'flat'
}

function cachePour(key, buffer) {
  pourCache.set(key, buffer)
  while (pourCache.size > POUR_CACHE_MAX) pourCache.delete(pourCache.keys().next().value)
}

function takePourBuffer(ctx, rise) {
  const key = pourKey(rise)
  const buffer = pourCache.get(key) ?? buildPourBuffer(ctx, rise)
  if (rise > 0) {
    pourCache.delete(key)
    setTimeout(() => cachePour(key, buildPourBuffer(ctx, rise)), 1500)
  } else {
    cachePour(key, buffer) // the rinse loop can be reused as is
  }
  return buffer
}

function buildPourBuffer(ctx, rise) {
  const sr = ctx.sampleRate
  let data
  if (rise > 0) {
    // A second past the expected end, in case the pump runs a little long.
    data = renderPour({ seconds: rise + 1, sampleRate: sr, fill: true, riseSeconds: rise })
  } else {
    // 5 s that loops without a seam: the extra half second is crossfaded
    // into the start.
    const loop = Math.floor(5 * sr)
    const fade = Math.floor(0.5 * sr)
    const raw = renderPour({ seconds: (loop + fade) / sr, sampleRate: sr, fill: false })
    data = raw.slice(0, loop)
    for (let i = 0; i < fade; i++) {
      const a = i / fade
      data[i] = raw[i] * a + raw[loop + i] * (1 - a)
    }
  }
  const buffer = ctx.createBuffer(1, data.length, sr)
  buffer.copyToChannel(data, 0)
  return buffer
}

// The recorded taps, decoded once. Until they're ready (or if decoding
// fails) the old synthesized versions play instead.
const samples = {}
let samplesRequested = false

function loadSamples(ctx) {
  if (samplesRequested) return
  samplesRequested = true
  ;[
    ['clink', clinkUrl],
    ['done', doneUrl],
  ].forEach(([name, url]) => {
    fetch(url)
      .then((res) => res.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        samples[name] = buffer
      })
      .catch((err) => console.warn(`Couldn't load the ${name} sound`, err))
  })
}

function playSample(ctx, name, at, peak) {
  const buffer = samples[name]
  if (!buffer) return false
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const g = ctx.createGain()
  g.gain.value = peak
  source.connect(g)
  g.connect(ctx.destination)
  source.start(at)
  return true
}

// A glass clink: two real glasses touching; synthesized partials if the
// recording isn't loaded yet.
function playClink(ctx, at, { synth = false } = {}) {
  if (!synth && playSample(ctx, 'clink', at, 0.6)) return
  ;[
    [2093, 0.14],
    [3136, 0.07],
  ].forEach(([freq, peak]) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak, at + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(at)
    osc.stop(at + 0.65)
  })
}

// Rinse finished: two glass taps, rising; sine notes as the fallback.
function playDoneChime(ctx, at, { synth = false } = {}) {
  if (!synth && playSample(ctx, 'done', at, 0.5)) return
  ;[
    [0, 784],
    [0.18, 1175],
  ].forEach(([offset, freq]) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    g.gain.setValueAtTime(0, at + offset)
    g.gain.linearRampToValueAtTime(0.25, at + offset + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, at + offset + 0.5)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(at + offset)
    osc.stop(at + offset + 0.55)
  })
}

/** app/connect-pour: the start screen's "connected" moment, a ~1.2s pour
 * ending in a clink, timed with the stream + filling glass animation. */
export function playPour() {
  const stop = startPourSound({ rise: 1.15 })
  setTimeout(() => stop({ ending: 'clink' }), 1150)
}
