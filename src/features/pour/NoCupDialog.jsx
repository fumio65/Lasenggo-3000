import { useEffect } from 'react'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { compactVolumeText } from '../../shared/formatNumber'

/**
 * app/no-cup-dialog: the device refused a pour because the scale sees no
 * cup (NO_CUP). Was a one-line banner under the circle, easy to miss; now a
 * dialog that says what to do, shows live whether the cup is on the
 * platform yet (the device's CUP_DETECTED status), and pours the same drink
 * again from Pour now. Nothing was logged for the refused pour.
 */
export function NoCupDialog({ name, ml, cupReady, onPour, onCancel }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="no-cup-title"
        aria-describedby="no-cup-desc"
        onClick={(e) => e.stopPropagation()}
        className="sheet-up w-full max-w-md space-y-4 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-maroon/15 text-maroon-dim ring-1 ring-maroon/40">
            <GlassIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id="no-cup-title" className="font-display text-lg font-semibold text-paper">
              No cup on the platform
            </h2>
            <p id="no-cup-desc" className="text-sm text-paper-dim">
              Put {name ? `${name}’s` : 'a'} cup on the Lasenggo 3000, then pour. Nothing was poured or logged.
            </p>
          </div>
        </div>

        <div
          aria-live="polite"
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ring-1 transition ${
            cupReady ? 'bg-bamboo/15 text-bamboo-dim ring-bamboo/40' : 'bg-ink text-paper-dim ring-smoke-light'
          }`}
        >
          {cupReady ? (
            <>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5 10 17 19 7" />
              </svg>
              Cup detected
            </>
          ) : (
            <>
              <span className="h-2 w-2 animate-pulse rounded-full bg-ember" aria-hidden="true" />
              Waiting for a cup…
            </>
          )}
        </div>

        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-3 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
          >
            Cancel
          </button>
          <button
            type="button"
            autoFocus
            onClick={onPour}
            className={`rounded-xl px-3 py-3 font-display text-base font-semibold transition active:scale-95 ${
              cupReady ? 'bg-ember text-on-ember' : 'bg-ember/60 text-on-ember'
            }`}
          >
            Pour {ml ? compactVolumeText(ml) : 'now'}
          </button>
        </div>
      </div>
    </div>
  )
}
