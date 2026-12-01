import { getDatabase } from './db'

/**
 * app/reset-all-data: the local half of "Reset all data". Every table that
 * holds the user's records, emptied (the tables themselves stay, so the
 * app keeps working straight after). Tombstones go too: once the online
 * copy is deleted there's nothing left for them to guard against, and
 * until it is, pull.js doesn't run at all (see sync/remoteReset.js).
 */

// Children before parents, same order deleteSession uses.
const TABLES = [
  'events',
  'drinks',
  'participants',
  'sessions',
  'people',
  'saved_drinks',
  'deleted_people',
  'deleted_saved_drinks',
]

/** What a reset would erase, for the confirm dialog. */
export async function getDataCounts() {
  const db = getDatabase()
  const count = async (table) => (await db.query(`SELECT COUNT(*) AS n FROM ${table}`)).values?.[0]?.n ?? 0
  const [sessions, people, drinks] = await Promise.all([count('sessions'), count('people'), count('saved_drinks')])
  return { sessions, people, drinks }
}

export async function deleteAllLocalData() {
  const db = getDatabase()
  for (const table of TABLES) {
    await db.run(`DELETE FROM ${table}`, [], false)
  }
}
