import { getDatabase } from './db'
import { supabase } from '../sync/supabaseClient'

/**
 * Read/write helpers for the `people` roster (app/people-roster) — a
 * recurring "who comes to tagayan" list, separate from a session's own
 * `participants` rows. Backs two things: the name-autocomplete on
 * ParticipantList's "Who's joining" field, and the roster management
 * screen (rename/delete). Nothing here touches `participants` or `events`
 * directly — those keep their own name copies (see db.js's schema comment)
 * and only carry a `person_id` link forward from the moment someone's added.
 */

/** All people, most recently used first — so autocomplete surfaces whoever
 * you've tagayed with most recently, not alphabetical order. Includes
 * hidden people (app/hide-person, `hidden_at` set): the People screen
 * lists them under "Hidden", and callers that only want visible people
 * (name suggestions) filter on `hidden_at`. */
export async function getPeople() {
  const db = getDatabase()
  const result = await db.query(
    'SELECT id, name, first_name, last_name, last_used_at, hidden_at FROM people ORDER BY last_used_at DESC',
  )
  return result.values ?? []
}

/** Resolves a typed name to a person: reuses an existing roster entry on an
 * exact case-insensitive match (bumping `last_used_at` so they stay near
 * the top of future suggestions), or creates a new one. Always returns a
 * person id — this is the one place new roster entries come from, matching
 * the design note that there's no separate "add to roster" button; adding
 * happens organically by typing a name at session start. */
export async function findOrCreatePerson(firstName, lastName = '') {
  const db = getDatabase()
  const first = firstName.trim()
  const last = (lastName || '').trim()
  const fullName = last ? `${first} ${last}` : first
  const now = new Date().toISOString()

  const existing = await db.query(
    'SELECT id FROM people WHERE name = ? COLLATE NOCASE LIMIT 1',
    [fullName],
  )
  const match = existing.values?.[0]
  if (match) {
    // app/hide-person: typing a hidden person's name back in means they're
    // drinking with the group again, so they come back out of Hidden.
    await db.run(
      'UPDATE people SET last_used_at = ?, synced = CASE WHEN hidden_at IS NULL THEN synced ELSE 0 END, hidden_at = NULL WHERE id = ?',
      [now, match.id],
      false,
    )
    return match.id
  }

  const id = crypto.randomUUID()
  await db.run(
    'INSERT INTO people (id, name, first_name, last_name, created_at, last_used_at, synced) VALUES (?, ?, ?, ?, ?, ?, 0)',
    [id, fullName, first, last || null, now, now],
    false,
  )
  return id
}

/** Renames a roster entry (the master name — a participant row from a past
 * session keeps its own separate copy, so this never rewrites history). */
export async function renamePerson(personId, firstName, lastName = '') {
  const db = getDatabase()
  const first = firstName.trim()
  const last = (lastName || '').trim()
  const fullName = last ? `${first} ${last}` : first
  await db.run(
    'UPDATE people SET name = ?, first_name = ?, last_name = ? WHERE id = ?',
    [fullName, first, last || null, personId],
    false,
  )
}

/** app/hide-person: hides people from the People list and from name
 * suggestions (or brings them back with hidden = false). Nothing else
 * changes: their sessions, drinks, stats and profile all stay, which is
 * the point; it replaces delete on the People screen so removing a name
 * never destroys the record of what they drank. `synced = 0` so the
 * change is pushed (syncPeople sends hidden_at). Returns the new
 * hidden_at value. */
export async function setPeopleHidden(personIds, hidden) {
  const hiddenAt = hidden ? new Date().toISOString() : null
  if (!personIds.length) return hiddenAt
  const db = getDatabase()
  for (const id of personIds) {
    await db.run('UPDATE people SET hidden_at = ?, synced = 0 WHERE id = ?', [hiddenAt, id], false)
  }
  return hiddenAt
}

/** Removes someone from the roster. Past `participants` rows that reference
 * this id are left as-is (an orphaned person_id) rather than cleaned up —
 * harmless, since nothing currently joins back through it except future
 * suggestions/leaderboard aggregation, and those naturally stop surfacing a
 * deleted person going forward.
 *
 * Also records a tombstone in `deleted_people` (see db.js's schema comment)
 * before anything else, so the delete sticks even if the app is offline or
 * closed before a remote cleanup can happen — pullPeople checks this table
 * and will never bring the id back. Deleting the row from Supabase too is
 * best-effort: it keeps a reinstall or another device from seeing the
 * person again, but isn't required for *this* device to honor the delete,
 * so a failure here (offline, not signed in, Supabase down) is swallowed
 * rather than surfaced — the tombstone alone is enough locally. */
export async function deletePerson(personId) {
  const db = getDatabase()
  const now = new Date().toISOString()
  await db.run('DELETE FROM people WHERE id = ?', [personId], false)
  await db.run(
    'INSERT OR REPLACE INTO deleted_people (id, deleted_at) VALUES (?, ?)',
    [personId, now],
    false,
  )
  if (supabase) {
    try {
      await supabase.from('people').delete().eq('id', personId)
    } catch (err) {
      console.warn('Remote delete of person failed — local tombstone still prevents it coming back', err)
    }
  }
}

/** app/people-bulk-delete: removes several roster entries at once, same
 * rules as deletePerson (local delete + tombstone first, remote delete
 * best-effort), but with one Supabase call for the whole batch instead of
 * one per person. */
export async function deletePeople(personIds) {
  if (!personIds.length) return
  const db = getDatabase()
  const now = new Date().toISOString()
  for (const id of personIds) {
    await db.run('DELETE FROM people WHERE id = ?', [id], false)
    await db.run(
      'INSERT OR REPLACE INTO deleted_people (id, deleted_at) VALUES (?, ?)',
      [id, now],
      false,
    )
  }
  if (supabase) {
    try {
      await supabase.from('people').delete().in('id', personIds)
    } catch (err) {
      console.warn('Remote delete of people failed — local tombstones still prevent them coming back', err)
    }
  }
}
