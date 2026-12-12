import { useEffect, useRef, useState } from 'react'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { DragHandle } from '../../shared/components/DragHandle'
import { useDragReorder } from '../../shared/hooks/useDragReorder'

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
 * app/reorder-mid-session: rows can be dragged (dotted handle) or moved
 * with the arrows to change the turn order, same drag as Who's joining.
 * The turn stays with whoever has it (useTurnManager follows the person),
 * and the new order is saved as each row's `seat`.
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
  onReorder,
  currentId = null,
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
  // bottom of the list — they were there, just out of view, with no
  // indication anything happened. Bring the new last row into view
  // whenever the list grows (not on every render — e.g. not when a pause
  // toggle changes nothing about the list's length).
  // app/manage-participants-polish: the whole sheet body scrolls now (not
  // a box inside it), so that body is also the drag's scroller.
  const bodyRef = useRef(null)
  const listRef = useRef(null)
  const { rowRef, handleProps, draggingId } = useDragReorder(participants, onReorder, { scrollRef: bodyRef })
  const prevCountRef = useRef(participants.length)
  useEffect(() => {
    if (participants.length > prevCountRef.current) {
      listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
    prevCountRef.current = participants.length
  }, [participants.length])

  const pausedCount = participants.filter((p) => pausedIds.has(p.id)).length
  const activeCount = participants.length - pausedCount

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
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-participants-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col rounded-3xl bg-smoke shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        {/* app/manage-participants-polish: header stays put while the body
            scrolls, and says how many are in the circle right now. */}
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0">
            <h2 id="manage-participants-title" className="font-display text-lg font-semibold text-paper">
              Manage participants
            </h2>
            <p className="text-xs text-paper-dim">
              {activeCount} in the circle{pausedCount > 0 ? ` · ${pausedCount} paused` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
          >
            Done
          </button>
        </div>

        <div ref={bodyRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-5 pt-1 no-scrollbar">
          <section className="space-y-2">
            <div className="flex items-baseline justify-between px-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-paper-dim">Turn order</p>
              <p className="text-[11px] text-paper-dim/80">Drag to reorder</p>
            </div>

            <ul ref={listRef} className="space-y-1.5">
              {participants.map((p, index) => {
                const isPaused = pausedIds.has(p.id)
                const isEditing = editingId === p.id
                const isDragging = draggingId === p.id
                const isCurrent = p.id === currentId
                const isPausing = pausingId === p.id
                return (
                  <li
                    key={p.id}
                    ref={(node) => rowRef(p.id, node)}
                    className={`relative rounded-2xl bg-ink transition-[box-shadow] duration-150 ${
                      isDragging
                        ? 'z-20 shadow-xl shadow-ink/40 ring-2 ring-ember'
                        : isCurrent
                          ? 'ring-2 ring-ember/50'
                          : 'ring-1 ring-smoke-light'
                    }`}
                  >
                    <div className="flex items-center gap-1 py-1.5 pl-0.5 pr-1.5">
                      <DragHandle
                        {...handleProps(p.id)}
                        isDragging={isDragging}
                        label={`Drag to reorder ${p.name}`}
                      />

                      {/* Seat number: the turn order at a glance. Filled
                          for whoever's up now, dashed while paused. */}
                      <span
                        aria-hidden="true"
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold ${
                          isCurrent
                            ? 'bg-ember text-on-ember'
                            : isPaused
                              ? 'border border-dashed border-paper-dim/50 text-paper-dim'
                              : 'bg-smoke-light text-paper'
                        }`}
                      >
                        {index + 1}
                      </span>

                      {isEditing ? (
                        <div className="ml-1.5 flex min-w-0 flex-1 gap-1.5" onBlur={handleEditBlur}>
                          <input
                            autoFocus
                            value={editFirst}
                            onChange={(e) => setEditFirst(e.target.value)}
                            onKeyDown={handleEditKeyDown}
                            placeholder="First name"
                            aria-label="First name"
                            autoComplete="off"
                            className="min-w-0 flex-1 rounded-lg bg-smoke px-2 py-1.5 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
                          />
                          <input
                            value={editLast}
                            onChange={(e) => setEditLast(e.target.value)}
                            onKeyDown={handleEditKeyDown}
                            placeholder="Last name"
                            aria-label="Last name"
                            autoComplete="off"
                            className="min-w-0 flex-1 rounded-lg bg-smoke px-2 py-1.5 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(p)}
                          title="Edit name"
                          className="group ml-1.5 min-w-0 flex-1 py-0.5 text-left"
                        >
                          <span
                            className={`block truncate text-sm font-medium transition group-hover:text-ember ${
                              isPaused ? 'text-paper-dim' : 'text-paper'
                            }`}
                          >
                            {p.name}
                          </span>
                          {isCurrent && !isPaused && (
                            <span className="block text-[11px] font-semibold text-ember">Up now</span>
                          )}
                          {isPaused && (
                            <span className="block truncate text-[11px] text-paper-dim">
                              Paused{pauseReasons?.[p.id] ? ` · ${pauseReasons[p.id]}` : ''}
                            </span>
                          )}
                        </button>
                      )}

                      {!isEditing && (
                        <>
                          <button
                            type="button"
                            onClick={() => (isPaused ? onResume(p.id) : setPausingId(isPausing ? null : p.id))}
                            className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                              isPaused
                                ? 'bg-ember/15 text-ember hover:bg-ember/25'
                                : isPausing
                                  ? 'bg-smoke-light text-paper'
                                  : 'text-paper-dim ring-1 ring-smoke-light hover:text-paper'
                            }`}
                          >
                            {isPaused ? 'Resume' : 'Pause'}
                          </button>

                          <div className="ml-0.5 flex shrink-0 flex-col">
                            <button
                              type="button"
                              onClick={() => onReorder(index, index - 1)}
                              disabled={index === 0}
                              aria-label={`Move ${p.name} up`}
                              className="flex h-5 w-7 items-center justify-center rounded-md text-paper-dim transition hover:bg-smoke-light hover:text-paper active:scale-90 disabled:opacity-25 disabled:hover:bg-transparent"
                            >
                              <Chevron up />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorder(index, index + 1)}
                              disabled={index === participants.length - 1}
                              aria-label={`Move ${p.name} down`}
                              className="flex h-5 w-7 items-center justify-center rounded-md text-paper-dim transition hover:bg-smoke-light hover:text-paper active:scale-90 disabled:opacity-25 disabled:hover:bg-transparent"
                            >
                              <Chevron />
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {/* The reason picker opens inside the row being paused,
                        not below the whole list. */}
                    {isPausing && !isEditing && (
                      <div className="space-y-2 border-t border-smoke-light px-3 pb-3 pt-2.5">
                        <p className="text-xs text-paper-dim">Why is {p.name} stepping out?</p>
                        <div className="flex flex-wrap gap-1.5">
                          {PAUSE_REASONS.map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => {
                                onPause(p.id, reason)
                                setPausingId(null)
                              }}
                              className="rounded-full bg-smoke px-3 py-1.5 text-xs font-medium text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
                            >
                              {reason}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setPausingId(null)}
                            className="rounded-full px-3 py-1.5 text-xs text-paper-dim transition hover:text-paper active:scale-95"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <p className="px-1 text-[11px] text-paper-dim/80">
              Tap a name to rename. Paused people are skipped but stay in tonight's log.
            </p>
          </section>

          <form onSubmit={submitAdd} className="space-y-2">
            <p className="px-1 text-xs font-semibold uppercase tracking-wider text-paper-dim">Someone just joined?</p>
            <div className="flex items-center gap-2">
              <input
                value={newFirst}
                onChange={(e) => setNewFirst(e.target.value)}
                placeholder="First name"
                aria-label="First name"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-xl bg-ink px-3 py-2.5 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
              />
              <input
                value={newLast}
                onChange={(e) => setNewLast(e.target.value)}
                placeholder="Last name"
                aria-label="Last name"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-xl bg-ink px-3 py-2.5 text-sm text-paper placeholder:text-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-ember"
              />
              <button
                type="submit"
                disabled={!newFirst.trim()}
                className="shrink-0 rounded-xl bg-ember px-4 py-2.5 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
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
            <div className="-mt-2 flex items-center gap-3 rounded-2xl px-3 py-2.5 border border-dashed border-paper-dim/30 opacity-70">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-paper-dim">
                <GlassIcon />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-paper-dim">Hand them a welcome drink</span>
                <span className="block text-xs text-paper-dim/70">Add someone first</span>
              </span>
            </div>
          ) : (
            <div className="-mt-2 space-y-2 rounded-2xl bg-ember/10 p-3 ring-1 ring-ember/50">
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
                  <li key={a.id} className="flex items-center gap-2 rounded-xl bg-ink px-3 py-2 ring-1 ring-smoke-light">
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
        </div>
      </div>
    </div>
  )
}

function Chevron({ up = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-3.5 w-3.5 ${up ? 'rotate-180' : ''}`}
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}
