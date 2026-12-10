import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DeviceStatusPill } from '../ble/DeviceStatusPill'
import { PumpCleanBanner } from '../pour/PumpCleanBanner'
import { usePumpCleanReminder } from '../pour/pumpCleanReminder'
import { AppMenuSheet } from './AppMenuSheet'
import { AlarmSoundSheet } from './AlarmSoundSheet'
import { PourSoundSheet } from './PourSoundSheet'
import { GlassPickDialog } from '../pour/GlassPickDialog'
import { DrinkTimerChoices } from './DrinkTimerChoices'
import { getDrinkTimer, setDrinkTimer } from './drinkTimer'
import { getPeople } from '../storage/peopleQueries'
import { VolumeInput } from '../../shared/components/VolumeInput'
import { DrinkNameInput } from '../../shared/components/DrinkNameInput'
import { parseVolumeToMl, volumeMlToInput } from '../pour/volumeUnits'
import { usePourVolume } from '../pour/usePourVolume'

// app/smooth-drag-reorder: one easing for every row slide (drag gap,
// drop settle, arrow-button FLIP) so they all feel like the same motion.
const SHIFT_TRANSITION = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)'

function ParticipantRow({
  participant,
  index,
  total,
  onRemove,
  onMoveUp,
  onMoveDown,
  rowRef,
  onDragPointerDown,
  onDragPointerMove,
  onDragPointerUp,
  onDragPointerCancel,
  isDragging,
  isEditing,
  editFirst,
  editLast,
  onStartEdit,
  onChangeEditFirst,
  onChangeEditLast,
  onSaveEdit,
  onCancelEdit,
}) {
  return (
    // Drag position is written straight to this node's style by
    // ParticipantList (no `style` prop here, so React never fights it).
    <li
      ref={rowRef}
      className={`relative flex items-center gap-2 rounded-xl bg-smoke px-3 py-3 transition-[background-color,box-shadow] duration-150 ${
        isDragging
          ? 'z-20 shadow-xl shadow-ink/40 ring-2 ring-ember'
          : 'hover:bg-smoke-light'
      }`}
    >
      {/* Big touch target (44px tall) around a small grip glyph: the old
          single-character handle was hard to hit with a thumb. */}
      <button
        type="button"
        onPointerDown={(e) => onDragPointerDown(e, participant.id)}
        onPointerMove={onDragPointerMove}
        onPointerUp={onDragPointerUp}
        onPointerCancel={onDragPointerCancel}
        onLostPointerCapture={onDragPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={`Drag to reorder ${participant.name}`}
        className={`-my-2 -ml-1.5 flex h-11 w-9 shrink-0 touch-none select-none items-center justify-center rounded-lg transition-colors ${
          isDragging ? 'cursor-grabbing text-ember' : 'cursor-grab text-paper-dim/60 hover:text-paper'
        }`}
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
          <circle cx="9" cy="6" r="1.6" />
          <circle cx="15" cy="6" r="1.6" />
          <circle cx="9" cy="12" r="1.6" />
          <circle cx="15" cy="12" r="1.6" />
          <circle cx="9" cy="18" r="1.6" />
          <circle cx="15" cy="18" r="1.6" />
        </svg>
      </button>
      <span className="w-5 font-display text-sm text-paper-dim">{index + 1}</span>
      {/* app/edit-participant-pre-session: tapping a name here edits it
          right on "Who's joining" - the same name copy that goes into
          onAdd/onRename below, before Start session has even been
          clicked, so a typo doesn't have to wait until mid-session to
          fix (ParticipantManagerSheet's own edit only exists once a
          session's running). */}
      {isEditing ? (
        <div
          className="flex min-w-0 flex-1 gap-1.5"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) onSaveEdit()
          }}
        >
          <input
            autoFocus
            value={editFirst}
            onChange={(e) => onChangeEditFirst(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSaveEdit()
              if (e.key === 'Escape') onCancelEdit()
            }}
            placeholder="First name"
            aria-label="First name"
            className="min-w-0 flex-1 rounded-lg bg-ink px-2 py-1 text-sm text-paper outline-none ring-1 ring-ember"
          />
          <input
            value={editLast}
            onChange={(e) => onChangeEditLast(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSaveEdit()
              if (e.key === 'Escape') onCancelEdit()
            }}
            placeholder="Last name"
            aria-label="Last name"
            className="min-w-0 flex-1 rounded-lg bg-ink px-2 py-1 text-sm text-paper outline-none ring-1 ring-ember"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={onStartEdit}
          className="min-w-0 flex-1 truncate text-left text-paper transition hover:text-ember"
          title="Edit name"
        >
          {participant.name}
        </button>
      )}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={onMoveUp}
          disabled={index === 0}
          aria-label={`Move ${participant.name} up`}
          className="rounded-lg px-2.5 py-1.5 text-paper-dim transition hover:bg-smoke-light hover:text-paper active:scale-90 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          ↑
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={index === total - 1}
          aria-label={`Move ${participant.name} down`}
          className="rounded-lg px-2.5 py-1.5 text-paper-dim transition hover:bg-smoke-light hover:text-paper active:scale-90 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          ↓
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${participant.name}`}
          className="ml-1 rounded-lg px-2.5 py-1.5 text-maroon-dim transition hover:bg-maroon/20 active:scale-90"
        >
          ✕
        </button>
      </div>
    </li>
  )
}

/**
 * Presentational participant list screen. Participant state lives in `App`
 * (lifted up) so `onStartSession` can hand the finished list to the active
 * session screen.
 *
 * Night Market redesign (UX pass): grouped into labeled sections — "Who's
 * joining" and "Session settings" are visually distinct cards instead of one
 * flat stack of unlabeled, placeholder-only inputs — and "Start session" is
 * the only ember-filled button on the screen, so it reads as the one thing
 * this screen wants you to do. "Add" is a plain outlined button since it's
 * a repeatable, low-stakes action, not the destination.
 *
 * Reordering: the grip handle supports pointer-based drag-to-reorder (mouse,
 * touch and pen all fire the same Pointer Events, which matters since this
 * ships as a touch-first Android app). The ↑/↓ buttons stay as the
 * keyboard/screen-reader-reachable fallback — dragging alone isn't
 * accessible that way. Every reorder, whether from a drag or an arrow tap,
 * animates with a FLIP transition (rows that aren't being dragged slide
 * smoothly into their new slot instead of snapping), so "who's first" always
 * reads as a motion, not just a list that silently changed.
 */
export function ParticipantList({
  participants,
  onAdd,
  onRename,
  onRemove,
  onMoveUp,
  onMoveDown,
  onReorder,
  onStartSession,
  startingSession = false,
  onViewHistory,
  onViewPeople,
  onViewDrinks,
  onViewTheme,
  mode,
  onChangeMode,
  onReconnect,
  onDisconnect,
  onCleanPump,
  canClean = false,
  onResetData,
  dbReady = true,
}) {
  // app/app-menu: the grouped Menu sheet (History, People, Drinks, Clean
  // pump, Theme).
  const [menuOpen, setMenuOpen] = useState(false)
  const [alarmSheetOpen, setAlarmSheetOpen] = useState(false)
  const [pourSheetOpen, setPourSheetOpen] = useState(false)
  const [pickingGlass, setPickingGlass] = useState(false)
  const [drinkTimer, setDrinkTimerState] = useState(getDrinkTimer)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const pumpReminder = usePumpCleanReminder()
  // app/custom-portions: the group's glass + portion sizes, saved per phone
  // so the session screen opens with the same ones. app/glass-check: no
  // picker here any more; the Start session step (GlassPickDialog) sets
  // the glass and the starting portion (Standard unless changed there).
  const {
    setVolumeId: setPortionId,
    settings: portionSettings,
    updateSettings: setPortionSettings,
  } = usePourVolume('drink', { startAtStandard: true })
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [duplicateError, setDuplicateError] = useState(null)

  // app/edit-participant-pre-session: editing state for a row already on
  // "Who's joining" - separate from the add form's firstName/lastName
  // above, since both can't be mid-edit for the same reason at once.
  const [editingId, setEditingId] = useState(null)
  const [editFirst, setEditFirst] = useState('')
  const [editLast, setEditLast] = useState('')

  function startEditParticipant(participant) {
    setEditingId(participant.id)
    setEditFirst(participant.firstName || participant.name)
    setEditLast(participant.lastName || '')
  }

  function saveEditParticipant() {
    const id = editingId
    const trimmedFirst = editFirst.trim()
    setEditingId(null)
    if (!id || !trimmedFirst) return
    const trimmedLast = editLast.trim()
    const fullName = trimmedLast ? `${trimmedFirst} ${trimmedLast}` : trimmedFirst
    onRename?.(id, fullName, trimmedFirst, trimmedLast || null)
  }
  const [sessionName, setSessionName] = useState('')
  const [passLimitInput, setPassLimitInput] = useState('')
  // app/drink-tracking: optional, same as session name/pass limit above —
  // only turns into a logged drinks row (sessionQueries.createSession) if
  // a name was actually given.
  const [drinkName, setDrinkName] = useState('')
  const [drinkVolumeInput, setDrinkVolumeInput] = useState('')
  const [drinkVolumeUnit, setDrinkVolumeUnit] = useState('ml')

  // app/people-roster: the name field's autocomplete options, sourced from
  // the recurring "people" roster (most-recently-used first - see
  // peopleQueries.getPeople) rather than this session's own participant
  // list. Loaded on mount, and re-loaded whenever this screen re-mounts
  // (e.g. coming back from the roster screen), so a rename/delete made
  // there is reflected without needing a full page reload.
  const [peopleOptions, setPeopleOptions] = useState([])

  // Waits on `dbReady` (App.jsx's dbStatus === 'ready') rather than firing
  // unconditionally on mount: this screen renders immediately on page load,
  // before `initDatabase()` necessarily resolves, so querying right away
  // raced the DB connection and could silently leave the suggestion list
  // empty for the rest of the session (no retry) if it lost that race.
  useEffect(() => {
    if (!dbReady) return
    getPeople()
      // app/hide-person: hidden people aren't suggested (typing their full
      // name still finds them, and findOrCreatePerson unhides them).
      .then((people) => setPeopleOptions(people.filter((p) => !p.hidden_at)))
      .catch((err) => console.error('Failed to load people roster', err))
  }, [dbReady])

  // app/people-roster (design pass): custom-styled suggestion list replacing
  // the native <datalist>. The native one worked, but its dropdown arrow and
  // the browser-chrome suggestion popup it opens don't match this app's own
  // dark theme at all and can't be restyled — this gives the same
  // "suggest whoever I've tagayed with before" behavior with the app's own
  // colors/rounding, while keeping the full peopleOptions list (not just a
  // filtered one) for the aria-expanded check below.
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [highlightIndex, setHighlightIndex] = useState(-1)

  const filteredPeople = (() => {
    const query = firstName.trim().toLowerCase()
    const matches = query
      ? peopleOptions.filter((person) => person.name.toLowerCase().includes(query))
      : peopleOptions
    return matches.slice(0, 6)
  })()

  // app/participant-first-last-name: picking a suggestion fills both
  // fields from the roster's own split (falling back to the whole `name`
  // as first name for any roster entry that somehow still lacks
  // first_name, though the db.js migration backfills every existing row).
  function pickSuggestion(person) {
    setFirstName(person.first_name || person.name)
    setLastName(person.last_name || '')
    setShowSuggestions(false)
    setHighlightIndex(-1)
  }

  function handleNameKeyDown(e) {
    if (!showSuggestions || filteredPeople.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightIndex((i) => (i + 1) % filteredPeople.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightIndex((i) => (i <= 0 ? filteredPeople.length - 1 : i - 1))
    } else if (e.key === 'Enter' && highlightIndex >= 0) {
      e.preventDefault()
      pickSuggestion(filteredPeople[highlightIndex])
    } else if (e.key === 'Escape') {
      setShowSuggestions(false)
      setHighlightIndex(-1)
    }
  }

  // --- Drag-to-reorder + FLIP animation ---------------------------------
  //
  // app/smooth-drag-reorder: the list is NOT reordered while dragging. The
  // dragged row follows the finger via a transform written straight to the
  // DOM (no React render per pointer move), the other rows slide aside to
  // open a gap where it would land, and onReorder runs once, on drop, after
  // the row has settled into that gap. The old version reordered on every
  // midpoint crossing, which moved the row in the layout while its finger
  // offset still counted from the original spot, so it jumped a whole row
  // each time, and swap checks ran against rows that were mid-animation.
  const rowRefs = useRef(new Map())
  const prevTopsRef = useRef(new Map())
  const dragRef = useRef(null)
  const settlingRef = useRef(false)
  const committedDropRef = useRef(false)
  const [draggingId, setDraggingId] = useState(null)

  function setRowRef(id, node) {
    if (node) rowRefs.current.set(id, node)
    else rowRefs.current.delete(id)
  }

  // FLIP for arrow-button reorders: measure each row's new position,
  // snap it back to its old one, then let it glide to the new one. After a
  // drag drop the rows are already showing their new positions (via the
  // drag transforms), so those transforms are just cleared, before paint,
  // with no FLIP.
  useLayoutEffect(() => {
    const justDropped = committedDropRef.current
    committedDropRef.current = false
    if (justDropped) {
      rowRefs.current.forEach((node) => {
        node.style.transition = 'none'
        node.style.transform = ''
      })
      settlingRef.current = false
    }

    const newTops = new Map()
    rowRefs.current.forEach((node, id) => {
      newTops.set(id, node.getBoundingClientRect().top + window.scrollY)
    })

    if (!justDropped) {
      const prevTops = prevTopsRef.current
      const toRelease = []
      rowRefs.current.forEach((node, id) => {
        const prevTop = prevTops.get(id)
        const newTop = newTops.get(id)
        if (prevTop == null || newTop == null || prevTop === newTop) return
        node.style.transition = 'none'
        node.style.transform = `translateY(${prevTop - newTop}px)`
        toRelease.push(node)
      })
      if (toRelease.length > 0) {
        requestAnimationFrame(() => {
          toRelease.forEach((node) => {
            node.style.transition = SHIFT_TRANSITION
            node.style.transform = ''
          })
        })
      }
    }

    prevTopsRef.current = newTops
  }, [participants])

  useEffect(() => () => cancelAnimationFrame(dragRef.current?.raf ?? 0), [])

  function handleDragPointerDown(e, id) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (dragRef.current || settlingRef.current) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)

    // Measure every row once, at pickup, in page coordinates (so
    // auto-scroll mid-drag doesn't throw the math off).
    const slots = participants
      .map((p) => {
        const node = rowRefs.current.get(p.id)
        if (!node) return null
        const rect = node.getBoundingClientRect()
        return { id: p.id, node, top: rect.top + window.scrollY, height: rect.height }
      })
      .filter(Boolean)
    const from = slots.findIndex((sl) => sl.id === id)
    if (from === -1) return
    const gap = slots.length > 1 ? Math.max(0, slots[1].top - (slots[0].top + slots[0].height)) : 0

    slots.forEach((sl, i) => {
      sl.node.style.transition = i === from ? 'none' : SHIFT_TRANSITION
    })
    dragRef.current = {
      id,
      from,
      target: from,
      pointerId: e.pointerId,
      startY: e.clientY,
      startScroll: window.scrollY,
      lastY: e.clientY,
      slots,
      gap,
      raf: 0,
    }
    setDraggingId(id)
    dragRef.current.raf = requestAnimationFrame(autoScrollTick)
  }

  function handleDragPointerMove(e) {
    const d = dragRef.current
    if (!d || e.pointerId !== d.pointerId) return
    d.lastY = e.clientY
    updateDragPosition()
  }

  function updateDragPosition() {
    const d = dragRef.current
    if (!d) return
    const { slots, from } = d
    const me = slots[from]
    const first = slots[0]
    const last = slots[slots.length - 1]

    // Keep the row within the list (a little overshoot feels natural).
    const minDy = first.top - me.top - 12
    const maxDy = last.top + last.height - (me.top + me.height) + 12
    const rawDy = d.lastY - d.startY + (window.scrollY - d.startScroll)
    const dy = Math.max(minDy, Math.min(maxDy, rawDy))
    me.node.style.transform = `translateY(${dy}px) scale(1.03)`

    // Landing index = how many other rows have their middle above the
    // dragged row's middle. Uses the pickup measurements, never live
    // (animating) positions, so it can't flicker back and forth.
    const center = me.top + me.height / 2 + dy
    let target = 0
    slots.forEach((sl, i) => {
      if (i !== from && sl.top + sl.height / 2 < center) target++
    })
    if (target === d.target) return
    d.target = target

    const shift = me.height + d.gap
    slots.forEach((sl, i) => {
      if (i === from) return
      let offset = 0
      if (from < target && i > from && i <= target) offset = -shift
      else if (target < from && i >= target && i < from) offset = shift
      sl.node.style.transform = offset ? `translateY(${offset}px)` : ''
    })
  }

  // Scroll the page while the finger is held near the top/bottom edge, so
  // a row can be dragged past what's on screen in a long list.
  function autoScrollTick() {
    const d = dragRef.current
    if (!d) return
    const edge = 80
    const vh = window.innerHeight
    let speed = 0
    if (d.lastY < edge) speed = -Math.ceil((edge - d.lastY) / 5)
    else if (d.lastY > vh - edge) speed = Math.ceil((d.lastY - (vh - edge)) / 5)
    if (speed !== 0) {
      const before = window.scrollY
      window.scrollBy(0, speed)
      if (window.scrollY !== before) updateDragPosition()
    }
    d.raf = requestAnimationFrame(autoScrollTick)
  }

  function finishDrag(commit) {
    const d = dragRef.current
    if (!d) return
    dragRef.current = null
    cancelAnimationFrame(d.raf)
    settlingRef.current = true

    const { slots, from } = d
    const target = commit ? d.target : from
    const me = slots[from]
    if (!commit) {
      slots.forEach((sl, i) => {
        if (i !== from) sl.node.style.transform = ''
      })
    }

    // Glide the row into the gap it's dropping into.
    let offset = 0
    if (target > from) for (let i = from + 1; i <= target; i++) offset += slots[i].height + d.gap
    else for (let i = target; i < from; i++) offset -= slots[i].height + d.gap
    me.node.style.transition = SHIFT_TRANSITION
    me.node.style.transform = `translateY(${offset}px)`

    let done = false
    const settle = (ev) => {
      if (ev && (ev.target !== me.node || ev.propertyName !== 'transform')) return
      if (done) return
      done = true
      me.node.removeEventListener('transitionend', settle)
      clearTimeout(timer)
      setDraggingId(null)
      if (target !== from) {
        // The layout effect clears the transforms before the reordered
        // list paints, so there's no one-frame jump.
        committedDropRef.current = true
        onReorder(from, target)
      } else {
        slots.forEach((sl) => {
          sl.node.style.transition = 'none'
          sl.node.style.transform = ''
        })
        settlingRef.current = false
      }
    }
    me.node.addEventListener('transitionend', settle)
    const timer = setTimeout(settle, 280)
  }

  function handleDragPointerUp() {
    finishDrag(true)
  }

  function handleDragPointerCancel() {
    finishDrag(false)
  }
  // -----------------------------------------------------------------------

  // app/people-roster: deliberately does NOT touch the `people` roster here.
  // Adding someone to "Who's joining" is provisional — they can still be
  // removed before Start session, or the screen abandoned entirely — so
  // resolving/creating a roster entry at this point would write someone to
  // the roster who never actually joined a session. Roster resolution
  // happens once, for the whole list, at the moment Start session is
  // actually clicked (see App.jsx's `handleStartSession`).
  // app/no-duplicate-participants: onAdd (useParticipants.addParticipant)
  // returns null for a name already on this list, same signal it already
  // used for a blank submission - surfaced here as an inline message
  // instead of just silently doing nothing, and the typed name is left in
  // place (not cleared) so it's obvious what got rejected.
  function handleSubmit(e) {
    e.preventDefault()
    const trimmedFirst = firstName.trim()
    if (!trimmedFirst) return
    const trimmedLast = lastName.trim()
    const fullName = trimmedLast ? `${trimmedFirst} ${trimmedLast}` : trimmedFirst
    const id = onAdd(fullName, null, trimmedFirst, trimmedLast || null)
    if (id == null) {
      setDuplicateError(`${fullName} is already on the list`)
      return
    }
    setDuplicateError(null)
    setFirstName('')
    setLastName('')
  }

  // app/drink-volume-required: a drink name without a volume used to be
  // accepted silently — the session would start, but with nothing for the
  // depletion bar/remaining-mL readout to measure against, which read as
  // a bug rather than an intentionally-optional field. Volume is now
  // required the moment a name is typed (still fine to leave the whole
  // Drink section blank — it's only required once you've committed to a
  // name).
  const drinkNameGiven = drinkName.trim() !== ''
  const drinkVolumeMissing = drinkNameGiven && parseVolumeToMl(drinkVolumeInput, drinkVolumeUnit) == null

  function handleStart() {
    // app/pass-limit-house-rule: blank/invalid/non-positive stays disabled
    // (null), matching useTurnManager's `passLimit` contract.
    const parsedLimit = parseInt(passLimitInput, 10)
    const passLimit = Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : null
    // app/drink-tracking (volume unit follow-up): amount + unit ->
    // whole mL via parseVolumeToMl, same blank/invalid -> null contract
    // as pass limit above.
    const drinkVolumeMl = parseVolumeToMl(drinkVolumeInput, drinkVolumeUnit)
    onStartSession(sessionName, passLimit, drinkName, drinkVolumeMl)
  }

  return (
    <div className="min-h-screen bg-ink px-6 py-10 text-paper">
      <div className="mx-auto max-w-md space-y-8">
        {/* app/app-menu: compact top bar, one row whatever gets added.
            Session history, People, Drinks, Clean pump and Theme all live
            in the Menu sheet; the dot on Menu flags the pump reminder.
            The pill next to it is the device connection
            (app/ble-status-pill, see DeviceStatusPill). */}
        <header className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate font-display text-2xl font-semibold tracking-tight text-paper">Lasenggo</h1>
          <div className="flex shrink-0 items-center gap-2">
            {mode && onChangeMode && (
              <DeviceStatusPill mode={mode} onChangeMode={onChangeMode} onReconnect={onReconnect} />
            )}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={pumpReminder ? 'Menu (pump needs cleaning)' : 'Menu'}
              title="Menu"
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-smoke text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-5 w-5" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
              {pumpReminder && (
                <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-ember ring-2 ring-ink" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <AppMenuSheet
          open={menuOpen}
          onClose={closeMenu}
          onViewHistory={onViewHistory}
          onViewPeople={onViewPeople}
          onViewDrinks={onViewDrinks}
          onViewTheme={onViewTheme}
          onCleanPump={onCleanPump}
          canClean={canClean}
          pumpNeedsCleaning={pumpReminder != null}
          onResetData={onResetData}
          onDisconnect={mode === 'hardware' ? onDisconnect : null}
          onAlarmSound={() => setAlarmSheetOpen(true)}
          onPourSound={() => setPourSheetOpen(true)}
        />
        {alarmSheetOpen && <AlarmSoundSheet onClose={() => setAlarmSheetOpen(false)} />}
        {pourSheetOpen && <PourSoundSheet onClose={() => setPourSheetOpen(false)} />}

        {/* app/pump-clean-reminder: shown until a rinse finishes after a
            session that poured with the device and skipped cleaning. */}
        {onCleanPump && <PumpCleanBanner onCleanNow={onCleanPump} canClean={canClean} />}

        <section className="space-y-3 rounded-2xl bg-smoke/60 p-4 ring-1 ring-smoke-light">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-paper">Who's joining</h2>
            <span className="text-xs text-paper-dim">
              {participants.length} added
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2">
            {/* min-w-0 on both fields: text inputs have a built-in minimum
                width, so at phone width "Last name" refused to shrink,
                squeezed "First name" to a sliver and overflowed the card. */}
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value)
                    setShowSuggestions(true)
                    setHighlightIndex(-1)
                    setDuplicateError(null)
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 100)}
                  onKeyDown={handleNameKeyDown}
                  placeholder="First name"
                  aria-label="First name"
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={showSuggestions && filteredPeople.length > 0}
                  aria-controls="people-roster-options"
                  aria-autocomplete="list"
                  className="w-full rounded-xl bg-ink px-4 py-2 text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
                />
                {/* app/people-roster (design pass): custom suggestion list,
                    styled to this app's own dark theme, in place of the native
                    <datalist> popup (browser chrome, couldn't be restyled, and
                    its dropdown arrow read as dated against the rest of this
                    screen). Suggestions are whoever's been tagayed with
                    before, most-recently-used first, filtered as you type;
                    arrow keys + Enter pick one, same as the native version did. */}
                {showSuggestions && filteredPeople.length > 0 && (
                  <ul
                    id="people-roster-options"
                    role="listbox"
                    className="absolute inset-x-0 top-full z-10 mt-1.5 overflow-hidden rounded-xl bg-smoke-light shadow-lg shadow-ink/50 ring-1 ring-smoke-light"
                  >
                    {filteredPeople.map((person, i) => (
                      <li key={person.id} role="option" aria-selected={i === highlightIndex}>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => pickSuggestion(person)}
                          className={`block w-full px-4 py-2 text-left text-sm transition ${
                            i === highlightIndex
                              ? 'bg-ember/20 text-paper'
                              : 'text-paper-dim hover:bg-ink/40 hover:text-paper'
                          }`}
                        >
                          {person.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {/* app/participant-first-last-name: optional - someone can be
                  added with just a first name (matches the roster's own
                  optional last_name), filled in later if it matters. */}
              <input
                type="text"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value)
                  setDuplicateError(null)
                }}
                placeholder="Last name"
                aria-label="Last name"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-xl bg-ink px-4 py-2 text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
              />
            </div>
            <button
              type="submit"
              disabled={!firstName.trim()}
              className="w-full rounded-xl px-4 py-2 font-medium text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95 disabled:opacity-30"
            >
              Add
            </button>
            {duplicateError && (
              <p className="px-1 text-xs text-maroon-dim">{duplicateError}</p>
            )}
          </form>

          {participants.length === 0 ? (
            <p className="rounded-xl border border-dashed border-smoke-light px-4 py-8 text-center text-sm text-paper-dim">
              No one added yet. Add at least two people to start a session.
            </p>
          ) : (
            <>
              <p className="px-1 text-xs text-paper-dim/70">
                Hold the dotted handle and drag to reorder, or use the arrows.
              </p>
              <ul className="space-y-2">
                {participants.map((participant, index) => (
                  <ParticipantRow
                    key={participant.id}
                    participant={participant}
                    index={index}
                    total={participants.length}
                    onRemove={() => onRemove(participant.id)}
                    onMoveUp={() => onMoveUp(participant.id)}
                    onMoveDown={() => onMoveDown(participant.id)}
                    rowRef={(node) => setRowRef(participant.id, node)}
                    onDragPointerDown={handleDragPointerDown}
                    onDragPointerMove={handleDragPointerMove}
                    onDragPointerUp={handleDragPointerUp}
                    onDragPointerCancel={handleDragPointerCancel}
                    isDragging={draggingId === participant.id}
                    isEditing={editingId === participant.id}
                    editFirst={editFirst}
                    editLast={editLast}
                    onStartEdit={() => startEditParticipant(participant)}
                    onChangeEditFirst={setEditFirst}
                    onChangeEditLast={setEditLast}
                    onSaveEdit={saveEditParticipant}
                    onCancelEdit={() => setEditingId(null)}
                  />
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="space-y-3 rounded-2xl bg-smoke/60 p-4 ring-1 ring-smoke-light">
          <h2 className="font-display text-sm font-semibold text-paper">
            Session settings <span className="font-normal text-paper-dim">(optional)</span>
          </h2>

          <div className="space-y-1">
            <label htmlFor="session-name" className="text-xs text-paper-dim">
              Session name
            </label>
            {/* app/session-naming: optional — a blank name falls back to showing
                the date in history (see sessionQueries.js / HistoryList.jsx). */}
            <input
              id="session-name"
              type="text"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder="e.g. Jojo's Birthday"
              className="w-full rounded-xl bg-ink px-4 py-2 text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="pass-limit" className="text-xs text-paper-dim">
              Pass limit
            </label>
            {/* app/pass-limit-house-rule: optional — a blank/0 value disables it.
                Soft rule only for now (see useTurnManager) — shows a warning once
                someone's hit it, doesn't block Pass. */}
            <input
              id="pass-limit"
              type="number"
              min="1"
              inputMode="numeric"
              value={passLimitInput}
              onChange={(e) => setPassLimitInput(e.target.value)}
              placeholder="No limit"
              className="w-full rounded-xl bg-ink px-4 py-2 text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none focus:ring-2 focus:ring-ember"
            />
          </div>

          {/* app/drink-timer-default: how long each person gets to drink
              after a pour before the alarm. On by default (3 min); saved as
              the default for next time, same setting as the session
              screen's timer menu. */}
          <div className="space-y-1.5">
            <p className="text-xs text-paper-dim">Drink timer</p>
            <DrinkTimerChoices
              value={drinkTimer}
              onChange={(s) => {
                setDrinkTimerState(s)
                setDrinkTimer(s)
              }}
            />
          </div>

          {/* app/drink-tracking: what's being poured tonight — optional,
              manual log only (no depletion math from pours). Logged once
              here at Start Session, then the running session can log a
              change (same drink restocked, or a different one) from the
              "Now serving" row on ActiveSessionScreen. */}
          <div className="space-y-2">
            {/* app/volume-input-polish: the name gets the full row so a long
                drink name stays readable; Bottle size sits on its own row
                underneath, each with its own label. */}
            <div className="space-y-1">
              <label htmlFor="drink-name" className="text-xs text-paper-dim">
                Drink
              </label>
              {/* app/saved-drinks: tap a saved drink to fill name + size. */}
              <DrinkNameInput
                id="drink-name"
                value={drinkName}
                onChange={setDrinkName}
                onPick={(d) => {
                  setDrinkName(d.name)
                  const v = volumeMlToInput(d.volume_ml)
                  setDrinkVolumeInput(v.amount)
                  setDrinkVolumeUnit(v.unit)
                }}
                placeholder="e.g. Red Horse"
                className="rounded-xl bg-ink px-4 py-2 text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="drink-volume-amount" className="text-xs text-paper-dim">
                Bottle size
              </label>
              <VolumeInput
                idPrefix="drink-volume"
                label="Bottle size"
                amount={drinkVolumeInput}
                unit={drinkVolumeUnit}
                onAmountChange={setDrinkVolumeInput}
                onUnitChange={setDrinkVolumeUnit}
                widthClass="w-44"
              />
            </div>
            {drinkVolumeMissing && (
              <p className="px-1 text-xs text-maroon-dim">
                Add a volume for {drinkName.trim()}, or clear the name to skip drink tracking.
              </p>
            )}
          </div>

        </section>

        {/* app/glass-check: Start session asks which glass first (it sets
            how much each pour is); tapping a glass starts the session. */}
        <button
          type="button"
          onClick={() => setPickingGlass(true)}
          disabled={participants.length < 2 || startingSession || drinkVolumeMissing}
          className="w-full rounded-xl bg-ember px-4 py-3 font-display text-lg font-semibold text-on-ember transition active:scale-[0.98] disabled:opacity-30"
        >
          {startingSession ? 'Starting…' : 'Start session'}
        </button>
        {pickingGlass && (
          <GlassPickDialog
            settings={portionSettings}
            onCancel={() => setPickingGlass(false)}
            onPick={(cupMl, portionId) => {
              setPickingGlass(false)
              // Saved before starting, so the session screen opens with them.
              if (cupMl !== portionSettings.cupMl) setPortionSettings({ ...portionSettings, cupMl })
              setPortionId(portionId)
              handleStart()
            }}
          />
        )}
      </div>
    </div>
  )
}
