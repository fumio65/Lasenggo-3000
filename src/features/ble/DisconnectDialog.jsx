import { useEffect } from 'react'
import { BluetoothIcon } from '../../shared/components/BluetoothIcon'

/**
 * app/ble-disconnect: confirm before disconnecting on purpose (Menu →
 * Disconnect). After it, the app is in manual mode and won't connect on
 * its own next launch. Backdrop tap and Escape cancel.
 */
export function DisconnectDialog({ onConfirm, onCancel }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="disconnect-title"
        aria-describedby="disconnect-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-smoke-light text-paper-dim">
            <BluetoothIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 id="disconnect-title" className="font-display text-lg font-semibold text-paper">
              Disconnect Lasenggo 3000?
            </h2>
            <p id="disconnect-desc" className="text-sm text-paper-dim">
              Pours will be logged by hand until you connect again. The app won’t connect on its own next
              time you open it.
            </p>
          </div>
        </div>
        <div className="space-y-2">
          <button
            type="button"
            onClick={onConfirm}
            className="w-full rounded-xl bg-maroon px-4 py-3 text-sm font-semibold text-on-maroon transition active:scale-95"
          >
            Disconnect
          </button>
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="w-full rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition active:scale-95"
          >
            Stay connected
          </button>
        </div>
      </div>
    </div>
  )
}
