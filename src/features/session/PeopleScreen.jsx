import { useEffect, useRef, useState } from 'react'
import { BackIcon } from '../../shared/components/BackIcon'
import { PeopleIcon } from '../../shared/components/PeopleIcon'
import { EyeIcon, EyeOffIcon } from '../../shared/components/EyeOffIcon'
import { getPeople, renamePerson, setPeopleHidden } from '../storage/peopleQueries'
import { PersonDetail } from './PersonDetail'

/**
 * Roster management screen (app/people-roster) — everyone who's ever been
 * typed into "Who's joining", most-recently-used first. Deliberately no
 * "Add" control here: a new person only ever enters the roster
 * organically, by being typed (and autocompleted or not) into the name
 * field at session start — this screen is for tidying up what's already
 * there, not for pre-populating it.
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
 *
 * app/hide-person: removing someone is Hide, not delete. A hidden person
 * leaves the main list and name suggestions, but keeps every session,
 * drink and their profile (the record of what they drank is never
 * destroyed). All of it is secret, nothing on screen hints at it (user
 * request: "hide is too obvious"): tapping the "People" title 5 times
 * quickly unlocks a Hide button on each row ("Hide X?" sheet), Select
 * mode (hides several at once) and the "Hidden (N)" section (Unhide, open
 * their profile). 5 more taps, or leaving the screen, locks it again.
 * A long-press was tried first and dropped: an accidental one would have
 * given the secret away.
 */

const SECRET_TAPS = 5
const SECRET_TAP_WINDOW_MS = 1500
export function PeopleScreen({ onBack, openPersonId = null, personBackLabel = 'People', onOpenPerson, onOpenSession }) {
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  // app/hide-person: the secret controls (Hidden section + Select).
  const [unlocked, setUnlocked] = useState(false)
  const titleTaps = useRef([])
  // Person whose Hide button was tapped, waiting on the "Hide X?" sheet.
  const [confirmHide, setConfirmHide] = useState(null)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())

  const visible = people.filter((p) => !p.hidden_at)
  const hidden = people.filter((p) => p.hidden_at)
  const allSelected = visible.length > 0 && selectedIds.size === visible.length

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
    setSelectedIds(allSelected ? new Set() : new Set(visible.map((p) => p.id)))
  }

  useEffect(() => {
    getPeople()
      .then(setPeople)
      .catch((err) => console.error('Failed to load people roster', err))
      .finally(() => setLoading(false))
  }, [])

  function handleTitleTap() {
    const now = Date.now()
    const recent = titleTaps.current.filter((t) => now - t < SECRET_TAP_WINDOW_MS)
    recent.push(now)
    titleTaps.current = recent
    if (recent.length >= SECRET_TAPS) {
      titleTaps.current = []
      if (unlocked) {
        setShowHidden(false)
        stopSelecting()
      }
      setUnlocked(!unlocked)
    }
  }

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

  async function setHidden(ids, hide) {
    if (!ids.length || busy) return
    setBusy(true)
    try {
      const hiddenAt = await setPeopleHidden(ids, hide)
      const changed = new Set(ids)
      setPeople((prev) => prev.map((p) => (changed.has(p.id) ? { ...p, hidden_at: hiddenAt } : p)))
      if (selecting) stopSelecting()
      setConfirmHide(null)
    } catch (err) {
      console.error(hide ? 'Failed to hide people' : 'Failed to unhide people', err)
    } finally {
      setBusy(false)
    }
  }

  const openPerson = openPersonId ? people.find((p) => p.id === openPersonId) : null
  if (openPerson) {
    return (
      <PersonDetail
        key={openPerson.id}
        person={openPerson}
        backLabel={personBackLabel}
        onBack={() => onOpenPerson(null)}
        onRename={(first, last) => handleRename(openPerson.id, first, last)}
        onSetHidden={(hide) => setHidden([openPerson.id], hide)}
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
            {/* app/hide-person: 5 quick taps here toggle the secret controls. */}
            <h1
              onClick={handleTitleTap}
              className="select-none font-display text-2xl font-semibold tracking-tight"
            >
              People
            </h1>
            {unlocked && visible.length > 0 && (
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
            Everyone who's shown up before. Tap someone to see what they've been drinking. New names
            join this list on their own the next time you type one in "Who's joining".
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
            {visible.length === 0 && (
              <div className="rounded-xl border border-dashed border-smoke-light px-4 py-8 text-center text-sm text-paper-dim">
                <PeopleIcon className="mx-auto mb-2 h-5 w-5 opacity-40" />
                No one yet. Names you add to a session show up here automatically.
              </div>
            )}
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
                  {allSelected ? 'Deselect all' : `Select all (${visible.length})`}
                </button>
              </div>
            )}
            <ul className="space-y-2">
              {visible.map((person) => {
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
                          checked ? 'bg-ember/10 ring-ember/40' : 'bg-smoke ring-smoke-light'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 transition ${
                            checked ? 'bg-ember text-on-ember ring-ember' : 'bg-ink ring-smoke-light'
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
                // app/hide-person: the Hide button only exists while the
                // secret controls are unlocked (5 taps on the title).
                return (
                  <li
                    key={person.id}
                    className="flex items-center gap-2 rounded-xl bg-smoke px-3 py-2.5 ring-1 ring-smoke-light"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPerson(person.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 py-0.5 text-left text-sm text-paper transition hover:text-ember"
                    >
                      <span className="truncate">{person.name}</span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-paper-dim" aria-hidden="true">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </button>
                    {unlocked && (
                      <button
                        type="button"
                        onClick={() => setConfirmHide(person)}
                        disabled={busy}
                        aria-label={`Hide ${person.name}`}
                        title="Hide"
                        className="shrink-0 rounded-lg p-2 text-paper-dim transition hover:bg-smoke-light hover:text-paper active:scale-90 disabled:opacity-40"
                      >
                        <EyeOffIcon />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>

            {/* app/hide-person: hidden people, collapsed by default. Their
                profile still opens; Unhide puts them back in the list. */}
            {unlocked && hidden.length > 0 && !selecting && (
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => setShowHidden((v) => !v)}
                  aria-expanded={showHidden}
                  className="flex w-full items-center justify-between rounded-lg px-1 py-1.5 text-sm font-medium text-paper-dim transition hover:text-paper"
                >
                  <span className="flex items-center gap-2">
                    <EyeOffIcon />
                    Hidden ({hidden.length})
                  </span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 transition-transform ${showHidden ? 'rotate-180' : ''}`} aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {showHidden && (
                  <ul className="mt-2 space-y-2">
                    {hidden.map((person) => (
                      <li
                        key={person.id}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 ring-1 ring-smoke-light"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenPerson(person.id)}
                          className="min-w-0 flex-1 truncate text-left text-sm text-paper-dim transition hover:text-paper"
                        >
                          {person.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHidden([person.id], false)}
                          disabled={busy}
                          aria-label={`Unhide ${person.name}`}
                          className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold text-ember transition hover:bg-ember/10 active:scale-95 disabled:opacity-40"
                        >
                          <EyeIcon /> Unhide
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {unlocked && !loading && hidden.length === 0 && !selecting && (
          <p className="px-1 text-center text-xs text-paper-dim">No one's hidden.</p>
        )}

        {/* Hide bar, pinned to the bottom so it's reachable however long
            the list is. No confirm: Hide can always be undone. */}
        {selecting && (
          <div className="sticky bottom-0 -mx-6 bg-linear-to-t from-ink from-70% to-transparent px-6 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setHidden([...selectedIds], true)}
              disabled={selectedIds.size === 0 || busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
            >
              <EyeOffIcon />
              {selectedIds.size === 0
                ? 'Hide'
                : allSelected
                  ? `Hide everyone (${selectedIds.size})`
                  : `Hide ${selectedIds.size} ${selectedIds.size === 1 ? 'person' : 'people'}`}
            </button>
          </div>
        )}
      </div>

      {/* app/hide-person: the "Hide X?" sheet behind each row's Hide button. Backdrop / Cancel
          close it without doing anything. */}
      {confirmHide && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => !busy && setConfirmHide(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
          >
            <h2 className="font-display text-base font-semibold text-paper [overflow-wrap:anywhere]">
              Hide {confirmHide.name}?
            </h2>
            <p className="text-sm text-paper-dim">
              They stop showing up here and in name suggestions. Their sessions and drinks stay in
              History.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmHide(null)}
                disabled={busy}
                className="flex-1 rounded-xl px-3 py-2 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setHidden([confirmHide.id], true)}
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-ember px-3 py-2 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
              >
                <EyeOffIcon /> Hide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
