import { useEffect, useState } from 'react'
import { EditIcon } from '../../shared/components/EditIcon'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { VolumeInput } from '../../shared/components/VolumeInput'
import { getDrinkActivity } from '../storage/drinkActivityQueries'
import { formatVolumeMl, parseVolumeToMl, volumeMlToInput } from '../pour/volumeUnits'
import { compactNumber, compactVolume, formatFull } from '../../shared/formatNumber'
import {
  CHART_MIN_SESSIONS,
  LIST_PREVIEW,
  ML_BY_PORTION,
  PORTIONS,
  approxVolume,
  longDate,
  oneDecimal,
  pct,
  plural,
  relativeDay,
  sessionReportRows,
  sessionTitle,
  usualPortion,
} from '../profile/profileFormat'
import {
  BackBar,
  ChevronIcon,
  ReportGroups,
  SessionChart,
  SessionList,
  ShowAllButton,
  SizeBreakdown,
  StatTiles,
} from '../profile/ProfileParts'

/**
 * app/drink-profile: one saved drink's history, opened by tapping it on
 * the Drinks screen; the drinks counterpart of PersonDetail and built
 * from the same parts. Top to bottom: headline numbers, Who loves it
 * (everyone who's had it, ranked by how much), By size, the Report, a
 * drinks-per-session chart, and every session it was served in. A person
 * opens their profile; a session opens in History; Back returns here.
 *
 * Editing the name / bottle size lives here (pencil), moved from the
 * list. See drinkActivityQueries for how sessions are matched.
 */
export function DrinkDetail({ drink, onBack, onSave, onOpenSession, onOpenPerson }) {
  const [activity, setActivity] = useState(null)
  const [error, setError] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editAmount, setEditAmount] = useState('')
  const [editUnit, setEditUnit] = useState('ml')

  useEffect(() => {
    let cancelled = false
    getDrinkActivity(drink.name, drink.volume_ml)
      .then((a) => !cancelled && setActivity(a))
      .catch((err) => {
        console.error('Failed to load drink activity', err)
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [drink.name, drink.volume_ml])

  function startEdit() {
    const v = volumeMlToInput(drink.volume_ml)
    setEditName(drink.name)
    setEditAmount(v.amount)
    setEditUnit(v.unit)
    setEditing(true)
  }

  const editVolumeMl = parseVolumeToMl(editAmount, editUnit)
  const canSave = editName.trim() !== '' && editVolumeMl != null

  async function saveEdit(e) {
    e.preventDefault()
    if (!canSave) return
    const ok = await onSave(editName.trim(), editVolumeMl)
    if (ok) setEditing(false)
  }

  const loading = !activity && !error
  const sessions = activity?.sessions ?? []
  const totals = activity?.totals
  const firstServed = sessions.length ? sessions[sessions.length - 1].startedAt : null
  const lastServed = sessions.length ? sessions[0].startedAt : null

  return (
    <div className="min-h-screen bg-ink px-6 py-10 text-paper">
      <div className="mx-auto max-w-md space-y-6">
        <BackBar label="Drinks" ariaLabel="Back to drinks" onBack={onBack} />

        <header className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ember/15 text-ember ring-1 ring-ember/30"
          >
            <GlassIcon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            {editing ? (
              <form onSubmit={saveEdit} className="space-y-2">
                <input
                  autoFocus
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
                  placeholder="Drink name"
                  aria-label="Drink name"
                  className="w-full rounded-lg bg-smoke px-2.5 py-1.5 text-sm text-paper outline-none ring-1 ring-smoke-light focus:ring-ember"
                />
                <VolumeInput
                  idPrefix={`drink-detail-${drink.id}`}
                  label="Bottle size"
                  amount={editAmount}
                  unit={editUnit}
                  onAmountChange={setEditAmount}
                  onUnitChange={setEditUnit}
                />
                <p className="text-[11px] text-paper-dim">
                  Past sessions keep the name and size they were logged with, so their stats stay with the old
                  name.
                </p>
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
                    disabled={!canSave}
                    className="rounded-full bg-ember px-3 py-1 text-xs font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-start gap-2">
                <h1 className="min-w-0 font-display text-2xl font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">
                  {drink.name}
                  {drink.volume_ml != null && (
                    <span className="ml-2 whitespace-nowrap align-middle text-sm font-medium text-paper-dim">
                      {formatVolumeMl(drink.volume_ml)}
                    </span>
                  )}
                </h1>
                <button
                  type="button"
                  onClick={startEdit}
                  aria-label={`Edit ${drink.name}`}
                  title="Edit name or size"
                  className="shrink-0 rounded-full p-1.5 text-paper-dim transition hover:bg-smoke hover:text-paper active:scale-95"
                >
                  <EditIcon className="h-4 w-4" />
                </button>
              </div>
            )}
            {!editing && (
              <p className="text-sm text-paper-dim">
                {loading
                  ? 'Loading…'
                  : firstServed
                    ? firstServed === lastServed
                      ? `Served once · ${longDate(lastServed)}`
                      : `Since ${longDate(firstServed)} · last ${longDate(lastServed)}`
                    : 'Not served yet'}
              </p>
            )}
          </div>
        </header>

        {error && (
          <p className="rounded-xl bg-maroon/10 px-4 py-3 text-sm text-paper ring-1 ring-maroon/30">
            Couldn't load this drink's history.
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
            No sessions with {drink.name} yet. Its stats show up here once it's served.
          </div>
        )}

        {activity && sessions.length > 0 && (
          <>
            <StatTiles
              tiles={[
                { label: 'Sessions', value: compactNumber(totals.sessions), full: formatFull(totals.sessions) },
                { label: 'Drinks', value: compactNumber(totals.pours), full: formatFull(totals.pours) },
                { label: 'Est. vol', ...compactVolume(totals.ml), full: `${formatFull(totals.ml)} mL` },
                { label: 'Bottles', value: compactNumber(totals.bottles), full: formatFull(totals.bottles) },
              ]}
            />

            {activity.drinkers.length > 0 && (
              <WhoLovesIt drinkers={activity.drinkers} totalMl={totals.ml} onOpenPerson={onOpenPerson} />
            )}

            {totals.pours > 0 && (
              <section className="space-y-3 rounded-2xl bg-smoke p-4 ring-1 ring-smoke-light">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <h2 className="font-display text-sm font-semibold text-paper">How it's poured</h2>
                  <span className="text-xs text-paper-dim">
                    {plural(totals.pours, 'drink')} · {approxVolume(totals.ml)}
                  </span>
                </div>
                <SizeBreakdown portions={totals.portions} total={totals.pours} tapon={totals.tapon} />
              </section>
            )}

            <DrinkReport activity={activity} drink={drink} onOpenSession={onOpenSession} onOpenPerson={onOpenPerson} />

            {sessions.length >= CHART_MIN_SESSIONS ? (
              <SessionChart sessions={sessions} onOpenSession={onOpenSession} />
            ) : (
              <p className="rounded-2xl border border-dashed border-smoke-light px-4 py-3 text-center text-xs text-paper-dim">
                The drinks-per-session chart shows up after {CHART_MIN_SESSIONS} sessions. {drink.name} has been
                served in {sessions.length} so far.
              </p>
            )}

            <SessionList
              sessions={sessions}
              onOpenSession={onOpenSession}
              meta={(s) =>
                `${s.drinkers > 0 ? ` · ${plural(s.drinkers, 'person', 'people')}` : ''} · ${plural(s.bottles, 'bottle')}`
              }
            />
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Who loves it: everyone who's had this drink, ranked by how much they
 * drank (portion-weighted mL, so Heavy pours count more than Light), not
 * just how many times. Each row: rank, name, ~mL, count and share, their
 * usual size, and a bar (relative to the top fan) split by portion. Roster
 * people open their profile. Top LIST_PREVIEW, then Show all.
 */
function WhoLovesIt({ drinkers, totalMl, onOpenPerson }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? drinkers : drinkers.slice(0, LIST_PREVIEW)
  const topMl = Math.max(1, drinkers[0]?.ml ?? 1)

  return (
    <section className="space-y-3 rounded-2xl bg-smoke p-4 ring-1 ring-smoke-light">
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h2 className="font-display text-sm font-semibold text-paper">Who loves it</h2>
          <span className="text-xs text-paper-dim">{plural(drinkers.length, 'person', 'people')}</span>
        </div>
        <p className="text-[11px] text-paper-dim">Ranked by how much they drank, so a Heavy pour counts more than a Light one.</p>
      </div>
      <ol className="space-y-2">
        {shown.map((d, i) => {
          const usual = usualPortion(d.portions)
          const rank = i + 1
          const body = (
            <>
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                  rank === 1 ? 'bg-ember text-on-ember' : rank <= 3 ? 'bg-ember/15 text-ember' : 'bg-ink/60 text-paper-dim'
                }`}
                aria-label={`Rank ${rank}`}
              >
                {compactNumber(rank)}
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="text-sm font-medium text-paper [overflow-wrap:anywhere]">{d.name}</span>
                    {rank === 1 && drinkers.length > 1 && (
                      <span className="rounded-full bg-ember px-1.5 text-[10px] font-semibold text-on-ember">Top fan</span>
                    )}
                  </span>
                  <span className="ml-auto whitespace-nowrap font-display text-sm font-semibold tabular-nums text-paper">
                    {approxVolume(d.ml)}
                  </span>
                </span>
                <span className="block h-1.5 overflow-hidden rounded-full bg-ink/60">
                  <span className="flex h-full gap-0.5" style={{ width: `${Math.max((d.ml / topMl) * 100, 3)}%` }}>
                    {PORTIONS.filter((p) => d.portions[p.id] > 0).map((p) => (
                      <span key={p.id} className={p.color} style={{ flexGrow: d.portions[p.id] * ML_BY_PORTION[p.id] }} />
                    ))}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-paper-dim">
                  <span>{plural(d.pours, 'drink')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{pct(d.ml, totalMl)}% of it</span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1">
                    <span className={`h-1.5 w-1.5 rounded-full ${usual.color}`} aria-hidden="true" />
                    usually {usual.label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{plural(d.sessions, 'session')}</span>
                </span>
              </span>
            </>
          )
          return (
            <li key={d.key}>
              {d.personId ? (
                <button
                  type="button"
                  onClick={() => onOpenPerson(d.personId)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-smoke-light active:scale-[0.99]"
                >
                  {body}
                  <ChevronIcon />
                </button>
              ) : (
                <div className="flex items-center gap-3 px-2 py-2">{body}</div>
              )}
            </li>
          )
        })}
      </ol>
      {drinkers.length > LIST_PREVIEW && (
        <ShowAllButton expanded={expanded} total={drinkers.length} onToggle={() => setExpanded((v) => !v)} />
      )}
    </section>
  )
}

/**
 * Report: the shared How much rows (average, trend, pace, biggest
 * session) plus Bottles & crowd: how far a bottle goes, how many people
 * drink it, the top fan's share, tapon, stand-in use, when it was last
 * served. Rows only appear when there's something to say.
 */
function DrinkReport({ activity, drink, onOpenSession, onOpenPerson }) {
  const { sessions, totals, drinkers } = activity
  const rows = sessionReportRows(sessions, totals, {
    onOpenSession,
    whose: 'its',
    paceSub: 'Average time between pours of it in a session, everyone together',
  })

  if (totals.bottles > 0) {
    const perBottleMl = totals.ml / totals.bottles
    const bottleShare = drink.volume_ml ? Math.min(100, pct(perBottleMl, drink.volume_ml)) : null
    rows.push({
      group: 'crowd',
      label: 'Bottles opened',
      value: compactNumber(totals.bottles),
      sub:
        totals.pours > 0
          ? `About ${oneDecimal(totals.pours / totals.bottles)} drinks per bottle${
              bottleShare != null ? ` · ~${bottleShare}% of each ${formatVolumeMl(drink.volume_ml)} bottle poured` : ''
            }`
          : null,
    })
  }
  if (drinkers.length > 0) {
    rows.push({
      group: 'crowd',
      label: 'Drinkers',
      value: plural(drinkers.length, 'person', 'people'),
      sub: `About ${oneDecimal(totals.pours / drinkers.length)} drinks each`,
    })
  }
  if (drinkers.length > 1) {
    const top = drinkers[0]
    rows.push({
      group: 'crowd',
      label: 'Top fan',
      value: `${pct(top.ml, totals.ml)}%`,
      sub: `${top.name} drank ${approxVolume(top.ml)} of the ${approxVolume(totals.ml)} poured`,
      onClick: top.personId ? () => onOpenPerson(top.personId) : undefined,
    })
  }
  if (totals.tapon > 0) {
    rows.push({
      group: 'crowd',
      label: 'Thrown out',
      value: `${pct(totals.tapon, totals.pours)}%`,
      tone: 'warn',
      sub: `${plural(totals.tapon, 'drink')} tapon`,
    })
  }
  if (totals.salo + totals.extra + totals.welcome > 0) {
    const parts = []
    if (totals.salo) parts.push(`${compactNumber(totals.salo)} salo`)
    if (totals.extra) parts.push(`${compactNumber(totals.extra)} extra`)
    if (totals.welcome) parts.push(`${compactNumber(totals.welcome)} welcome`)
    rows.push({
      group: 'crowd',
      label: 'Stand-in drinks',
      value: compactNumber(totals.salo + totals.extra + totals.welcome),
      sub: parts.join(' · '),
    })
  }
  rows.push({
    group: 'crowd',
    label: 'Last served',
    value: relativeDay(sessions[0].startedAt),
    sub: sessionTitle(sessions[0]),
    onClick: () => onOpenSession(sessions[0].sessionId),
  })

  return (
    <ReportGroups
      rows={rows}
      groups={[
        { id: 'drinking', title: 'How much' },
        { id: 'crowd', title: 'Bottles & crowd' },
      ]}
    />
  )
}
