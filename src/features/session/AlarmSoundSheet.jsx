import { useEffect, useRef, useState } from 'react'
import { ALARM_SOUNDS, getAlarmSound, playBuzzer, primeAudio, setAlarmSound } from '../../shared/playBuzzer'
import { BellIcon } from '../../shared/components/BellIcon'


/**
 * app/alarm-sounds: pick the drink timer's time's-up alarm. Tapping a row
 * selects it and plays one cycle as a preview (sound only; the real alarm
 * also vibrates — "Vibrate only" previews with a buzz so it isn't silent).
 * Saved on this phone. Opened from the drink timer menu on the session
 * screen and from Menu → App on Who's joining.
 */
export function AlarmSoundSheet({ onClose }) {
  const [selected, setSelected] = useState(getAlarmSound)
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
    setAlarmSound(id)
    stopPreview.current = playBuzzer(id, { vibrate: id === 'vibrate' })
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alarm-sound-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ember/15 text-ember">
            <BellIcon />
          </span>
          <div className="min-w-0">
            <h2 id="alarm-sound-title" className="font-display text-lg font-semibold text-paper">
              Alarm sound
            </h2>
            <p className="text-xs text-paper-dim">When the drink timer runs out. Tap one to hear it.</p>
          </div>
        </div>

        <ul className="space-y-1.5" role="radiogroup" aria-label="Alarm sound">
          {ALARM_SOUNDS.map((s) => {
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

        <p className="text-center text-xs text-paper-dim">Uses your phone’s media volume. The phone also vibrates.</p>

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

