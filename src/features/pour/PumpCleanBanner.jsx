import { useEffect, useState } from 'react'
import { DropletIcon } from '../../shared/components/DropletIcon'
import { clearPumpNeedsCleaning, describeReminder, usePumpCleanReminder } from './pumpCleanReminder'

/**
 * app/pump-clean-reminder: one slim "Pump needs cleaning" row, shown on the
 * start screen and on Who's joining while the pump has drink in it from a
 * session that skipped the rinse ("Later"). Renders nothing otherwise.
 * Kept to a single row (app/app-menu pass) so it doesn't push Who's
 * joining down the screen.
 *
 * With `onCleanNow` (Who's joining) it offers the rinse directly, disabled
 * until the device is connected. Without it (start screen, where the device
 * isn't connected yet) it says to connect first.
 */
// `compact` (start screen): one slim strip — icon, "Pump needs cleaning",
// a short "after …" line, and a small Cleaned pill — so the reminder doesn't
// outweigh the Connect circle (app/start-fits follow-up).
export function PumpCleanBanner({ onCleanNow, canClean = false, deviceConnected = false, compact = false }) {
  const reminder = usePumpCleanReminder()
  // app/pump-clean-gate: "Already cleaned" asks first. Dismissing the
  // reminder by mistake means the next session pours through a dirty hose.
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!confirming) return undefined
    const onKey = (e) => e.key === 'Escape' && setConfirming(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirming])

  if (!reminder) return null
  const { what, when } = describeReminder(reminder)

  const cleanedPill = (label) => (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      aria-label="Already cleaned"
      title="I already cleaned it"
      className="flex h-7 shrink-0 items-center gap-1 rounded-full bg-smoke px-2.5 text-xs font-semibold text-paper-dim ring-1 ring-smoke-light transition hover:text-paper active:scale-95"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
        <path d="m5 12 5 5 9-10" />
      </svg>
      {label}
    </button>
  )

  return (
    <>
      {compact ? (
        <div
          role="status"
          className="flex w-full items-center gap-2.5 rounded-full bg-ember/10 py-1.5 pl-2 pr-1.5 text-left ring-1 ring-ember/30"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ember/15 text-ember">
            <DropletIcon />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-xs font-semibold text-paper">Pump needs cleaning</span>
            <span className="block truncate text-[11px] text-paper-dim">
              {deviceConnected ? 'Rinse it from Menu → Clean pump' : `After ${what}`}
            </span>
          </span>
          {cleanedPill('Cleaned')}
        </div>
      ) : (
      <div
        role="status"
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-ember/10 py-2.5 pl-3 pr-2.5 text-left ring-1 ring-ember/30"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ember/15 text-ember">
          <DropletIcon />
        </span>
        {/* Fix: the subtitle used to truncate ("After Friday tagay at
            Jojo's place · conne…") at phone width. It wraps now, and the
            buttons drop to their own row when the text needs the room. */}
        <div className="min-w-[10rem] flex-1">
          <p className="text-sm font-semibold text-paper">Pump needs cleaning</p>
          <p className="text-xs text-paper-dim [overflow-wrap:anywhere]">
            {onCleanNow
              ? `After ${what} · ${when}`
              : deviceConnected
                ? `After ${what} · rinse it from Menu → Clean pump`
                : `After ${what} · connect the device to rinse`}
          </p>
        </div>
        {/* "Already cleaned" is a real button (quiet pill with a check),
          not an inline underlined link: it's a deliberate action, and the
          link sat cramped inside the subtitle. Shortened to "Cleaned" when
          it shares the row with Clean now so both fit at phone width. */}
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label="Already cleaned"
            title="I already cleaned it"
            className="flex h-8 items-center gap-1 rounded-full bg-smoke px-2.5 text-xs font-semibold text-paper-dim ring-1 ring-smoke-light transition hover:text-paper active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <path d="m5 12 5 5 9-10" />
            </svg>
            {onCleanNow ? 'Cleaned' : 'Already cleaned'}
          </button>
          {onCleanNow && (
            <button
              type="button"
              onClick={onCleanNow}
              disabled={!canClean}
              title={canClean ? undefined : 'Connect the device to clean'}
              className="h-8 rounded-full bg-ember px-3 text-xs font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
            >
              Clean now
            </button>
          )}
        </div>
      </div>
      )}

      {confirming && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setConfirming(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="pump-cleaned-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
          >
            <div className="space-y-1">
              <h2 id="pump-cleaned-title" className="font-display text-lg font-semibold text-paper">
                Already cleaned the pump?
              </h2>
              <p className="text-sm text-paper-dim">
                Only if the pump and hose were rinsed with water after{' '}
                <span className="text-paper">{what}</span>. The reminder goes away, and the next session won't
                ask you to clean first.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirming(false)}
                className="flex-1 rounded-xl bg-smoke-light px-3 py-2.5 text-sm font-semibold text-paper transition active:scale-95"
              >
                Not yet
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirming(false)
                  clearPumpNeedsCleaning()
                }}
                className="flex-1 rounded-xl bg-ember px-3 py-2.5 text-sm font-semibold text-on-ember transition active:scale-95"
              >
                Yes, it's clean
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
