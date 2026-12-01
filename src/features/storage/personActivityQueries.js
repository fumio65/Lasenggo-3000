import { getDatabase } from './db'
import { emptyPortions, mlSql } from '../pour/portions'

/**
 * app/person-profile: everything one roster person has done across every
 * session, for the People screen's profile page. Read-only.
 *
 * A person is linked to a session through `participants.person_id`, so
 * this only sees sessions where they were added after the roster existed
 * (older rows without a person_id aren't matched by name: two different
 * people can share a name, and a wrong merge is worse than a gap).
 *
 * "Drinks" means POUR events where they were the drinker
 * (`events.participant_id`), including salo / extra / welcome pours.
 * Portions are the pour's Light / Standard / Heavy / Custom size; mL is
 * each pour's own mL (events.ml, or the old fixed size for older rows,
 * app/custom-portions), summed per portion.
 */

const ML = mlSql('e')
const PORTION_SQL = ['light', 'standard', 'heavy', 'custom']
  .map(
    (id) => `SUM(CASE WHEN e.type = 'POUR' AND e.volume = '${id}' THEN 1 ELSE 0 END) AS ${id},
       SUM(CASE WHEN e.type = 'POUR' AND e.volume = '${id}' THEN ${ML} ELSE 0 END) AS ${id}_ml`,
  )
  .join(', ')

const portionsOf = (r) => ({ light: r.light ?? 0, standard: r.standard ?? 0, heavy: r.heavy ?? 0, custom: r.custom ?? 0 })
const portionMlOf = (r) => ({
  light: r.light_ml ?? 0,
  standard: r.standard_ml ?? 0,
  heavy: r.heavy_ml ?? 0,
  custom: r.custom_ml ?? 0,
})
const sumMl = (pm) => pm.light + pm.standard + pm.heavy + pm.custom

export async function getPersonActivity(personId) {
  const db = getDatabase()

  // One row per session they were in, newest first, with their counts.
  const sessionsResult = await db.query(
    `SELECT
       s.id AS session_id, s.name AS session_name, s.started_at, s.ended_at, s.mode,
       pa.id AS participant_id,
       SUM(CASE WHEN e.type = 'POUR' THEN 1 ELSE 0 END) AS pours,
       SUM(CASE WHEN e.type = 'PASS' THEN 1 ELSE 0 END) AS passes,
       ${PORTION_SQL},
       SUM(CASE WHEN e.type = 'POUR' AND e.outcome = 'tapon' THEN 1 ELSE 0 END) AS tapon,
       SUM(CASE WHEN e.type = 'POUR' AND e.pour_kind = 'salo' THEN 1 ELSE 0 END) AS salo,
       SUM(CASE WHEN e.type = 'POUR' AND e.pour_kind = 'extra' THEN 1 ELSE 0 END) AS extra,
       SUM(CASE WHEN e.pour_kind = 'welcome' THEN 1 ELSE 0 END) AS welcome,
       MIN(CASE WHEN e.type = 'POUR' THEN e.timestamp END) AS first_pour,
       MAX(CASE WHEN e.type = 'POUR' THEN e.timestamp END) AS last_pour
     FROM participants pa
     JOIN sessions s ON s.id = pa.session_id
     LEFT JOIN events e ON e.participant_id = pa.id
     WHERE pa.person_id = ?
     GROUP BY pa.id
     ORDER BY s.started_at DESC`,
    [personId],
  )

  // Every pour of theirs with what was being served, grouped by drink,
  // portion and session (drink_id is NULL for pours with no drink tracked).
  const poursResult = await db.query(
    `SELECT e.session_id, e.volume, d.name AS drink_name, d.volume_ml AS bottle_ml, COUNT(*) AS n,
       SUM(${ML}) AS ml
     FROM events e
     JOIN participants pa ON pa.id = e.participant_id
     LEFT JOIN drinks d ON d.id = e.drink_id
     WHERE pa.person_id = ? AND e.type = 'POUR'
     GROUP BY e.session_id, e.volume, d.name, d.volume_ml`,
    [personId],
  )

  // app/person-profile report: someone else drank this person's turn
  // for them (salo, logged against the other person with
  // for_participant_id = theirs).
  const coveredResult = await db.query(
    `SELECT COUNT(*) AS n
     FROM events e
     JOIN participants pa ON pa.id = e.for_participant_id
     WHERE pa.person_id = ? AND e.type = 'POUR' AND e.pour_kind = 'salo'`,
    [personId],
  )

  // Times they stepped out, by reason tag (Drunk, Went home, ...).
  const pausesResult = await db.query(
    `SELECT e.note, COUNT(*) AS n
     FROM events e
     JOIN participants pa ON pa.id = e.participant_id
     WHERE pa.person_id = ? AND e.type = 'PAUSE'
     GROUP BY e.note
     ORDER BY n DESC`,
    [personId],
  )

  const sessions = (sessionsResult.values ?? []).map((r) => {
    const portions = portionsOf(r)
    const portionMl = portionMlOf(r)
    return {
      sessionId: r.session_id,
      name: r.session_name || '',
      startedAt: r.started_at,
      endedAt: r.ended_at,
      mode: r.mode,
      pours: r.pours ?? 0,
      passes: r.passes ?? 0,
      tapon: r.tapon ?? 0,
      salo: r.salo ?? 0,
      extra: r.extra ?? 0,
      welcome: r.welcome ?? 0,
      firstPour: r.first_pour ?? null,
      lastPour: r.last_pour ?? null,
      portions,
      portionMl,
      ml: sumMl(portionMl),
      drinkNames: [],
    }
  })
  const bySession = new Map(sessions.map((s) => [s.sessionId, s]))

  // Per drink (name + bottle size, same identity as saved drinks).
  const drinkMap = new Map()
  for (const r of poursResult.values ?? []) {
    const name = r.drink_name || null
    const key = `${name ?? ''}|${r.bottle_ml ?? ''}`
    if (!drinkMap.has(key)) {
      drinkMap.set(key, {
        key,
        name,
        bottleMl: r.bottle_ml ?? null,
        pours: 0,
        portions: emptyPortions(),
        portionMl: emptyPortions(),
        sessions: new Set(),
      })
    }
    const d = drinkMap.get(key)
    d.pours += r.n
    if (r.volume in d.portions) {
      d.portions[r.volume] += r.n
      d.portionMl[r.volume] += r.ml ?? 0
    }
    d.sessions.add(r.session_id)
    const s = bySession.get(r.session_id)
    if (s && name && !s.drinkNames.includes(name)) s.drinkNames.push(name)
  }
  const drinks = [...drinkMap.values()]
    .map((d) => ({ ...d, sessionCount: d.sessions.size, ml: sumMl(d.portionMl), sessions: undefined }))
    .sort((a, b) => b.pours - a.pours)

  const totals = sessions.reduce(
    (t, s) => {
      t.pours += s.pours
      t.passes += s.passes
      t.tapon += s.tapon
      t.salo += s.salo
      t.extra += s.extra
      t.welcome += s.welcome
      for (const k of Object.keys(t.portions)) {
        t.portions[k] += s.portions[k]
        t.portionMl[k] += s.portionMl[k]
      }
      return t
    },
    {
      sessions: sessions.length,
      pours: 0,
      passes: 0,
      tapon: 0,
      salo: 0,
      extra: 0,
      welcome: 0,
      portions: emptyPortions(),
      portionMl: emptyPortions(),
    },
  )
  totals.ml = sumMl(totals.portionMl)
  totals.coveredByOthers = coveredResult.values?.[0]?.n ?? 0

  const pauses = (pausesResult.values ?? []).map((r) => ({ reason: r.note || 'No reason', count: r.n }))

  return { sessions, drinks, totals, pauses }
}

