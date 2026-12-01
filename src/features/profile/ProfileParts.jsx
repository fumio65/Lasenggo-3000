import { useState } from 'react'
import { BackIcon } from '../../shared/components/BackIcon'
import { SessionModeBadge } from '../../shared/components/SessionModeBadge'
import { compactNumber, compactVolumeText, formatFull } from '../../shared/formatNumber'
import {
  CHART_SESSIONS,
  PORTIONS,
  SESSIONS_PREVIEW,
  STACK_TOP_DOWN,
  approxVolume,
  pct,
  plural,
  portionLine,
  sessionTitle,
  shortDate,
  usualPortion,
} from './profileFormat'

/**
 * Building blocks shared by the person profile (app/person-profile) and
 * the drink profile (app/drink-profile), so both pages read and behave the
 * same: stat tiles, the By size breakdown, the per-session chart, the
 * grouped Report, the session list. No text is truncated with "…"
 * anywhere; long names wrap and long lists cap with Show all.
 */

export function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-paper-dim" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  )
}

/** Sticky top bar with a Back pill. */
export function BackBar({ label, ariaLabel, onBack }) {
  return (
    <div className="sticky top-0 z-10 -mx-6 -mt-10 bg-ink px-6 pb-3 pt-10">
      <button
        type="button"
        onClick={onBack}
        aria-label={ariaLabel}
        className="flex items-center gap-1.5 rounded-full bg-smoke px-3 py-1.5 text-sm text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
      >
        <BackIcon /> {label}
      </button>
    </div>
  )
}

/** "Show all 24" / "Show less" under a capped list. */
export function ShowAllButton({ expanded, total, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className="w-full rounded-xl py-2 text-sm font-semibold text-ember transition hover:bg-ember/10 active:scale-[0.99]"
    >
      {expanded ? 'Show less' : `Show all ${compactNumber(total)}`}
    </button>
  )
}

/**
 * Headline numbers. Values are pre-compacted (12.3K, 1.2M) so a quarter-
 * width tile never cuts off; `unit` is set small after the number and
 * `full` (the exact value) goes in the title.
 */
export function StatTiles({ tiles }) {
  return (
    <dl
      className="grid divide-x divide-smoke-light rounded-2xl bg-smoke py-3 ring-1 ring-smoke-light"
      style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}
    >
      {tiles.map((t) => (
        <div key={t.label} className="min-w-0 px-1 text-center" title={`${t.label}: ${t.full}`}>
          <dt className="whitespace-nowrap text-[10px] font-medium uppercase tracking-wide text-paper-dim">{t.label}</dt>
          <dd className="whitespace-nowrap font-display text-lg font-semibold tabular-nums text-paper min-[380px]:text-xl">
            {t.value}
            {t.unit && <span className="ml-0.5 text-xs font-medium text-paper-dim">{t.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * By size: the overall Light / Standard / Heavy split as a bar plus three
 * columns (count, ~mL, share, pour size); the most common size is tagged
 * "Usual". A size never poured stays visible, dimmed.
 */
export function SizeBreakdown({ portions, portionMl, total, tapon = 0 }) {
  const usual = usualPortion(portions)
  // app/custom-portions: Custom only gets a column once it's been used.
  const shown = PORTIONS.filter((p) => p.id !== 'custom' || portions.custom > 0)
  return (
    <div className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-paper-dim">By size</h3>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-ink/60" role="img" aria-label={portionLine(portions)}>
        {PORTIONS.filter((p) => portions[p.id] > 0).map((p) => (
          <div key={p.id} className={p.color} style={{ flexGrow: portions[p.id] }} />
        ))}
      </div>
      <ul className={`grid gap-2 ${shown.length > 3 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {shown.map((p) => {
          const n = portions[p.id]
          const isUsual = p.id === usual.id && n > 0
          return (
            <li
              key={p.id}
              className={`min-w-0 space-y-0.5 rounded-xl px-2.5 py-2 ring-1 ${
                isUsual ? 'bg-ember/10 ring-ember/40' : 'bg-ink/60 ring-smoke-light'
              } ${n === 0 ? 'opacity-50' : ''}`}
            >
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-paper">
                <span className={`h-2 w-2 shrink-0 rounded-full ${p.color}`} aria-hidden="true" />
                {p.label}
                {isUsual && <span className="rounded-full bg-ember px-1.5 text-[10px] font-semibold text-on-ember">Usual</span>}
              </p>
              <p className="font-display text-xl font-semibold tabular-nums text-paper" title={`${formatFull(n)} drinks`}>
                {compactNumber(n)}
              </p>
              <p className="text-[11px] tabular-nums text-paper-dim">
                {n > 0 ? approxVolume(portionMl[p.id]) : '0 mL'} · {pct(n, total)}%
              </p>
              {n > 0 && (
                <p className="text-[10px] text-paper-dim/80">~{Math.round(portionMl[p.id] / n)} mL each</p>
              )}
            </li>
          )
        })}
      </ul>
      {tapon > 0 && <p className="text-xs text-paper-dim">{plural(tapon, 'drink')} of these thrown out (tapon).</p>}
    </div>
  )
}

/**
 * Drinks per session: one stacked bar per session (oldest left, newest
 * right, last CHART_SESSIONS), split by portion. Bars, not a line:
 * sessions are separate, unevenly spaced events, and a line would imply
 * drinking carried on between them. The Drinks | mL switch picks what
 * the height means: a count treats a Light and a Heavy pour the same,
 * mL weighs them (approxMl per portion). Touch has no hover, so tapping
 * a bar picks it and the readout above names that session with an Open
 * link; the newest is picked by default. Only the scale's top is
 * labeled, never a number on every bar.
 */
export function SessionChart({ sessions, onOpenSession }) {
  const [metric, setMetric] = useState('drinks')
  const [pickedId, setPickedId] = useState(null)
  const byMl = metric === 'ml'
  const valueOf = (s) => (byMl ? s.ml : s.pours)
  const shown = sessions.slice(0, CHART_SESSIONS).reverse()
  const max = Math.max(1, ...shown.map(valueOf))
  const picked = shown.find((s) => s.sessionId === pickedId) ?? shown[shown.length - 1]
  const scaleTop = byMl ? compactVolumeText(max) : compactNumber(max)

  return (
    <section className="space-y-3 rounded-2xl bg-smoke p-4 ring-1 ring-smoke-light">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-paper">
            {byMl ? 'Volume per session' : 'Drinks per session'}
          </h2>
          {sessions.length > CHART_SESSIONS && <p className="text-[11px] text-paper-dim">Last {CHART_SESSIONS} sessions</p>}
        </div>
        <div role="radiogroup" aria-label="Bar height" className="flex shrink-0 rounded-full bg-ink/60 p-0.5 ring-1 ring-smoke-light">
          {[
            { id: 'drinks', label: 'Drinks' },
            { id: 'ml', label: 'mL' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={metric === m.id}
              onClick={() => setMetric(m.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                metric === m.id ? 'bg-smoke-light text-paper shadow-sm' : 'text-paper-dim hover:text-paper'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Readout for the picked bar */}
      <div className="flex items-center gap-3 rounded-xl bg-ink/60 px-3 py-2 ring-1 ring-smoke-light" aria-live="polite">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-paper [overflow-wrap:anywhere]">{sessionTitle(picked)}</p>
          <p className="text-xs text-paper-dim">
            <span className="font-semibold text-paper">{byMl ? approxVolume(picked.ml) : plural(picked.pours, 'drink')}</span>
            {picked.pours > 0
              ? ` · ${byMl ? plural(picked.pours, 'drink') : approxVolume(picked.ml)} · ${portionLine(picked.portions)}`
              : ''}
            {picked.passes > 0 ? ` · ${compactNumber(picked.passes)} passed` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenSession(picked.sessionId)}
          className="shrink-0 rounded-full bg-ember px-3 py-1 text-xs font-semibold text-on-ember transition active:scale-95"
        >
          Open
        </button>
      </div>

      <div className="flex gap-2">
        <div className="flex h-36 shrink-0 flex-col justify-between py-0.5 text-right text-[10px] tabular-nums text-paper-dim">
          <span className="whitespace-nowrap">{scaleTop}</span>
          <span>0</span>
        </div>
        <div className="relative flex h-36 min-w-0 flex-1 items-end gap-1.5 border-b border-smoke-light">
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-smoke-light" aria-hidden="true" />
          {shown.map((s) => {
            const isPicked = s.sessionId === picked.sessionId
            const value = valueOf(s)
            return (
              <button
                key={s.sessionId}
                type="button"
                onClick={() => setPickedId(s.sessionId)}
                aria-pressed={isPicked}
                aria-label={`${sessionTitle(s)}: ${plural(s.pours, 'drink')}, ${approxVolume(s.ml)}`}
                className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
              >
                <span
                  className={`mx-auto flex w-full max-w-7 flex-col gap-0.5 overflow-hidden rounded-t transition-[height,opacity] duration-300 ${
                    isPicked ? 'opacity-100' : 'opacity-55 group-hover:opacity-80'
                  }`}
                  style={{ height: value > 0 ? `${(value / max) * 100}%` : '2px' }}
                >
                  {value === 0 ? (
                    <span className="h-full bg-smoke-light" />
                  ) : (
                    STACK_TOP_DOWN.filter((p) => s.portions[p.id] > 0).map((p) => (
                      <span
                        key={p.id}
                        className={p.color}
                        style={{ flexGrow: byMl ? s.portionMl[p.id] : s.portions[p.id] }}
                      />
                    ))
                  )}
                </span>
                {isPicked && (
                  <span className="absolute inset-x-0 -bottom-[3px] mx-auto h-[3px] w-4 rounded-full bg-paper" aria-hidden="true" />
                )}
              </button>
            )
          })}
        </div>
      </div>
      {/* x labels: first and last date only, so they never collide */}
      <div className="flex justify-between pl-8 text-[10px] text-paper-dim">
        <span>{shortDate(shown[0].startedAt)}</span>
        {shown.length > 1 && <span>{shortDate(shown[shown.length - 1].startedAt)}</span>}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-paper-dim">
        {STACK_TOP_DOWN.map((p) => (
          <li key={p.id} className="flex items-center gap-1">
            <span className={`h-1.5 w-1.5 rounded-full ${p.color}`} aria-hidden="true" /> {p.label}
          </li>
        ))}
      </ul>
    </section>
  )
}

const TONE_CLASS = { up: 'text-pour-heavy', down: 'text-bamboo', warn: 'text-maroon-dim' }

/**
 * Report: plain-language takeaway rows, grouped (`groups` = [{ id, title }],
 * each row carries `group`). Groups with no rows are skipped. Rows never
 * truncate: label and value share a line when they fit, the value drops
 * under the label when it doesn't, and the detail line always wraps.
 */
export function ReportGroups({ rows, groups }) {
  const filled = groups.map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.id) })).filter((g) => g.rows.length > 0)
  if (filled.length === 0) return null
  return (
    <section className="space-y-3">
      <h2 className="px-1 font-display text-sm font-semibold text-paper">Report</h2>
      {filled.map((g) => (
        <div key={g.id} className="space-y-1.5">
          <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-paper-dim">{g.title}</h3>
          <ul className="divide-y divide-smoke-light overflow-hidden rounded-2xl bg-smoke ring-1 ring-smoke-light">
            {g.rows.map((r) => {
              const content = (
                <>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <span className="text-sm text-paper-dim">{r.label}</span>
                    <span
                      className={`ml-auto text-right font-display text-base font-semibold tabular-nums [overflow-wrap:anywhere] ${
                        TONE_CLASS[r.tone] ?? 'text-paper'
                      }`}
                    >
                      {r.value}
                    </span>
                  </span>
                  {r.sub && <span className="mt-0.5 block text-xs text-paper-dim/80">{r.sub}</span>}
                </>
              )
              return (
                <li key={r.label}>
                  {r.onClick ? (
                    <button
                      type="button"
                      onClick={r.onClick}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-smoke-light"
                    >
                      <span className="min-w-0 flex-1">{content}</span>
                      <ChevronIcon />
                    </button>
                  ) : (
                    <div className="px-4 py-3">{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}

/**
 * Every session, newest first; the latest few, then Show all. Each row
 * shows the count, its Light / Standard / Heavy split and ~mL; `chips`
 * (optional, per session) adds wrapping tags such as the drinks served.
 */
export function SessionList({ sessions, onOpenSession, meta, chips }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? sessions : sessions.slice(0, SESSIONS_PREVIEW)
  return (
    <section className="space-y-2">
      <h2 className="px-1 font-display text-sm font-semibold text-paper">
        Sessions <span className="font-normal text-paper-dim">· {compactNumber(sessions.length)}</span>
      </h2>
      <ul className="space-y-2">
        {shown.map((s) => {
          const tags = chips?.(s) ?? []
          return (
            <li key={s.sessionId}>
              <button
                type="button"
                onClick={() => onOpenSession(s.sessionId)}
                className="flex w-full items-center gap-3 rounded-xl bg-smoke px-3 py-2.5 text-left ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-[0.99]"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 text-sm font-medium text-paper [overflow-wrap:anywhere]">{sessionTitle(s)}</span>
                    <SessionModeBadge mode={s.mode} />
                  </span>
                  <span className="block text-xs text-paper-dim">
                    {s.name ? `${shortDate(s.startedAt)} · ` : ''}
                    {plural(s.pours, 'drink')}
                    {meta ? meta(s) : ''}
                  </span>
                  {s.pours > 0 && (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-paper-dim">
                      {PORTIONS.filter((p) => s.portions[p.id] > 0).map((p) => (
                        <span key={p.id} className="flex items-center gap-1">
                          <span className={`h-1.5 w-1.5 rounded-full ${p.color}`} aria-hidden="true" />
                          {compactNumber(s.portions[p.id])} {p.label}
                        </span>
                      ))}
                      <span>{approxVolume(s.ml)}</span>
                    </span>
                  )}
                  {tags.length > 0 && (
                    <span className="flex flex-wrap gap-1 pt-0.5">
                      {tags.map((n) => (
                        <span key={n} className="rounded-full bg-ink/60 px-2 py-0.5 text-[11px] text-paper-dim ring-1 ring-smoke-light">
                          {n}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <ChevronIcon />
              </button>
            </li>
          )
        })}
      </ul>
      {sessions.length > SESSIONS_PREVIEW && (
        <ShowAllButton expanded={expanded} total={sessions.length} onToggle={() => setExpanded((v) => !v)} />
      )}
    </section>
  )
}
