import { getPourStyle, preparePourSound, startPourSound } from '../../shared/playBuzzer'
import { startRumble, vibrate } from '../../shared/vibrate'

// The firmware's calibrated flow (ML_PER_SEC in the sketch, 385 diaphragm
// pump). Keep the two equal: the pump runs ml / ML_PER_SEC seconds, and the
// pour sound paces its pitch and ends on the same number.
const PUMP_ML_PER_SEC = 29.4

// fw-sync: the sound starts when the app hears POURING, a Bluetooth hop
// after the pump really started, and the phone's audio adds its own delay.
// Ending on POURED would add a second hop, so a pour's sound ends by
// itself this much before its expected end (the fade-out covers the rest).
// POURED or STOPPED still end it if they come first.
const LINK_LAG_MS = 250

/**
 * app/pour-sounds: what the phone does while the pump runs.
 *   pour:  a filling-glass sound (pitch rises over the pour's expected
 *          time) and a pulsing buzz the whole time.
 *   clean: a flat running-water sound, quieter, and one buzz at the start
 *          (a 10-20s buzz would be too much).
 * Returns finish(outcome): 'done' ends a pour on a clink, a rinse on a
 * chime, plus two short taps; 'stopped' (stopped early, no cup) cuts the
 * sound with one tap; nothing (screen closed) just fades it out.
 */
export function startPourFeedback({ kind = 'pour', ml = 30 } = {}) {
  const isPour = kind === 'pour'
  // app/pour-sound-style: 'off' also skips the buzz (startPourSound already
  // stays silent for 'vibrate' and 'off').
  const buzz = getPourStyle() !== 'off'
  const stopSound = isPour
    ? startPourSound({ rise: Math.max(0.6, ml / PUMP_ML_PER_SEC) })
    : startPourSound({ rise: 0, volume: 0.28 })
  let stopRumble = () => {}
  if (buzz && isPour) stopRumble = startRumble({ maxMs: 200000 })
  else if (buzz) vibrate(300)

  let finished = false
  let endTimer = null
  function finish(outcome) {
    if (finished) return
    finished = true
    clearTimeout(endTimer)
    stopRumble()
    if (outcome === 'done') {
      stopSound({ ending: isPour ? 'clink' : 'done' })
      if (buzz) vibrate([60, 80, 60])
    } else {
      stopSound()
      if (outcome === 'stopped' && buzz) vibrate(60)
    }
  }
  if (isPour) {
    endTimer = setTimeout(() => finish('done'), Math.max(300, (ml / PUMP_ML_PER_SEC) * 1000 - LINK_LAG_MS))
  }
  return finish
}

/** app/real-pour-sound: renders a portion's pour sound ahead of time, so it
 * starts the moment the pump does. Call it when the portion changes. */
export function preparePourFeedback(ml) {
  preparePourSound(Math.max(0.6, ml / PUMP_ML_PER_SEC))
}
