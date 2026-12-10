import { useEffect } from 'react'
import { DropletIcon } from '../../shared/components/DropletIcon'
import { describeReminder } from './pumpCleanReminder'

/**
 * app/pump-clean-gate: shown when Start session (or resuming a different
 * past session) is tapped while the pump still has drink in it from an
 * earlier session. Asks to rinse first rather than silently starting.
 *
 * Three ways forward, most to least recommended:
 * - Clean now: opens the rinse dialog (needs the device; disabled
 *   otherwise). Once a rinse is done, that dialog's main button carries on
 *   with the Start / Resume (app/clean-then-continue).
 * - I already cleaned it: clears the reminder and carries on.
 * - Start anyway: carries on and keeps the reminder. Kept because a
 *   manual-mode group may have no device to rinse with, and the app
 *   shouldn't lock them out of their own session.
 *
 * Backdrop tap and Escape cancel (nothing starts).
 */
export function PumpCleanFirstDialog({
  reminder,
  actionLabel = 'Start session',
  canClean,
  onCleanNow,
  onAlreadyCleaned,
  onContinueAnyway,
  onCancel,
}) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const { what, when } = describeReminder(reminder)

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pump-clean-first-title"
        aria-describedby="pump-clean-first-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ember/15 text-ember">
            <DropletIcon />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 id="pump-clean-first-title" className="font-display text-lg font-semibold text-paper">
              Clean the pump first
            </h2>
            <p id="pump-clean-first-desc" className="text-sm text-paper-dim">
              The pump and hose still have drink in them from{' '}
              <span className="text-paper">{what}</span> ({when}). Rinse them with water before
              this session so old drink doesn't end up in the first pour.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            autoFocus
            onClick={onCleanNow}
            disabled={!canClean}
            className="w-full rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
          >
            Clean now
          </button>
          {!canClean && (
            <p className="-mt-1 text-center text-xs text-paper-dim">Connect the device to rinse it from here.</p>
          )}
          <button
            type="button"
            onClick={onAlreadyCleaned}
            className="w-full rounded-xl bg-smoke-light px-4 py-3 text-sm font-semibold text-paper transition hover:bg-smoke-light/80 active:scale-95"
          >
            I already cleaned it
          </button>
          <button
            type="button"
            onClick={onContinueAnyway}
            className="w-full rounded-xl px-4 py-2 text-sm font-medium text-paper-dim transition hover:text-paper active:scale-95"
          >
            {actionLabel} anyway
          </button>
        </div>
      </div>
    </div>
  )
}
