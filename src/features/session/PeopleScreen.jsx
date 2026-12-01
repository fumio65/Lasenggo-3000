import { useEffect, useState } from 'react'
import { BackIcon } from '../../shared/components/BackIcon'
import { PeopleIcon } from '../../shared/components/PeopleIcon'
import { deletePeople, getPeople, renamePerson } from '../storage/peopleQueries'
import { PersonDetail } from './PersonDetail'

/**
 * Roster management screen (app/people-roster) — everyone who's ever been
 * typed into "Who's joining", most-recently-used first, with inline rename
 * and delete. Deliberately no "Add" control here: a new person only ever
 * enters the roster organically, by being typed (and autocompleted or not)
 * into the name field at session start — this screen is for tidying up
 * what's already there (a typo, someone who isn't coming around anymore),
 * not for pre-populating it.
 *
 * Renaming here only changes the roster's own name going forward (future
 * suggestions, future sessions) — it never rewrites a past session's own
 * participant name copy, same separation HistoryDetail already relies on
 * for a participant renamed mid-session.
 *
 * app/person-profile: tapping a person opens their profile (PersonDetail:
 * stats, chart, drinks, sessions), and renaming lives there now. Which
 * person is open is owned by App (`openPersonId`), so opening one of
 * their sessions in History and coming Back lands on the same profile.
 */
export function PeopleScreen({ onBack, openPersonId = null, personBackLabel = 'People', onOpenPerson, onOpenSession }) {
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  // app/people-roster-delete-confirm: the ✕ button only *arms* a delete now
  // (same "swipe/tap arms, dialog performs" pattern as History's own
  // delete flow) — removing someone from the roster has no undo, so a
  // single accidental tap on ✕ shouldn't be enough to do it.
  // app/people-bulk-delete: the confirm dialog takes a list, so the same
  // dialog serves the single ✕ and "Remove N selected".
  const [confirmPeople, setConfirmPeople] = useState(null)
  const [deleting, setDeleting] = useState(false)
  // app/people-bulk-delete: Select mode swaps each row's ✕ for a checkbox,
  // with Select all and a Remove bar at the bottom. Removing goes through
  // the same confirm dialog, so Select all + Remove is two deliberate taps
  // plus a confirm, never one accidental one.
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const allSelected = people.length > 0 && selectedIds.size === people.length

  function startSelecting() {
    setSelectedIds(new Set())
    setSelecting(true)
  }

  function stopSelecting() {
    setSelecting(false)
    setSelectedIds(new Set())
  }

  function toggleSelected(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    setSelectedIds(allSelected ? new Set() : new Set(people.map((p) => p.id)))
  }

  useEffect(() => {
    getPeople()
      .then(setPeople)
      .catch((err) => console.error('Failed to load people roster', err))
      .finally(() => setLoading(false))
  }, [])

  async function handleRename(id, first, last) {
    const trimmedFirst = first.trim()
    const trimmedLast = last.trim()
    if (!id || !trimmedFirst) return
    const fullName = trimmedLast ? `${trimmedFirst} ${trimmedLast}` : trimmedFirst
    try {
      await renamePerson(id, trimmedFirst, trimmedLast)
      setPeople((prev) =>
        prev.map((p) =>
          p.id === id
            ? { ...p, name: fullName, first_name: trimmedFirst, last_name: trimmedLast || null }
            : p,
        ),
      )
    } catch (err) {
      console.error('Failed to rename person', err)
    }
  }

  async function handleConfirmDelete() {
    if (!confirmPeople?.length) return
    const ids = confirmPeople.map((p) => p.id)
    setDeleting(true)
    try {
      await deletePeople(ids)
      const removed = new Set(ids)
      setPeople((prev) => prev.filter((p) => !removed.has(p.id)))
      setConfirmPeople(null)
      if (selecting) stopSelecting()
    } catch (err) {
      console.error('Failed to delete people', err)
    } finally {
      setDeleting(false)
    }
  }

  const selectedPeople = people.filter((p) => selectedIds.has(p.id))

  const openPerson = openPersonId ? people.find((p) => p.id === openPersonId) : null
  if (openPerson) {
    return (
      <PersonDetail
        key={openPerson.id}
        person={openPerson}
        backLabel={personBackLabel}
        onBack={() => onOpenPerson(null)}
        onRename={(first, last) => handleRename(openPerson.id, first, last)}
        onOpenSession={(sessionId) => onOpenSession(openPerson.id, sessionId)}
      />
    )
  }

  return (
    <div className="min-h-screen bg-ink px-6 py-10 text-paper">
      <div className="mx-auto max-w-md space-y-6">
        <header className="space-y-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-full bg-smoke px-3 py-1.5 text-sm text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
          >
            <BackIcon /> Back
          </button>
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight">People</h1>
            {people.length > 0 && (
              <button
                type="button"
                onClick={selecting ? stopSelecting : startSelecting}
                className="rounded-full bg-smoke px-3.5 py-1.5 text-sm font-medium text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
              >
                {selecting ? 'Cancel' : 'Select'}
              </button>
            )}
          </div>
          <p className="text-sm text-paper-dim">
            Everyone who's shown up before. Tap someone to see what they've been drinking, or
            remove someone who isn't coming around. New names join this list on their own the next time you type
            one in "Who's joining".
          </p>
        </header>

        {loading ? (
          <ul className="space-y-2" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-12 animate-pulse rounded-xl bg-smoke" />
            ))}
          </ul>
        ) : people.length === 0 ? (
          <div className="rounded-xl border border-dashed border-smoke-light px-4 py-8 text-center text-sm text-paper-dim">
            <PeopleIcon className="mx-auto mb-2 h-5 w-5 opacity-40" />
            No one yet. Names you add to a session show up here automatically.
          </div>
        ) : (
          <div className="space-y-2">
            {selecting && (
              <div className="flex items-center justify-between px-1">
                <span className="text-sm text-paper-dim" aria-live="polite">
                  {selectedIds.size === 0 ? 'Tap people to select them' : `${selectedIds.size} selected`}
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="rounded-full px-3 py-1 text-sm font-semibold text-ember transition hover:bg-ember/10 active:scale-95"
                >
                  {allSelected ? 'Deselect all' : `Select all (${people.length})`}
                </button>
              </div>
            )}
            <ul className="space-y-2">
              {people.map((person) => {
                if (selecting) {
                  const checked = selectedIds.has(person.id)
                  return (
                    <li key={person.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleSelected(person.id)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition active:scale-[0.99] ${
                          checked ? 'bg-maroon/10 ring-maroon/40' : 'bg-smoke ring-smoke-light'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 transition ${
                            checked ? 'bg-maroon text-on-maroon ring-maroon' : 'bg-ink ring-smoke-light'
                          }`}
                        >
                          {checked && (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                              <path d="m5 12 5 5 9-10" />
                            </svg>
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm text-paper">{person.name}</span>
                      </button>
                    </li>
                  )
                }
                return (
                  <li
                    key={person.id}
                    className="flex items-center gap-2 rounded-xl bg-smoke px-3 py-2.5 ring-1 ring-smoke-light"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPerson(person.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-sm text-paper transition hover:text-ember"
                    >
                      <span className="truncate">{person.name}</span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-paper-dim" aria-hidden="true">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPeople([person])}
                      aria-label={`Remove ${person.name} from the roster`}
                      className="shrink-0 rounded-lg px-2.5 py-1.5 text-maroon-dim transition hover:bg-maroon/20 active:scale-90"
                    >
                      ✕
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {/* app/people-bulk-delete: Remove bar, pinned to the bottom so it's
            reachable however long the list is. */}
        {selecting && (
          <div className="sticky bottom-0 -mx-6 bg-linear-to-t from-ink from-70% to-transparent px-6 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setConfirmPeople(selectedPeople)}
              disabled={selectedIds.size === 0}
              className="w-full rounded-xl bg-maroon px-4 py-3 text-sm font-semibold text-on-maroon transition active:scale-95 disabled:opacity-40"
            >
              {selectedIds.size === 0
                ? 'Remove'
                : allSelected
                  ? `Remove everyone (${selectedIds.size})`
                  : `Remove ${selectedIds.size} ${selectedIds.size === 1 ? 'person' : 'people'}`}
            </button>
          </div>
        )}
      </div>

      {/* app/people-roster-delete-confirm: same warning-dialog shape as
          History's delete flows — tapping ✕ only arms this, confirming
          here is what actually deletes (deletePeople, also used for a single
          person). app/people-bulk-delete: takes a list of people. */}
      {confirmPeople && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => !deleting && setConfirmPeople(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
          >
            <h2 className="font-display text-base font-semibold text-paper">
              {confirmPeople.length === 1
                ? 'Remove this person?'
                : confirmPeople.length === people.length
                  ? `Remove all ${confirmPeople.length} people?`
                  : `Remove ${confirmPeople.length} people?`}
            </h2>
            <p className="text-sm text-paper-dim">
              Removes{' '}
              <span className="text-paper">
                {confirmPeople.length === 1
                  ? confirmPeople[0].name
                  : confirmPeople.length <= 3
                    ? confirmPeople.map((p) => p.name).join(', ')
                    : `${confirmPeople.slice(0, 2).map((p) => p.name).join(', ')} and ${confirmPeople.length - 2} others`}
              </span>{' '}
              from the roster. Past sessions keep their own record of them — this only stops them
              showing up in future suggestions. This can't be undone.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmPeople(null)}
                disabled={deleting}
                className="flex-1 rounded-xl px-3 py-2 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="flex-1 rounded-xl bg-maroon px-3 py-2 text-sm font-semibold text-on-maroon transition active:scale-95 disabled:opacity-40"
              >
                {deleting ? 'Removing…' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
