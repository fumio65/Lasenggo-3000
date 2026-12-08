import { useEffect, useState } from 'react'
import { summarizeLastDrink } from './lastDrink'
import { formatVolumeMl } from '../pour/volumeUnits'

/** "just now" / "3 min ago" / "1 h ago". */
function timeAgo(iso, now) {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  return `${Math.floor(mins / 60)} h ago`
}

const OUTCOME_LOOK = {
  finished: { label: 'Finished', className: 'bg-bamboo/12 text-bamboo-dim ring-bamboo/35' },
  partial: { label: 'Left some', className: 'bg-ember/12 text-ember ring-ember/35' },
  tapon: { label: 'Tapon', className: 'bg-maroon/12 text-maroon-dim ring-maroon/40' },
  drinking: { label: 'Drinking…', className: 'bg-ember/12 text-ember ring-ember/35' },
  unconfirmed: { label: 'Not confirmed', className: 'bg-smoke-light/60 text-paper-dim ring-smoke-light' },
}

/**
 * app/last-drink: the most recent pour at the top of the session log — who
 * drank, how much of what, and how it ended (Finished / Tapon / still
 * drinking), so "did Juan finish his?" has an answer at a glance.
 * `pendingEventId` is the pour still waiting on its outcome, if any.
 */
export function LastDrinkCard({ events, pendingEventId }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])

  const last = summarizeLastDrink(events, pendingEventId)
  if (!last) return null
  const { name, ml, status, kind, timedOut } = last
  const look = OUTCOME_LOOK[status] ?? OUTCOME_LOOK.unconfirmed

  return (
    <div className="rounded-2xl bg-ink p-3 ring-1 ring-smoke-light">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-paper-dim">Last drink</p>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ember/15 font-display text-base font-semibold text-ember">
          {(name || '?').trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-display text-sm font-semibold text-paper">{name}</span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${look.className} ${
                status === 'drinking' ? 'animate-pulse' : ''
              }`}
            >
              {look.label}
            </span>
          </div>
          <p className="text-xs text-paper-dim">
            <span className="font-semibold text-paper">{formatVolumeMl(ml)}</span>
            {last.drinkName ? ` · ${last.drinkName}` : ''}
            {kind ? ` · ${kind}` : ''}
          </p>
          <p className="text-[11px] text-paper-dim">
            {timeAgo(last.timestamp, now)}
            {timedOut && <span className="text-maroon-dim"> · ran out of time</span>}
          </p>
        </div>
      </div>
    </div>
  )
}
