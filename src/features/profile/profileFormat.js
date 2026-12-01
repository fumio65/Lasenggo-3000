import { compactNumber, compactVolumeText } from '../../shared/formatNumber'

/**
 * Shared constants and text helpers for the profile pages (person:
 * app/person-profile, drink: app/drink-profile). Components live in
 * ProfileParts.jsx; this file is plain JS so it can export non-components.
 */

// Portion colors match ParticipantStatBar / VolumeLegend, so a portion
// reads the same here as in a live session or History.
export const PORTIONS = [
  { id: 'light', label: 'Light', color: 'bg-pour-light' },
  { id: 'standard', label: 'Standard', color: 'bg-ember' },
  { id: 'heavy', label: 'Heavy', color: 'bg-pour-heavy' },
  // app/custom-portions: any mL picked on the spot.
  { id: 'custom', label: 'Custom', color: 'bg-paper/60' },
]
// Bars drawn top-down, heaviest on top, lightest on the baseline.
export const STACK_TOP_DOWN = [...PORTIONS].reverse()

export const CHART_SESSIONS = 10
// Fewer sessions than this and the chart says nothing the totals don't.
export const CHART_MIN_SESSIONS = 3
// Long lists show this many first, then "Show all N". Nothing on a
// profile truncates text with "…"; long names and details wrap instead.
export const SESSIONS_PREVIEW = 10
export const LIST_PREVIEW = 5

export { emptyPortions } from '../pour/portions'

/** app/custom-portions: total of a per-portion mL object. Each pour's mL
 * is its own (events.ml), so mL is summed per portion in SQL rather than
 * worked out from a fixed size per portion. */
export function sumMl(portionMl) {
  return Object.values(portionMl ?? {}).reduce((sum, n) => sum + (n ?? 0), 0)
}

export function shortDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function longDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
}

export function sessionTitle(s) {
  return s.name || longDate(s.startedAt)
}

export function plural(n, one, many = `${one}s`) {
  return `${compactNumber(n)} ${n === 1 ? one : many}`
}

export function approxVolume(ml) {
  return ml > 0 ? `~${compactVolumeText(ml)}` : '0 mL'
}

export function pct(part, whole) {
  return whole > 0 ? Math.round((part / whole) * 100) : 0
}

export function oneDecimal(n) {
  return compactNumber(Math.round(n * 10) / 10)
}

/** "12 min", "1 h 20 min", "under a minute". */
export function formatMinutes(min) {
  if (min < 1) return 'under a minute'
  if (min < 60) return `${Math.round(min)} min`
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return m ? `${compactNumber(h)} h ${m} min` : `${compactNumber(h)} h`
}

/** "today", "yesterday", "5 days ago", else the date. */
export function relativeDay(iso) {
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((start(new Date()) - start(new Date(iso))) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  return longDate(iso)
}

/** Light · Standard · Heavy counts as one muted line, skipping zeros. */
export function portionLine(portions) {
  return PORTIONS.filter((p) => portions[p.id] > 0)
    .map((p) => `${compactNumber(portions[p.id])} ${p.label}`)
    .join(' · ')
}

/** The portion with the most pours (ties go to the lighter one). */
export function usualPortion(portions) {
  return PORTIONS.reduce((a, b) => (portions[b.id] > portions[a.id] ? b : a))
}

/**
 * Report rows shared by both profiles: average per session, the recent
 * trend, pace, and the biggest session. `noun` is what a pour is called
 * on that page ("drink"), `whose` fills "of their/its N drinks".
 */
export function sessionReportRows(sessions, totals, { onOpenSession, whose = 'their', paceSub }) {
  const rows = []
  const avg = totals.pours / sessions.length
  rows.push({
    group: 'drinking',
    label: 'Average per session',
    value: `${oneDecimal(avg)} drinks`,
    sub: `${plural(totals.pours, 'drink')} over ${plural(sessions.length, 'session')} · about ${compactVolumeText(
      Math.round(totals.ml / sessions.length),
    )} each`,
  })

  if (sessions.length >= 4) {
    const recent = sessions.slice(0, 3)
    const earlier = sessions.slice(3)
    const recentAvg = recent.reduce((n, s) => n + s.pours, 0) / recent.length
    const earlierAvg = earlier.reduce((n, s) => n + s.pours, 0) / earlier.length
    if (earlierAvg > 0) {
      const change = Math.round(((recentAvg - earlierAvg) / earlierAvg) * 100)
      const steady = Math.abs(change) < 10
      rows.push({
        group: 'drinking',
        label: 'Lately',
        value: steady ? 'Steady' : `${change > 0 ? '↑' : '↓'} ${compactNumber(Math.abs(change))}%`,
        tone: steady ? null : change > 0 ? 'up' : 'down',
        sub: `Last 3 sessions ${oneDecimal(recentAvg)} drinks avg vs ${oneDecimal(earlierAvg)} before`,
      })
    }
  }

  let spanMs = 0
  let gaps = 0
  for (const s of sessions) {
    if (s.pours >= 2 && s.firstPour && s.lastPour) {
      spanMs += new Date(s.lastPour) - new Date(s.firstPour)
      gaps += s.pours - 1
    }
  }
  if (gaps > 0 && spanMs > 0) {
    rows.push({
      group: 'drinking',
      label: 'Pace',
      value: `1 every ${formatMinutes(spanMs / gaps / 60000)}`,
      sub: paceSub,
    })
  }

  const biggest = sessions.reduce((a, b) => (b.pours > a.pours ? b : a))
  if (biggest.pours > 0 && sessions.length > 1) {
    rows.push({
      group: 'drinking',
      label: 'Biggest session',
      value: plural(biggest.pours, 'drink'),
      sub: `${compactNumber(biggest.pours)} of ${whose} ${plural(totals.pours, 'drink')} · ${sessionTitle(biggest)}${
        biggest.name ? ` · ${shortDate(biggest.startedAt)}` : ''
      }`,
      onClick: () => onOpenSession(biggest.sessionId),
    })
  }
  return rows
}
