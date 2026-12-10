import { useEffect, useRef, useState } from 'react'
import { DropletIcon } from '../../shared/components/DropletIcon'
import { startClean, stopClean } from '../ble/cleanPump'
import { isLinked, useDeviceLink } from '../ble/deviceLink'
import { startPourFeedback } from './pourFeedback'

// app/prime-hose: the most one fill runs before it stops by itself. Enough
// to push a hose's worth through (~230 mL at ~29 mL/s) without emptying
// the bottle if nobody taps Stop.
export const PRIME_MAX_SECONDS = 8

// The dialog's words, in one place.
const TEXT = {
  fill: {
    title: 'Fill the hose first',
    titleDone: 'Is the hose full?',
    intro: 'So the first tagay comes out full, not short.',
    introDone: 'If the drink came out of the nozzle, you’re set. If not, fill a bit more.',
    steps: [
      'Put the intake hose in the drink.',
      'Put a cup under the nozzle to catch what comes out.',
      'Tap Fill hose, then Stop as soon as the drink comes out.',
    ],
    run: 'Fill hose',
    again: 'Fill more',
    running: 'Filling… tap Stop when the drink comes out',
    offline: 'The Lasenggo 3000 isn’t connected, so the hose can’t be filled now.',
  },
}

/**
 * app/prime-hose: fill the hose with the drink before a session starts, so
 * the first pour isn't short (an empty hose eats the first few seconds of
 * pumping). Shown after Start session in device mode, right before the
 * session opens.
 *
 * Uses the rinse command (CLEAN:<seconds>), since it runs the pump without
 * needing a cup on the scale. The user taps Stop as soon as the drink comes
 * out of the nozzle; otherwise it stops after PRIME_MAX_SECONDS. "Fill more"
 * runs it again, Skip goes straight on when the hose is already full.
 *
 * Stages: 'setup' -> 'running' -> 'done' (-> 'running' again).
 */
export function PrimeHoseDialog({ continueLabel = 'Start session', onContinue, onCancel }) {
  const text = TEXT.fill
  const link = useDeviceLink()
  const [stage, setStage] = useState('setup')
  const [remainingMs, setRemainingMs] = useState(0)
  const endAtRef = useRef(0)
  const finishFeedbackRef = useRef(null)
  const connected = link.connection === 'connected' && isLinked()
  const connectedRef = useRef(connected)
  useEffect(() => {
    connectedRef.current = connected
  }, [connected])

  useEffect(() => () => finishFeedbackRef.current?.(), [])

  useEffect(() => {
    if (stage !== 'running') return undefined
    const id = setInterval(() => {
      const left = Math.max(0, endAtRef.current - Date.now())
      setRemainingMs(left)
      // The link dropping mid-fill: the device stops on its own timer, so
      // just stop the sound and let the user decide.
      if (!connectedRef.current) {
        finishFeedbackRef.current?.('stopped')
        finishFeedbackRef.current = null
        setStage('done')
      } else if (left === 0) {
        finishFeedbackRef.current?.('done')
        finishFeedbackRef.current = null
        setStage('done')
      }
    }, 200)
    return () => clearInterval(id)
  }, [stage])

  function start() {
    endAtRef.current = Date.now() + PRIME_MAX_SECONDS * 1000
    setRemainingMs(PRIME_MAX_SECONDS * 1000)
    setStage('running')
    finishFeedbackRef.current = startPourFeedback({ kind: 'clean' })
    startClean(PRIME_MAX_SECONDS).catch((err) => console.error('Failed to start filling the hose', err))
  }

  function stop() {
    stopClean().catch((err) => console.error('Failed to stop filling the hose', err))
    finishFeedbackRef.current?.('done')
    finishFeedbackRef.current = null
    setStage('done')
  }

  const running = stage === 'running'
  const secsLeft = Math.ceil(remainingMs / 1000)

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={() => !running && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="prime-hose-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-ember ring-1 ring-smoke-light">
            <DropletIcon />
          </span>
          <div className="min-w-0">
            <h2 id="prime-hose-title" className="font-display text-base font-semibold text-paper">
              {stage === 'done' ? text.titleDone : text.title}
            </h2>
            <p className="text-xs text-paper-dim">
              {stage === 'done' ? text.introDone : text.intro}
            </p>
          </div>
        </div>

        {stage !== 'done' && (
          <ol className="space-y-2 text-sm text-paper-dim">
            {text.steps.map((step, i) => (
              <li key={step} className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-paper ring-1 ring-smoke-light">
                  {i + 1}
                </span>
                <span className="leading-snug">{step}</span>
              </li>
            ))}
          </ol>
        )}

        {running && (
          <p className="text-center text-xs text-paper-dim" aria-live="polite">
            {text.running} ({secsLeft}s max)
          </p>
        )}

        {!connected && !running && (
          <p className="rounded-xl bg-ink px-3 py-2 text-center text-xs text-paper-dim ring-1 ring-smoke-light">
            {text.offline}
          </p>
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
          ) : stage === 'done' ? (
            <>
              <button
                type="button"
                onClick={start}
                disabled={!connected}
                className="flex-1 rounded-xl px-3 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95 disabled:opacity-50"
              >
                {text.again}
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
                onClick={onContinue}
                className="flex-1 rounded-xl px-3 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
              >
                Skip
              </button>
              <button
                type="button"
                autoFocus
                onClick={start}
                disabled={!connected}
                className="flex-[2] rounded-xl bg-ember px-3 py-3 text-base font-display font-semibold text-on-ember transition active:scale-95 disabled:opacity-50"
              >
                {text.run}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
