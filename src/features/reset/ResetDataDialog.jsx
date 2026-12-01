import { useEffect, useState } from 'react'
import { TrashIcon } from '../../shared/components/TrashIcon'
import { getDataCounts } from '../storage/resetQueries'
import { resetAllData } from './resetAllData'
import { plural } from '../profile/profileFormat'

/**
 * app/reset-all-data: confirm -> erasing -> done. The only destructive
 * action in the app that can't be scoped or undone, so it asks for more
 * than a tap: it lists exactly what goes (with counts), and the button
 * only enables after typing RESET. While erasing, it can't be dismissed.
 */
const CONFIRM_WORD = 'RESET'

export function ResetDataDialog({ onClose, onDone }) {
  const [stage, setStage] = useState('confirm')
  const [counts, setCounts] = useState(null)
  const [typed, setTyped] = useState('')
  const [remote, setRemote] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    getDataCounts()
      .then(setCounts)
      .catch((err) => console.error('Failed to count data for reset', err))
  }, [])

  const busy = stage === 'working'

  useEffect(() => {
    if (busy) return undefined
    const onKey = (e) => e.key === 'Escape' && (stage === 'done' ? onDone() : onClose())
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, stage, onClose, onDone])

  async function handleReset(e) {
    e.preventDefault()
    if (typed.trim().toUpperCase() !== CONFIRM_WORD) return
    setStage('working')
    setFailed(false)
    try {
      const result = await resetAllData()
      setRemote(result.remote)
      setStage('done')
    } catch (err) {
      console.error('Reset failed', err)
      setFailed(true)
      setStage('confirm')
    }
  }

  const canReset = typed.trim().toUpperCase() === CONFIRM_WORD

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={() => !busy && (stage === 'done' ? onDone() : onClose())}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reset-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        {stage === 'done' ? (
          <>
            <div className="space-y-1">
              <h2 id="reset-title" className="font-display text-lg font-semibold text-paper">
                All data erased
              </h2>
              <p className="text-sm text-paper-dim">
                {remote === 'deleted'
                  ? 'This phone and the online backup are empty. The app is back to a fresh start.'
                  : "This phone is empty. The online backup couldn't be deleted right now (offline or not allowed), so the app will finish deleting it next time it syncs and won't download any old data until then."}
              </p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={onDone}
              className="w-full rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95"
            >
              Done
            </button>
          </>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-maroon/15 text-maroon-dim">
                <TrashIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0 space-y-1">
                <h2 id="reset-title" className="font-display text-lg font-semibold text-paper">
                  Reset all data?
                </h2>
                <p className="text-sm text-paper-dim">This erases everything and can't be undone.</p>
              </div>
            </div>

            <ul className="divide-y divide-smoke-light overflow-hidden rounded-2xl bg-ink/50 text-sm ring-1 ring-smoke-light">
              {[
                { label: 'Session history', value: counts ? plural(counts.sessions, 'session') : '…' },
                { label: 'People', value: counts ? plural(counts.people, 'person', 'people') : '…' },
                { label: 'Saved drinks', value: counts ? plural(counts.drinks, 'drink') : '…' },
                { label: 'Online backup', value: 'deleted too' },
                { label: 'Pump reminder, theme, Who’s joining list', value: 'reset' },
              ].map((r) => (
                <li key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2">
                  <span className="text-paper">{r.label}</span>
                  <span className="ml-auto text-paper-dim">{r.value}</span>
                </li>
              ))}
            </ul>

            <label className="block space-y-1.5">
              <span className="text-sm text-paper-dim">
                Type <span className="font-semibold tracking-wider text-paper">{CONFIRM_WORD}</span> to confirm
              </span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={busy}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-label={`Type ${CONFIRM_WORD} to confirm`}
                className="w-full rounded-xl bg-ink px-3 py-2.5 text-sm font-semibold tracking-wider text-paper outline-none ring-1 ring-smoke-light placeholder:font-normal placeholder:tracking-normal placeholder:text-paper-dim/50 focus:ring-2 focus:ring-maroon"
                placeholder={CONFIRM_WORD}
              />
            </label>

            {failed && (
              <p className="rounded-xl bg-maroon/10 px-3 py-2 text-sm text-paper ring-1 ring-maroon/30">
                Something went wrong and the reset didn't finish. Try again.
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="flex-1 rounded-xl bg-smoke-light px-3 py-3 text-sm font-semibold text-paper transition active:scale-95 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canReset || busy}
                className="flex-1 rounded-xl bg-maroon px-3 py-3 text-sm font-semibold text-on-maroon transition active:scale-95 disabled:opacity-40"
              >
                {busy ? 'Erasing…' : 'Erase everything'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
