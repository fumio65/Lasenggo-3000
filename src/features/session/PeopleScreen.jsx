import { useEffect, useRef, useState } from 'react'
import { BackIcon } from '../../shared/components/BackIcon'
import { PeopleIcon } from '../../shared/components/PeopleIcon'
import { deletePerson, getPeople, renamePerson } from '../storage/peopleQueries'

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
 */
export function PeopleScreen({ onBack }) {
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState(null)
  const [editFirst, setEditFirst] = useState('')
  const [editLast, setEditLast] = useState('')
  const editInputRef = useRef(null)
  // app/people-roster-delete-confirm: the ✕ button only *arms* a delete now
  // (same "swipe/tap arms, dialog performs" pattern as History's own
  // delete flow) — removing someone from the roster has no undo, so a
  // single accidental tap on ✕ shouldn't be enough to do it.
  const [confirmPerson, setConfirmPerson] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    getPeople()
      .then(setPeople)
      .catch((err) => console.error('Failed to load people roster', err))
      .finally(() => setLoading(false))
  }, [])

  function startEdit(person) {
    setEditingId(person.id)
    setEditFirst(person.first_name || person.name)
    setEditLast(person.last_name || '')
  }

  async function saveEdit() {
    const id = editingId
    const trimmedFirst = editFirst.trim()
    const trimmedLast = editLast.trim()
    setEditingId(null)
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
    if (!confirmPerson) return
    setDeleting(true)
    try {
      await deletePerson(confirmPerson.id)
      setPeople((prev) => prev.filter((p) => p.id !== confirmPerson.id))
      setConfirmPerson(null)
    } catch (err) {
      console.error('Failed to delete person', err)
    } finally {
      setDeleting(false)
    }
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
          <h1 className="font-display text-2xl font-semibold tracking-tight">People</h1>
          <p className="text-sm text-paper-dim">
            Everyone who's shown up before — tap a name to fix a typo, or remove someone who
            isn't coming around. New names join this list on their own the next time you type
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
          <ul className="space-y-2">
            {people.map((person) => {
              const isEditing = editingId === person.id
              return (
                <li
                  key={person.id}
                  className="flex items-center gap-2 rounded-xl bg-smoke px-3 py-2.5 ring-1 ring-smoke-light"
                >
                  {isEditing ? (
                    // app/participant-first-last-name: saves on blur at the
                    // *container* level, checked via relatedTarget - tabbing
                    // from First to Last moves focus to a sibling still
                    // inside this div, so that doesn't commit/close the
                    // edit; only focus actually leaving both fields does.
                    // A single input's onBlur (the old, one-field version
                    // of this) would've closed editing the moment someone
                    // tabbed from First into Last.
                    <div
                      className="flex min-w-0 flex-1 gap-1.5"
                      onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) saveEdit()
                      }}
                    >
                      <input
                        ref={editInputRef}
                        autoFocus
                        value={editFirst}
                        onChange={(e) => setEditFirst(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveEdit()
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                        placeholder="First name"
                        aria-label="First name"
                        className="min-w-0 flex-1 rounded-lg bg-ink px-2 py-1 text-sm text-paper outline-none ring-1 ring-ember"
                      />
                      <input
                        value={editLast}
                        onChange={(e) => setEditLast(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveEdit()
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                        placeholder="Last name"
                        aria-label="Last name"
                        className="min-w-0 flex-1 rounded-lg bg-ink px-2 py-1 text-sm text-paper outline-none ring-1 ring-ember"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startEdit(person)}
                      className="min-w-0 flex-1 truncate text-left text-sm text-paper transition hover:text-ember"
                      title="Edit name"
                    >
                      {person.name}
                    </button>
                  )}
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => setConfirmPerson(person)}
                      aria-label={`Remove ${person.name} from the roster`}
                      className="shrink-0 rounded-lg px-2.5 py-1.5 text-maroon-dim transition hover:bg-maroon/20 active:scale-90"
                    >
                      ✕
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* app/people-roster-delete-confirm: same warning-dialog shape as
          History's delete flows — tapping ✕ only arms this, confirming
          here is what actually calls deletePerson. */}
      {confirmPerson && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => !deleting && setConfirmPerson(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
          >
            <h2 className="font-display text-base font-semibold text-paper">Remove this person?</h2>
            <p className="text-sm text-paper-dim">
              Removes <span className="text-paper">{confirmPerson.name}</span> from the roster.
              Past sessions keep their own record of them — this only stops them showing up in
              future suggestions. This can't be undone.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmPerson(null)}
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
