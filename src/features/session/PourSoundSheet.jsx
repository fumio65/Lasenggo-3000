import { useEffect, useRef, useState } from 'react'
import { POUR_STYLES, getPourStyle, previewPourSound, primeAudio, setPourStyle } from '../../shared/playBuzzer'
import { SpeakerIcon } from '../../shared/components/SpeakerIcon'


/**
 * app/pour-sound-style: pick the sound the phone makes while the pump pours
 * or rinses (and on the start screen's connect moment). Tapping a row
 * selects it and plays a short pour ending on its clink as a preview;
 * "Vibrate only" previews with a buzz, "Off" stays silent. Saved on this
 * phone. Same sheet as Alarm sound, opened from Menu → App.
 */
export function PourSoundSheet({ onClose }) {
  const [selected, setSelected] = useState(getPourStyle)
  const stopPreview = useRef(() => {})

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stopPreview.current()
    }
  }, [onClose])

  function pick(id) {
    primeAudio()
    stopPreview.current()
    setSelected(id)
    setPourStyle(id)
    stopPreview.current = previewPourSound(id)
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pour-sound-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ember/15 text-ember">
            <SpeakerIcon />
          </span>
          <div className="min-w-0">
            <h2 id="pour-sound-title" className="font-display text-lg font-semibold text-paper">
              Pour sound
            </h2>
            <p className="text-xs text-paper-dim">While the Lasenggo 3000 pours or rinses. Tap one to hear it.</p>
          </div>
        </div>

        <ul className="space-y-1.5" role="radiogroup" aria-label="Pour sound">
          {POUR_STYLES.map((s) => {
            const on = s.id === selected
            return (
              <li key={s.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pick(s.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition active:scale-[0.98] ${
                    on ? 'bg-ember/10 ring-ember/50' : 'ring-smoke-light hover:bg-smoke-light'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-paper">{s.label}</span>
                    <span className="block text-xs text-paper-dim">{s.hint}</span>
                  </span>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2 ${
                      on ? 'bg-ember ring-ember text-on-ember' : 'ring-smoke-light'
                    }`}
                    aria-hidden="true"
                  >
                    {on && (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                        <path d="m5 12 5 5 9-10" />
                      </svg>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <p className="text-center text-xs text-paper-dim">Uses your phone’s media volume. The phone also buzzes while it pours, except with Off.</p>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95"
        >
          Done
        </button>
      </div>
    </div>
  )
}

