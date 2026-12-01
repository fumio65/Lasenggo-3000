import { useEffect, useState } from 'react'
import { EditIcon } from '../../shared/components/EditIcon'
import { EyeIcon, EyeOffIcon } from '../../shared/components/EyeOffIcon'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { getPersonActivity } from '../storage/personActivityQueries'
import { formatVolumeMl } from '../pour/volumeUnits'
import { compactNumber, compactVolume, formatFull } from '../../shared/formatNumber'
import {
  CHART_MIN_SESSIONS,
  LIST_PREVIEW,
  PORTIONS,
  approxVolume,
  longDate,
  pct,
  plural,
  portionLine,
  sessionReportRows,
} from '../profile/profileFormat'
import {
  BackBar,
  ReportGroups,
  SessionChart,
  SessionList,
  ShowAllButton,
  SizeBreakdown,
  StatTiles,
} from '../profile/ProfileParts'

/**
 * app/person-profile: one roster person's activity across every session,
 * opened by tapping them on the People screen (or on a drink profile's
 * "Who loves it"). Top to bottom: headline numbers, What they drink
 * (favorite, By size, By drink), the Report, a drinks-per-session chart,
 * and every session they were in. A session (row, chart, Biggest session)
 * opens it in History; Back from there returns here.
 *
 * Renaming lives here (pencil next to the name). The building blocks are
 * shared with the drink profile (profile/ProfileParts.jsx), and every
 * number goes through shared/formatNumber so it scales past 4 digits.
 */

function initials(name) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function PersonDetail({ person, backLabel = 'People', onBack, onRename, onSetHidden, onOpenSession }) {
  const [activity, setActivity] = useState(null)
  const [error, setError] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editFirst, setEditFirst] = useState('')
  const [editLast, setEditLast] = useState('')

  useEffect(() => {
    let cancelled = false
    getPersonActivity(person.id)
      .then((a) => !cancelled && setActivity(a))
      .catch((err) => {
        console.error('Failed to load person activity', err)
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [person.id])

  function startEdit() {
    setEditFirst(person.first_name || person.name)
    setEditLast(person.last_name || '')
    setEditing(true)
  }

  function saveEdit(e) {
    e.preventDefault()
    if (!editFirst.trim()) return
    onRename(editFirst, editLast)
    setEditing(false)
  }

  const loading = !activity && !error
  const sessions = activity?.sessions ?? []
  const totals = activity?.totals
  const firstSeen = sessions.length ? sessions[sessions.length - 1].startedAt : null
  const lastSeen = sessions.length ? sessions[0].startedAt : null

  return (
    <div className="min-h-screen bg-ink px-6 py-10 text-paper">
      <div className="mx-auto max-w-md space-y-6">
        <BackBar label={backLabel} ariaLabel={`Back to ${backLabel.toLowerCase()}`} onBack={onBack} />

        <header className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ember/15 font-display text-lg font-semibold text-ember ring-1 ring-ember/30"
          >
            {initials(person.name)}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            {editing ? (
              <form onSubmit={saveEdit} className="space-y-2">
                <div className="flex gap-1.5">
                  <input
                    autoFocus
                    value={editFirst}
                    onChange={(e) => setEditFirst(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
                    placeholder="First name"
                    aria-label="First name"
                    className="min-w-0 flex-1 rounded-lg bg-smoke px-2.5 py-1.5 text-sm text-paper outline-none ring-1 ring-smoke-light focus:ring-ember"
                  />
                  <input
                    value={editLast}
                    onChange={(e) => setEditLast(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
                    placeholder="Last name"
                    aria-label="Last name"
                    className="min-w-0 flex-1 rounded-lg bg-smoke px-2.5 py-1.5 text-sm text-paper outline-none ring-1 ring-smoke-light focus:ring-ember"
                  />
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-full px-3 py-1 text-xs font-medium text-paper-dim transition hover:text-paper"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!editFirst.trim()}
                    className="rounded-full bg-ember px-3 py-1 text-xs font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-start gap-2">
                <h1 className="min-w-0 font-display text-2xl font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">
                  {person.name}
                </h1>
                <button
                  type="button"
                  onClick={startEdit}
                  aria-label={`Rename ${person.name}`}
                  title="Rename"
                  className="shrink-0 rounded-full p-1.5 text-paper-dim transition hover:bg-smoke hover:text-paper active:scale-95"
                >
                  <EditIcon className="h-4 w-4" />
                </button>
              </div>
            )}
            {/* app/hide-person: a hidden person's profile (reachable only
                from the secret Hidden section) still opens in full; this
                line says so and brings them back. No Hide button here on
                purpose: hiding is behind the People list's secret unlock. */}
            {!editing && person.hidden_at && onSetHidden && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 rounded-full bg-smoke px-2 py-0.5 text-xs font-medium text-paper-dim ring-1 ring-smoke-light">
                  <EyeOffIcon className="h-3 w-3" /> Hidden
                </span>
                <button
                  type="button"
                  onClick={() => onSetHidden(false)}
                  className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-ember transition hover:bg-ember/10 active:scale-95"
                >
                  <EyeIcon className="h-3 w-3" /> Unhide
                </button>
              </div>
            )}
            {!editing && (
              <p className="text-sm text-paper-dim">
                {loading
                  ? 'Loading…'
                  : firstSeen
                    ? firstSeen === lastSeen
                      ? `Joined once · ${longDate(lastSeen)}`
                      : `Since ${longDate(firstSeen)} · last ${longDate(lastSeen)}`
                    : 'No sessions yet'}
              </p>
            )}
          </div>
        </header>

        {error && (
          <p className="rounded-xl bg-maroon/10 px-4 py-3 text-sm text-paper ring-1 ring-maroon/30">
            Couldn't load this person's activity.
          </p>
        )}

        {loading && (
          <div className="space-y-3" aria-hidden="true">
            <div className="h-20 animate-pulse rounded-2xl bg-smoke" />
            <div className="h-48 animate-pulse rounded-2xl bg-smoke" />
          </div>
        )}

        {activity && sessions.length === 0 && (
          <div className="rounded-xl border border-dashed border-smoke-light px-4 py-8 text-center text-sm text-paper-dim">
            No sessions with {person.name} yet. Their drinks show up here once they've joined one.
          </div>
        )}

        {activity && sessions.length > 0 && (
          <>
            <StatTiles
              tiles={[
                { label: 'Sessions', value: compactNumber(totals.sessions), full: formatFull(totals.sessions) },
                { label: 'Drinks', value: compactNumber(totals.pours), full: formatFull(totals.pours) },
                { label: 'Est. vol', ...compactVolume(totals.ml), full: `${formatFull(totals.ml)} mL` },
                { label: 'Passed', value: compactNumber(totals.passes), full: formatFull(totals.passes) },
              ]}
            />

            {totals.pours > 0 && <WhatTheyDrink drinks={activity.drinks} totals={totals} />}

            <PersonReport activity={activity} onOpenSession={onOpenSession} />

            {sessions.length >= CHART_MIN_SESSIONS ? (
              <SessionChart sessions={sessions} onOpenSession={onOpenSession} />
            ) : (
              <p className="rounded-2xl border border-dashed border-smoke-light px-4 py-3 text-center text-xs text-paper-dim">
                The drinks-per-session chart shows up after {CHART_MIN_SESSIONS} sessions.{' '}
                {person.first_name || person.name} has {sessions.length} so far.
              </p>
            )}

            <SessionList
              sessions={sessions}
              onOpenSession={onOpenSession}
              meta={(s) => (s.passes > 0 ? ` · ${compactNumber(s.passes)} passed` : '')}
              chips={(s) => s.drinkNames}
            />
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Report: plain-language takeaways, the things a drinking circle asks
 * about someone (how much per night, getting heavier or lighter, how
 * fast, do they pass or tapon, do others cover for them, how nights
 * end). Rows only appear when there's something to say.
 */
function PersonReport({ activity, onOpenSession }) {
  const { sessions, totals, pauses } = activity
  const rows = sessionReportRows(sessions, totals, {
    onOpenSession,
    whose: 'their',
    paceSub: 'Average time between their drinks within a session',
  })

  const turns = totals.pours + totals.passes
  if (totals.passes > 0) {
    rows.push({ group: 'turns', label: 'Passes', value: `${pct(totals.passes, turns)}%`, sub: `${plural(totals.passes, 'turn')} passed` })
  }
  if (totals.tapon > 0) {
    rows.push({
      group: 'turns',
      label: 'Thrown out',
      value: `${pct(totals.tapon, totals.pours)}%`,
      tone: 'warn',
      sub: `${plural(totals.tapon, 'drink')} tapon`,
    })
  }
  if (totals.salo + totals.extra > 0) {
    const parts = []
    if (totals.salo) parts.push(`${compactNumber(totals.salo)} salo`)
    if (totals.extra) parts.push(`${compactNumber(totals.extra)} extra`)
    rows.push({ group: 'turns', label: 'Drank for others', value: compactNumber(totals.salo + totals.extra), sub: parts.join(' · ') })
  }
  if (totals.coveredByOthers > 0) {
    rows.push({ group: 'turns', label: 'Others drank for them', value: compactNumber(totals.coveredByOthers), sub: 'Salo on their turn' })
  }
  if (totals.welcome > 0) {
    rows.push({ group: 'turns', label: 'Welcome drinks', value: compactNumber(totals.welcome), sub: 'When they arrived late' })
  }
  const pauseTotal = pauses.reduce((n, p) => n + p.count, 0)
  if (pauseTotal > 0) {
    rows.push({
      group: 'turns',
      label: 'Stepped out',
      value: `${compactNumber(pauseTotal)}×`,
      sub: pauses.map((p) => `${p.reason} ${compactNumber(p.count)}`).join(' · '),
    })
  }

  return (
    <ReportGroups
      rows={rows}
      groups={[
        { id: 'drinking', title: 'How much' },
        { id: 'turns', title: 'Turns & habits' },
      ]}
    />
  )
}

/**
 * What they drink: Favorite drink card, By size (shared SizeBreakdown,
 * usual size tagged), then By drink (each drink's split, top
 * LIST_PREVIEW + Show all). One section because the old separate
 * Portions and What they drink sections repeated each other.
 */
function WhatTheyDrink({ drinks, totals }) {
  const [expanded, setExpanded] = useState(false)
  const total = totals.pours
  const shown = expanded ? drinks : drinks.slice(0, LIST_PREVIEW)
  const favorite = drinks.find((d) => d.name)

  return (
    <section className="space-y-4 rounded-2xl bg-smoke p-4 ring-1 ring-smoke-light">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 className="font-display text-sm font-semibold text-paper">What they drink</h2>
        <span className="text-xs text-paper-dim">
          {plural(total, 'drink')} · {approxVolume(totals.ml)}
        </span>
      </div>

      {favorite && (
        <div className="flex items-start gap-3 rounded-xl bg-ink/60 px-3 py-2.5 ring-1 ring-smoke-light">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ember/15 text-ember">
            <GlassIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wide text-paper-dim">Favorite drink</p>
            <p className="font-display text-base font-semibold leading-snug text-paper [overflow-wrap:anywhere]">
              {favorite.name}
              {favorite.bottleMl != null && (
                <span className="ml-1.5 whitespace-nowrap text-xs font-normal text-paper-dim">{formatVolumeMl(favorite.bottleMl)}</span>
              )}
            </p>
            <p className="text-[11px] text-paper-dim">
              {pct(favorite.pours, total)}% of their drinks · {plural(favorite.sessionCount, 'session')}
            </p>
          </div>
        </div>
      )}

      <SizeBreakdown portions={totals.portions} portionMl={totals.portionMl} total={total} tapon={totals.tapon} />

      <div className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-paper-dim">By drink</h3>
        <ul className="space-y-3">
          {shown.map((d) => (
            <li key={d.key} className="space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 text-sm [overflow-wrap:anywhere]">
                  <span className={d.name ? 'font-medium text-paper' : 'italic text-paper-dim'}>{d.name ?? 'No drink tracked'}</span>
                  {d.bottleMl != null && (
                    <span className="ml-1.5 whitespace-nowrap text-xs text-paper-dim">{formatVolumeMl(d.bottleMl)}</span>
                  )}
                </span>
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-paper-dim">
                  <span className="font-semibold text-paper">{plural(d.pours, 'drink')}</span> · {approxVolume(d.ml)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-ink/60">
                <div className="flex h-full gap-0.5" style={{ width: `${Math.max((d.pours / total) * 100, 3)}%` }}>
                  {PORTIONS.filter((p) => d.portions[p.id] > 0).map((p) => (
                    <span key={p.id} className={p.color} style={{ flexGrow: d.portions[p.id] }} />
                  ))}
                </div>
              </div>
              <p className="text-xs text-paper-dim">
                {portionLine(d.portions)} · {plural(d.sessionCount, 'session')}
              </p>
            </li>
          ))}
        </ul>
        {drinks.length > LIST_PREVIEW && (
          <ShowAllButton expanded={expanded} total={drinks.length} onToggle={() => setExpanded((v) => !v)} />
        )}
      </div>
    </section>
  )
}
