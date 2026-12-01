import { useEffect, useRef, useState } from 'react'
import { GlassIcon } from '../../shared/components/GlassIcon'

const PAUSE_REASONS = ['Drunk', 'Went home', 'Ran away', 'Emergency', 'Other']

/**
 * "Manage participants" overlay for an active session (app/pause-participant,
 * app/edit-participant-name) — the two real-world cases this covers both
 * reduce to the same toggle: someone who's had too much, or who's stepped
 * out for an emergency and might come back, should drop out of the turn
 * rotation without their name disappearing or their pours/passes so far
 * being lost. There's no separate "remove" — Pause *is* the remove, and
 * Resume is how they rejoin if they come back.
 *
 * app/pause-reason-tag: Pause asks for a reason *before* it takes effect,
 * tapping a chip (Drunk / Went home / Takas / Emergency / Other) — not an
 * afterthought you could skip. The real case this protects is the person
 * who never taps Resume (went home, snuck off/"takas") — if the reason
 * weren't captured at the moment of pausing, it'd never get captured at
 * all. Resuming never needs a reason; it's just "they're back".
 */
export function ParticipantManagerSheet({
  participants,
  pausedIds,
  pauseReasons,
  onRename,
  onPause,
  onResume,
  onAdd,
  arrivals = [],
  canWelcome = false,
  onWelcome,
  onWelcomePass,
  onClose,
}) {
  const [editingId, setEditingId] = useState(null)
  const [editFirst, setEditFirst] = useState('')
  const [editLast, setEditLast] = useState('')
  const [newFirst, setNewFirst] = useState('')
  const [newLast, setNewLast] = useState('')
  const [pausingId, setPausingId] = useState(null)

  // UX fix: with a long roster, adding someone appends them off the
  // bottom of this scrollable list — they were there, just out of view,
  // with no indication anything happened. Scroll to the new last row
  // whenever the list grows (not on every render — e.g. not when a pause
  // toggle changes nothing about the list's length).
  const listRef = useRef(null)
  const prevCountRef = useRef(participants.length)
  useEffect(() => {
    if (participants.length > prevCountRef.current) {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
    }
    prevCountRef.current = participants.length
  }, [participants.length])

  // First and last name are separate fields here too, matching Who's
  // joining (app/participant-first-last-name). With one box, "Juan
  // Delacruz" became a first name with no last name.
  function startEdit(p) {
    setEditingId(p.id)
    setEditFirst(p.firstName || p.name)
    setEditLast(p.lastName || '')
  }

  function saveEdit() {
    if (editingId && editFirst.trim()) onRename(editingId, editFirst, editLast)
    setEditingId(null)
  }

  // The edit has two inputs, so only save when focus leaves both of them
  // (tabbing from First to Last shouldn't end the edit).
  function handleEditBlur(e) {
    if (e.currentTarget.contains(e.relatedTarget)) return
    saveEdit()
  }

  function handleEditKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault()
      saveEdit()
    }
    if (e.key === 'Escape') setEditingId(null)
  }

  function submitAdd(e) {
    e.preventDefault()
    const first = newFirst.trim()
    if (!first) return
    const last = newLast.trim()
    setNewFirst('')
    setNewLast('')
    onAdd(first, last)
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-paper">Manage participants</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-2 py-1 text-sm text-paper-dim transition hover:text-paper active:scale-95"
          >
            Done
          </button>
        </div>

        <ul ref={listRef} className="max-h-[60vh] space-y-2 overflow-y-auto no-scrollbar">
          {participants.map((p) => {
            const isPaused = pausedIds.has(p.id)
            const isEditing = editingId === p.id
            return (
              <li
                key={p.id}
                className={`flex items-center gap-2 rounded-xl bg-ink px-3 py-2 ring-1 ring-smoke-light ${
                  isPaused ? 'opacity-60' : ''
                }`}
              >
                {isEditing ? (
                  <div className="flex min-w-0 flex-1 gap-1.5" onBlur={handleEditBlur}>
                    <input
                      autoFocus
                      value={editFirst}
                      onChange={(e) => setEditFirst(e.target.value)}
                      onKeyDown={handleEditKeyDown}
                      placeholder="First name"
                      aria-label="First name"
                      autoComplete="off"
                      className="min-w-0 flex-1 rounded-lg bg-smoke px-2 py-1 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
                    />
                    <input
                      value={editLast}
                      onChange={(e) => setEditLast(e.target.value)}
                      onKeyDown={handleEditKeyDown}
                      placeholder="Last name"
                      aria-label="Last name"
                      autoComplete="off"
                      className="min-w-0 flex-1 rounded-lg bg-smoke px-2 py-1 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="min-w-0 flex-1 truncate text-left text-sm text-paper transition hover:text-ember"
                    title="Edit name"
                  >
                    {p.name}
                  </button>
                )}

                {isPaused && !isEditing && (
                  <span
                    title={pauseReasons?.[p.id]}
                    className="shrink-0 rounded-full bg-smoke px-1.5 py-0.5 text-[10px] font-medium text-paper-dim ring-1 ring-smoke-light"
                  >
                    Paused{pauseReasons?.[p.id] ? ` · ${pauseReasons[p.id]}` : ''}
                  </span>
                )}

                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => (isPaused ? onResume(p.id) : setPausingId(p.id))}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition active:scale-95 ${
                      isPaused
                        ? 'bg-ember text-on-ember'
                        : 'bg-smoke text-paper-dim ring-1 ring-smoke-light hover:text-paper'
                    }`}
                  >
                    {isPaused ? 'Resume' : 'Pause'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>

        {pausingId && (
          <div className="space-y-2 rounded-xl bg-ink px-3 py-3 ring-1 ring-smoke-light">
            <p className="text-xs text-paper-dim">
              Why is {participants.find((p) => p.id === pausingId)?.name} stepping out?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PAUSE_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => {
                    onPause(pausingId, reason)
                    setPausingId(null)
                  }}
                  className="rounded-full bg-smoke px-2.5 py-1 text-xs text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
                >
                  {reason}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPausingId(null)}
                className="rounded-full px-2.5 py-1 text-xs text-paper-dim transition hover:text-paper active:scale-95"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <form onSubmit={submitAdd} className="space-y-1.5">
          <p className="px-1 text-xs text-paper-dim">Add someone who just joined</p>
          <div className="flex items-center gap-2">
            <input
              value={newFirst}
              onChange={(e) => setNewFirst(e.target.value)}
              placeholder="First name"
              aria-label="First name"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-lg bg-ink px-3 py-2 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
            />
            <input
              value={newLast}
              onChange={(e) => setNewLast(e.target.value)}
              placeholder="Last name"
              aria-label="Last name"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-lg bg-ink px-3 py-2 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
            />
            <button
              type="submit"
              disabled={!newFirst.trim()}
              className="shrink-0 rounded-lg bg-ember px-3 py-2 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </form>

        {/* app/welcome-drink: some groups hand a drink to whoever just
            arrived, some don't. Everyone added here lands in "Just
            arrived" with their own Pass / Pour — nothing happens unless
            tapped, and Done drops whoever's left with nothing logged.
            Before anyone's added it's a greyed placeholder, so the option
            is visible without being in the way. */}
        {arrivals.length === 0 ? (
          <div className="-mt-1 flex items-center gap-3 rounded-xl bg-ink px-3 py-2.5 opacity-50 ring-1 ring-smoke-light">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-smoke text-paper-dim">
              <GlassIcon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-paper-dim">Hand them a welcome drink</span>
              <span className="block text-xs text-paper-dim/70">Add someone first</span>
            </span>
          </div>
        ) : (
          <div className="-mt-1 space-y-2 rounded-xl bg-ember/10 p-3 ring-1 ring-ember/60">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ember text-on-ember">
                <GlassIcon />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-paper">
                  Just arrived · welcome drink{arrivals.length > 1 ? 's' : ''}
                </p>
                <p className="text-xs text-paper-dim/70">
                  {canWelcome ? 'Optional. Pass counts as a pass for them.' : 'Available after the current drink'}
                </p>
              </div>
            </div>
            <ul className="space-y-1.5">
              {arrivals.map((a) => (
                <li key={a.id} className="flex items-center gap-2 rounded-lg bg-ink px-3 py-2 ring-1 ring-smoke-light">
                  <span className="min-w-0 flex-1 truncate text-sm text-paper">{a.name}</span>
                  <button
                    type="button"
                    disabled={!canWelcome}
                    onClick={() => onWelcomePass?.(a)}
                    className="shrink-0 rounded-full px-3 py-1 text-xs font-medium text-paper-dim ring-1 ring-smoke-light transition hover:text-paper active:scale-95 disabled:opacity-40"
                  >
                    Pass
                  </button>
                  <button
                    type="button"
                    disabled={!canWelcome}
                    onClick={() => onWelcome?.(a)}
                    className="shrink-0 rounded-full bg-ember px-3 py-1 text-xs font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
                  >
                    Pour
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-paper-dim">
          Paused participants are skipped in the turn order but stay in tonight's log. Resume
          anytime.
        </p>
      </div>
    </div>
  )
}
