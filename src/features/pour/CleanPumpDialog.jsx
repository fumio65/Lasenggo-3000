import { useEffect, useRef, useState } from 'react'
import { DropletIcon } from '../../shared/components/DropletIcon'
import { CLEAN_DURATIONS, isCleanSimulated, startClean, stopClean } from '../ble/cleanPump'
import { clearPumpNeedsCleaning } from './pumpCleanReminder'
import { startPourFeedback } from './pourFeedback'

/**
 * app/clean-pump: rinse the pump and food-grade hose with water — a timed
 * cycle (10s / 20s) with a countdown and Stop, then "Run again" for
 * another rinse. Opened from the "Clean pump" button before a session, or
 * offered right after a session ends (`offer`: starts on a "Clean now? /
 * Later" step instead of the setup step).
 *
 * Stages: 'offer' -> 'setup' -> 'running' -> 'done' (-> 'running' again).
 * While running, the backdrop doesn't close it: the pump is on, so the
 * only ways out are Stop or letting the countdown finish.
 *
 * app/clean-then-continue: opened from "Clean the pump first" (Start
 * session / Resume), `onContinue` is set, and once a rinse is done the main
 * button carries on with that action (`continueLabel`) instead of a plain
 * Done that left the user on Who's joining. Cancel before any rinse still
 * starts nothing.
 */
export function CleanPumpDialog({ offer = false, continueLabel = 'Start session', onContinue, onClose }) {
  const [stage, setStage] = useState(offer ? 'offer' : 'setup')
  const [seconds, setSeconds] = useState(CLEAN_DURATIONS[0])
  const [remainingMs, setRemainingMs] = useState(0)
  const [rinses, setRinses] = useState(0)
  const endAtRef = useRef(0)
  // app/pour-sounds: running-water sound while the rinse runs.
  const finishFeedbackRef = useRef(null)

  // Closing the dialog mid-rinse (shouldn't happen, but) fades the sound out.
  useEffect(() => () => finishFeedbackRef.current?.(), [])

  useEffect(() => {
    if (stage !== 'running') return undefined
    const id = setInterval(() => {
      const left = Math.max(0, endAtRef.current - Date.now())
      setRemainingMs(left)
      if (left === 0) {
        // app/pump-clean-reminder: a full rinse clears the reminder; one
        // stopped early doesn't.
        clearPumpNeedsCleaning()
        finishFeedbackRef.current?.('done')
        finishFeedbackRef.current = null
        setRinses((n) => n + 1)
        setStage('done')
      }
    }, 200)
    return () => clearInterval(id)
  }, [stage])

  function start() {
    endAtRef.current = Date.now() + seconds * 1000
    setRemainingMs(seconds * 1000)
    setStage('running')
    finishFeedbackRef.current = startPourFeedback({ kind: 'clean' })
    startClean(seconds).catch((err) => console.error('Failed to start cleaning', err))
  }

  function stop() {
    stopClean().catch((err) => console.error('Failed to stop cleaning', err))
    finishFeedbackRef.current?.('stopped')
    finishFeedbackRef.current = null
    setRinses((n) => n + 1)
    setStage('done')
  }

  const running = stage === 'running'
  const progress = running ? 1 - remainingMs / (seconds * 1000) : stage === 'done' ? 1 : 0
  const secsLeft = Math.ceil(remainingMs / 1000)

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={() => !running && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clean-pump-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-ember ring-1 ring-smoke-light">
            <DropletIcon />
          </span>
          <div className="min-w-0">
            <h2 id="clean-pump-title" className="font-display text-base font-semibold text-paper">
              {stage === 'offer' ? 'Clean the pump before packing up?' : 'Clean pump & hose'}
            </h2>
            <p className="text-xs text-paper-dim">
              {stage === 'offer'
                ? "A quick water rinse keeps drink from drying inside the hose. Pick Later and you'll be reminded before the next session."
                : 'Runs clean water through the pump and food-grade hose.'}
            </p>
          </div>
        </div>

        {stage === 'offer' && (
          <div className="flex gap-2">
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
            >
              Later
            </button>
            <button
              type="button"
              onClick={() => setStage('setup')}
              className="flex-1 rounded-xl bg-ember px-3 py-2.5 text-sm font-semibold text-on-ember transition active:scale-95"
            >
              Clean now
            </button>
          </div>
        )}

        {stage !== 'offer' && (
          <>
            <ol className="space-y-2 text-sm text-paper-dim">
              {[
                'Put the intake hose in a cup of clean water.',
                'Put an empty container under the nozzle.',
                'Run it 2–3 times. To dry the hose, lift it out of the water and run once more.',
              ].map((step, i) => (
                <li key={step} className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-paper ring-1 ring-smoke-light">
                    {i + 1}
                  </span>
                  <span className="leading-snug">{step}</span>
                </li>
              ))}
            </ol>

            {/* The one moving part: the bar fills as the rinse runs, and
                turns bamboo once a rinse is done. */}
            <div className="space-y-1.5">
              <div className="h-2.5 overflow-hidden rounded-full bg-ink">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ease-linear ${
                    stage === 'done' ? 'bg-bamboo-dim' : 'bg-ember'
                  }`}
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
              <p className="text-center text-xs text-paper-dim" aria-live="polite">
                {running
                  ? `Rinsing… ${secsLeft}s left`
                  : stage === 'done'
                    ? `Rinse ${rinses} done${rinses < 2 ? ' · one more is a good idea' : ''}`
                    : `${seconds}s at full speed`}
              </p>
            </div>

            {!running && (
              <div className="flex justify-center gap-2" role="radiogroup" aria-label="Rinse length">
                {CLEAN_DURATIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={seconds === s}
                    onClick={() => setSeconds(s)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium ring-1 transition active:scale-95 ${
                      seconds === s
                        ? 'bg-ember/15 text-paper ring-ember/60'
                        : 'text-paper-dim ring-smoke-light hover:text-paper'
                    }`}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              {running ? (
                <button
                  type="button"
                  onClick={stop}
                  className="flex-1 rounded-xl bg-maroon px-3 py-3 text-base font-display font-semibold text-on-maroon transition active:scale-95"
                >
                  Stop
                </button>
              ) : stage === 'done' && onContinue ? (
                <>
                  <button
                    type="button"
                    onClick={start}
                    className="flex-1 rounded-xl px-3 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
                  >
                    Run again
                  </button>
                  <button
                    type="button"
                    onClick={onContinue}
                    className="flex-[2] rounded-xl bg-ember px-3 py-3 text-base font-display font-semibold text-on-ember transition active:scale-95"
                  >
                    {continueLabel}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 rounded-xl px-3 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
                  >
                    {stage === 'done' ? 'Done' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={start}
                    className="flex-[2] rounded-xl bg-ember px-3 py-3 text-base font-display font-semibold text-on-ember transition active:scale-95"
                  >
                    {stage === 'done' ? 'Run again' : 'Start cleaning'}
                  </button>
                </>
              )}
            </div>

            {isCleanSimulated() && (
              <p className="text-center text-[11px] text-paper-dim/60">
                Simulated: no Lasenggo 3000 is connected, so the pump won't run.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
