import { getDatabase } from './db'
import { emptyPortions, mlSql } from '../pour/portions'

/**
 * app/drink-profile: everything one saved drink has been through, for the
 * Drinks screen's profile page. Read-only.
 *
 * A saved drink is a name + bottle size (saved_drinks has one row per
 * pair) and isn't linked to the per-session `drinks` log by id, so it's
 * matched the same way it's identified: same name (case and surrounding
 * spaces ignored) and same volume_ml (both NULL counts as the same). A
 * renamed saved drink therefore stops matching sessions logged under the
 * old name; those sessions keep the name they were logged with.
 *
 * "Drinks" are POUR events tagged with one of those drinks rows
 * (events.drink_id); pours logged before drink_id existed aren't counted.
 * "Bottles" are its rows that were actually served (not just queued and
 * cancelled).
 */

const MATCH = 'LOWER(TRIM(d.name)) = LOWER(TRIM(?)) AND d.volume_ml IS ?'

// app/custom-portions: count and mL per portion (each pour's own mL).
const ML = mlSql('e')
const PORTION_SQL = ['light', 'standard', 'heavy', 'custom']
  .map(
    (id) => `SUM(CASE WHEN e.volume = '${id}' THEN 1 ELSE 0 END) AS ${id},
       SUM(CASE WHEN e.volume = '${id}' THEN ${ML} ELSE 0 END) AS ${id}_ml`,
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

export async function getDrinkActivity(name, volumeMl) {
  const db = getDatabase()
  const args = [name, volumeMl ?? null]

  // Sessions it was served in, with how many bottles were opened.
  const bottlesResult = await db.query(
    `SELECT s.id AS session_id, s.name AS session_name, s.started_at, s.mode, COUNT(*) AS bottles
     FROM drinks d
     JOIN sessions s ON s.id = d.session_id
     WHERE ${MATCH}
       AND (d.status != 'queued' OR EXISTS (SELECT 1 FROM events e WHERE e.drink_id = d.id))
     GROUP BY s.id`,
    args,
  )

  // Pours per session, by portion.
  const poursResult = await db.query(
    `SELECT e.session_id,
       COUNT(*) AS pours,
       ${PORTION_SQL},
       SUM(CASE WHEN e.outcome = 'tapon' THEN 1 ELSE 0 END) AS tapon,
       SUM(CASE WHEN e.pour_kind = 'salo' THEN 1 ELSE 0 END) AS salo,
       SUM(CASE WHEN e.pour_kind = 'extra' THEN 1 ELSE 0 END) AS extra,
       SUM(CASE WHEN e.pour_kind = 'welcome' THEN 1 ELSE 0 END) AS welcome,
       COUNT(DISTINCT e.participant_id) AS drinkers,
       MIN(e.timestamp) AS first_pour,
       MAX(e.timestamp) AS last_pour
     FROM events e
     JOIN drinks d ON d.id = e.drink_id
     WHERE ${MATCH} AND e.type = 'POUR'
     GROUP BY e.session_id`,
    args,
  )

  // Who drank it. Roster people are grouped by person_id (and can open
  // their profile); anyone without one is grouped by the name they had.
  const drinkersResult = await db.query(
    `SELECT
       COALESCE(pa.person_id, 'name:' || LOWER(TRIM(pa.name))) AS who,
       pa.person_id,
       MAX(pe.name) AS person_name,
       MAX(pa.name) AS participant_name,
       MAX(pe.hidden_at) AS hidden_at,
       COUNT(*) AS pours,
       ${PORTION_SQL},
       SUM(CASE WHEN e.outcome = 'tapon' THEN 1 ELSE 0 END) AS tapon,
       COUNT(DISTINCT e.session_id) AS sessions
     FROM events e
     JOIN drinks d ON d.id = e.drink_id
     JOIN participants pa ON pa.id = e.participant_id
     LEFT JOIN people pe ON pe.id = pa.person_id
     WHERE ${MATCH} AND e.type = 'POUR'
     GROUP BY who`,
    args,
  )

  const poursBySession = new Map((poursResult.values ?? []).map((r) => [r.session_id, r]))
  const sessions = (bottlesResult.values ?? [])
    .map((r) => {
      const p = poursBySession.get(r.session_id) ?? {}
      const portions = portionsOf(p)
      const portionMl = portionMlOf(p)
      return {
        sessionId: r.session_id,
        name: r.session_name || '',
        startedAt: r.started_at,
        mode: r.mode,
        bottles: r.bottles ?? 0,
        pours: p.pours ?? 0,
        passes: 0,
        tapon: p.tapon ?? 0,
        salo: p.salo ?? 0,
        extra: p.extra ?? 0,
        welcome: p.welcome ?? 0,
        drinkers: p.drinkers ?? 0,
        firstPour: p.first_pour ?? null,
        lastPour: p.last_pour ?? null,
        portions,
        portionMl,
        ml: sumMl(portionMl),
      }
    })
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))

  const totals = sessions.reduce(
    (t, s) => {
      t.bottles += s.bottles
      t.pours += s.pours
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
      bottles: 0,
      pours: 0,
      tapon: 0,
      salo: 0,
      extra: 0,
      welcome: 0,
      portions: emptyPortions(),
      portionMl: emptyPortions(),
    },
  )
  totals.ml = sumMl(totals.portionMl)

  // "Who loves it": ranked by amount (portion-weighted mL), then by count,
  // so someone who always takes Heavy ranks above someone with more Lights.
  const drinkers = (drinkersResult.values ?? [])
    .map((r) => {
      const portions = portionsOf(r)
      const portionMl = portionMlOf(r)
      return {
        key: r.who,
        personId: r.person_id ?? null,
        name: r.person_name || r.participant_name,
        hidden: !!r.hidden_at,
        pours: r.pours ?? 0,
        tapon: r.tapon ?? 0,
        sessions: r.sessions ?? 0,
        portions,
        portionMl,
        ml: sumMl(portionMl),
      }
    })
    // app/hide-person: hidden people are left out of Who loves it, Top fan
    // and the drinker count; their pours still count in the drink's own
    // totals (sessions, drinks, volume), which come from the queries above.
    .filter((d) => !d.hidden)
    .sort((a, b) => b.ml - a.ml || b.pours - a.pours)
  totals.drinkers = drinkers.length

  return { sessions, totals, drinkers }
}
