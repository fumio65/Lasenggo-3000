import { useSyncExternalStore } from 'react'
import { TextToSpeech } from '@capacitor-community/text-to-speech'

/**
 * app/turn-voice: the phone says whose turn it is (their first name, "Juan") each time
 * the turn moves on. Uses the phone's own text-to-speech through
 * @capacitor-community/text-to-speech (works offline on Android; the
 * browser's speechSynthesis isn't available in the Android WebView). In a
 * browser the plugin falls back to speechSynthesis itself.
 *
 * On by default, remembered per phone. Switched in Menu → Say whose turn
 * (Who's joining) or the speaker button under the turn ring.
 */
const KEY = 'lasenggo.turnVoice'
const listeners = new Set()

export function getTurnVoice() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setTurnVoice(on) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // Private mode etc.: the choice just isn't remembered.
  }
  if (!on) stopSpeaking()
  listeners.forEach((fn) => fn())
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Live on/off value, shared by the Menu switch and the session button. */
export function useTurnVoice() {
  return useSyncExternalStore(subscribe, getTurnVoice)
}

// A Filipino voice says Filipino names right; phones without
// one use their default voice. Checked once.
let langPromise = null
function pickLang() {
  langPromise ??= TextToSpeech.isLanguageSupported({ lang: 'fil-PH' })
    .then(({ supported }) => (supported ? 'fil-PH' : 'en-US'))
    .catch(() => 'en-US')
  return langPromise
}

/** What gets said for a person: first name if we have it. */
export function turnPhrase(person) {
  const name = (person?.firstName || person?.name || '').trim()
  return name
}

/** Says whose turn it is, if the voice is on. A newer call cuts off an older
 * one. Never throws: no voice is not an error worth showing. `force` speaks
 * even when off (used right after switching it on, as a sample). */
export async function sayTurn(person, { force = false } = {}) {
  if (!force && !getTurnVoice()) return
  const text = turnPhrase(person)
  if (!text) return
  try {
    const lang = await pickLang()
    await TextToSpeech.speak({ text, lang, rate: 0.95, volume: 1 })
  } catch (err) {
    console.warn('Turn voice unavailable', err)
  }
}

export function stopSpeaking() {
  TextToSpeech.stop().catch(() => {})
}
