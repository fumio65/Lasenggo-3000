import { useEffect, useRef, useState } from 'react'
import { useTurnManager } from './useTurnManager'
import { useTurnTimer } from './useTurnTimer'
import { TurnRing } from './TurnRing'
import { SessionLog } from './SessionLog'
import { ParticipantManagerSheet } from './ParticipantManagerSheet'
import { StandInPicker } from './StandInPicker'
import { sayTurn, setTurnVoice, stopSpeaking, useTurnVoice } from './turnVoice'
import { SpeakerIcon } from '../../shared/components/SpeakerIcon'
import { SpeakerOffIcon } from '../../shared/components/SpeakerOffIcon'
import { usePourVolume } from '../pour/usePourVolume'
import { eventMl, resetDrinkGlass, saveSelectedPortion } from '../pour/portions'
import { BackIcon } from '../../shared/components/BackIcon'
import { HistoryIcon } from '../../shared/components/HistoryIcon'
import { PeopleIcon } from '../../shared/components/PeopleIcon'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { EditIcon } from '../../shared/components/EditIcon'
import { TrashIcon } from '../../shared/components/TrashIcon'
import { SwitchIcon } from '../../shared/components/SwitchIcon'
import { TimerIcon } from '../../shared/components/TimerIcon'
import { PourVolumeSelector } from '../pour/PourVolumeSelector'
import { markPumpUsed } from '../pour/pumpCleanReminder'
import { playHeadsUp, playTick, primeAudio, startAlarm } from '../../shared/playBuzzer'
import { formatClock, formatDuration, getDrinkTimer, setDrinkTimer } from './drinkTimer'
import { DrinkTimerChoices } from './DrinkTimerChoices'
import {
  logEvent,
  deleteEvent,
  setPourOutcome,
  getSessionEvents,
  renameParticipant,
  addSessionParticipant,
  getCurrentDrink,
  addDrink,
  updateDrink,
  backfillUntaggedPours,
  getQueuedDrinks,
  switchToDrink,
  cancelQueuedDrink,
  getSessionDrinkHistory,
  setParticipantSeats,
} from '../storage/sessionQueries'
import { findOrCreatePerson } from '../storage/peopleQueries'
import { VolumeInput } from '../../shared/components/VolumeInput'
import { parseVolumeToMl, volumeMlToInput } from '../pour/volumeUnits'
import { DrinkNameInput } from '../../shared/components/DrinkNameInput'
import { leftMlFor } from '../pour/drinkOutcome'
import { onDeviceStatus, pourOnDevice, stopDevice, useDeviceLink } from '../ble/deviceLink'
import { preparePourFeedback, startPourFeedback } from '../pour/pourFeedback'
import { NoCupDialog } from '../pour/NoCupDialog'
import { SessionDeviceStatus } from '../ble/SessionDeviceStatus'
import { AlarmSoundSheet } from './AlarmSoundSheet'
import { BellIcon } from '../../shared/components/BellIcon'
import { LogIcon } from '../../shared/components/LogIcon'
import { compactVolumeText } from '../../shared/formatNumber'
import { LAST_DRINK_STATUS_LABEL, summarizeLastDrink } from './lastDrink'
import { LastDrinkMark } from './LastDrinkMark'

/**
 * Active session screen.
 *
 * Pass advances turn order for real (`app/turn-manager`) and logs a PASS
 * event row to local SQLite (`app/local-event-logging`).
 *
 * Pour (ble/esp32-link): in device mode it sends `POUR:<ml>` to the
 * Lasenggo 3000 and only calls `onPourConfirmed` once the device answers
 * `POURED`; `NO_CUP` / `STOPPED` / a dropped connection show a notice and
 * log nothing. In manual mode the pour was done by hand, so it's logged
 * right away. Everything downstream (turn advance, event logging, undo,
 * session log, history) is the same either way. The status pill shows the
 * device's live STATUS.
 */
export function ActiveSessionScreen({
  participants,
  sessionId,
  sessionName,
  passLimit,
  mode = 'manual',
  onExit,
  onViewHistory,
  onRenameParticipant,
  onAddParticipant,
  onReorderParticipants,
  onReconnect,
}) {
  // UX pass: live session log, shown in the SessionLog side panel — replaces
  // the old plain debug "events logged this session: N" readout with
  // something people actually asked for (who poured/passed, and when),
  // rather than a number only useful for eyeballing persistence during dev.
  const [events, setEvents] = useState([])

  function refreshEvents() {
    if (sessionId) getSessionEvents(sessionId).then(setEvents)
  }

  useEffect(refreshEvents, [sessionId])

  // app/drink-tracking: manual log only — no depletion math from pours.
  // `currentDrink` is just "the most recently started row" (see
  // getCurrentDrink); null if the session was started without one (the
  // feature is optional). `switching` toggles the inline "same / different
  // drink" panel below the "Now serving" row.
  const [currentDrink, setCurrentDrink] = useState(null)
  const [switching, setSwitching] = useState(false)
  // app/session-screen-layout: the "Track a drink" sheet, opened from the
  // slim "No drink tracked" row (the form used to sit inline, ~200px tall,
  // and pushed Pass/Pour below the fold).
  const [addingDrink, setAddingDrink] = useState(false)
  const [switchName, setSwitchName] = useState('')
  const [switchVolumeInput, setSwitchVolumeInput] = useState('')
  const [switchVolumeUnit, setSwitchVolumeUnit] = useState('ml')
  // app/drink-tracking (mid-session follow-up): "Start tracking a drink"
  // - covers the gap where drink tracking was skipped entirely at Start
  // Session (currentDrink stays null, so the "Now serving" panel never
  // renders, and with it there was previously no way back in). Own
  // small state/handler rather than reusing switchName/etc., since this
  // form is shown in place of the "Now serving" panel (not inside the
  // switch/queue dialog) and has no "same drink" shortcut to worry
  // about - there's no current drink yet to repeat.
  const [startDrinkName, setStartDrinkName] = useState('')
  const [startDrinkVolumeInput, setStartDrinkVolumeInput] = useState('')
  const [startDrinkVolumeUnit, setStartDrinkVolumeUnit] = useState('ml')

  // app/drink-queue (+ app/drink-queue-list): drinks staged ahead of time
  // ("set this up now, switch to it once the current one's empty") —
  // separate from currentDrink/switching above, which is the immediate
  // "switch right now" path. A real multi-item queue now, not a single
  // slot — queuing a new drink, or demoting the current one while it
  // still has volume, both just add another row rather than replacing
  // whatever's already staged.
  const [queuedDrinks, setQueuedDrinks] = useState([])
  const [queueName, setQueueName] = useState('')
  const [queueVolumeInput, setQueueVolumeInput] = useState('')
  const [queueVolumeUnit, setQueueVolumeUnit] = useState('ml')

  // app/drink-queue-list: which "Up next" row (by id) is currently showing
  // its inline edit form instead of its normal display, if any — at most
  // one at a time, same single-editor-open convention the roster/People
  // screens already use elsewhere in this app.
  const [editingQueuedId, setEditingQueuedId] = useState(null)
  const [editName, setEditName] = useState('')
  const [editVolumeInput, setEditVolumeInput] = useState('')
  const [editVolumeUnit, setEditVolumeUnit] = useState('ml')

  // app/drink-queue-list (UX pass): deleting a queued drink is permanent
  // and there's no undo for it (unlike logged Pour/Pass events), so a tap
  // on the trash icon arms a same-row "Delete this?" confirm instead of
  // deleting immediately — a second explicit tap is required. Keeping it
  // inline rather than a popup/dialog, same convention as the rest of this
  // list (see DECISIONS.md).
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  // app/drink-queue-list (UX pass: long queues): with the queue capable
  // of holding any number of drinks, showing every row inline doesn't
  // scale — the card would grow without bound and push the rest of the
  // screen down. Only the single most-urgent row (the oldest-staged one)
  // shows by default; the rest collapse behind a "+N more queued" toggle
  // and only render once the person actually asks to see them.
  const [queueExpanded, setQueueExpanded] = useState(false)

  // app/drink-switchback: every drink actually served this session
  // (current + history), used to list "past drinks" you can switch back
  // to from the Switch dialog — see getSessionDrinkHistory. Each one's
  // remaining volume is computed below from `events` (now that pours are
  // tagged with the drink they were poured against, drink_id), not
  // re-fetched per row.
  const [drinkHistory, setDrinkHistory] = useState([])

  function refreshCurrentDrink() {
    if (sessionId) getCurrentDrink(sessionId).then(setCurrentDrink)
  }

  function refreshQueuedDrinks() {
    if (sessionId) getQueuedDrinks(sessionId).then(setQueuedDrinks)
  }

  function refreshDrinkHistory() {
    if (sessionId) getSessionDrinkHistory(sessionId).then(setDrinkHistory)
  }

  useEffect(refreshCurrentDrink, [sessionId])
  useEffect(refreshQueuedDrinks, [sessionId])
  useEffect(refreshDrinkHistory, [sessionId])

  // app/drink-tracking (depletion follow-up): remaining volume is derived,
  // never stored — it's the declared volume_ml for the current "serving
  // period" (see getCurrentDrink) minus every POUR event logged since that
  // drink's started_at, mapped through POUR_VOLUMES the same way the
  // session log's own mL totals already are. Deliberately allowed to go
  // negative (Light/Standard/Heavy are approximations, so the last pour
  // can overshoot what's left) rather than clamped at 0 — see DECISIONS.md.
  // null (not 0) when the drink was logged without a volume, so the "Now
  // serving" row can tell "no volume given" apart from "exactly empty".
  // app/drink-switchback: remaining volume for ANY drink (not just the
  // current one) is its declared volume_ml minus every POUR event tagged
  // with its id — drink_id, stamped at log time (see onEvent below) —
  // rather than "every pour since this row's started_at", which is what
  // this used to be. That timestamp-based version broke the moment a
  // session could switch back to an earlier drink: pours made against a
  // *different* drink in between would still fall after the old row's
  // started_at and get wrongly counted against it. Tagging each pour with
  // the exact drink it was poured against sidesteps that entirely, no
  // matter how many times a session switches back and forth.
  function remainingForDrink(drink) {
    if (!drink || drink.volume_ml == null) return null
    const pouredMl = events
      .filter((e) => e.type === 'POUR' && e.drink_id === drink.id)
      .reduce((sum, e) => sum + eventMl(e), 0)
    return drink.volume_ml - pouredMl
  }

  const remainingMl = remainingForDrink(currentDrink)

  // app/drink-switchback: the "switch back to a past drink" picker list —
  // every drink this session has ever been "Now serving", except whichever
  // one that is *right now* — newest-started first so the most recently
  // left-behind drink is the easiest one to find. A 'queued' row never
  // shows up here (getSessionDrinkHistory only selects 'serving'/
  // 'served') — app/drink-queue-list gave "Up next" its own dedicated
  // list with its own Switch now/edit/delete, so a staged drink has a
  // single home instead of appearing in two different lists at once.
  const pastDrinks = drinkHistory
    .filter((d) => d.id !== currentDrink?.id)
    .slice()
    .reverse()
  // isEmpty gates both the "X mL left" deficit styling and the "Up next"
  // list's quiet-vs-urgent state; barWidthPct is the same fraction
  // clamped into a drawable [0, 100] range (the deficit itself is still
  // shown as a negative number in the text, just not as a negative bar).
  const isEmpty = remainingMl != null && remainingMl <= 0
  // app/drink-queue-list: the oldest-queued ("first in line") drink is the
  // one spotlighted with the urgent "switch to?" prompt once isEmpty —
  // the rest of the queue still shows normally below it.
  const nextQueuedDrink = queuedDrinks[0] ?? null

  // app/drink-session-log: every drink this session has touched, for the
  // SessionLog panel's "Drinks" section — drinkHistory already covers
  // 'serving' + 'served' (getSessionDrinkHistory), queuedDrinks covers
  // 'queued' but doesn't select a `status` column at all (every row from
  // it is queued by definition), so it's stamped on here rather than in
  // SQL. Merged and ordered oldest-first by started_at so the list reads
  // as "what happened, in order" instead of two disjoint lists glued
  // together.
  const allDrinksForLog = [
    ...drinkHistory,
    ...queuedDrinks.map((d) => ({ ...d, status: 'queued' })),
  ].sort((a, b) => new Date(a.started_at) - new Date(b.started_at))
  const barWidthPct =
    currentDrink?.volume_ml != null
      ? Math.max(0, Math.min(100, (remainingMl / currentDrink.volume_ml) * 100))
      : 0

  function handleSwitchSameDrink() {
    if (!sessionId || !currentDrink) return
    addDrink(sessionId, currentDrink.name, currentDrink.volume_ml)
      .then(() => {
        refreshCurrentDrink()
        refreshQueuedDrinks()
        refreshDrinkHistory()
      })
      .catch((err) => console.error('Failed to log drink', err))
    setSwitching(false)
  }

  function openSwitchDifferentDrink() {
    setSwitchName('')
    setSwitchVolumeInput('')
    setSwitchVolumeUnit('ml')
    setSwitching(true)
  }

  // app/drink-volume-required: same rule as "Who's joining" — a drink
  // name without a volume used to switch silently, leaving the depletion
  // bar/remaining-mL readout with nothing to measure against. Required
  // the moment a name is typed; still fine to leave the whole field blank.
  const switchVolumeMissing =
    switchName.trim() !== '' && parseVolumeToMl(switchVolumeInput, switchVolumeUnit) == null

  function handleSwitchSubmit(e) {
    e.preventDefault()
    const trimmed = switchName.trim()
    const volumeMl = parseVolumeToMl(switchVolumeInput, switchVolumeUnit)
    if (!sessionId || !trimmed || volumeMl == null) return
    addDrink(sessionId, trimmed, volumeMl)
      .then(() => {
        refreshCurrentDrink()
        refreshQueuedDrinks()
        refreshDrinkHistory()
      })
      .catch((err) => console.error('Failed to log drink', err))
    // Pre-existing gap fixed alongside app/drink-switchback: this form
    // never cleared itself on submit (unlike the queue form below, which
    // always has), so the next time the dialog opened, typing a new name
    // appended onto whatever was left over instead of starting fresh.
    setSwitchName('')
    setSwitchVolumeInput('')
    setSwitchVolumeUnit('ml')
    setSwitching(false)
  }

  // app/drink-tracking (mid-session follow-up): same "blank name is fine,
  // a named drink needs a volume" rule as every other optional drink
  // field in this app.
  const startDrinkVolumeMissing =
    startDrinkName.trim() !== '' &&
    parseVolumeToMl(startDrinkVolumeInput, startDrinkVolumeUnit) == null

  function handleStartDrinkSubmit(e) {
    e.preventDefault()
    const trimmed = startDrinkName.trim()
    const volumeMl = parseVolumeToMl(startDrinkVolumeInput, startDrinkVolumeUnit)
    if (!sessionId || !trimmed || volumeMl == null) return
    setAddingDrink(false)
    // addDrink defaults to status 'serving' and demotes whatever was
    // current first - a no-op demote here since currentDrink is null,
    // the same function the "switch to a different drink" path already
    // uses under the hood.
    addDrink(sessionId, trimmed, volumeMl)
      .then((newDrinkId) => backfillUntaggedPours(sessionId, newDrinkId))
      .then(() => {
        refreshCurrentDrink()
        refreshDrinkHistory()
        refreshEvents()
      })
      .catch((err) => console.error('Failed to start tracking drink', err))
    setStartDrinkName('')
    setStartDrinkVolumeInput('')
    setStartDrinkVolumeUnit('ml')
  }

  // app/drink-queue (+ app/drink-queue-list): "Queue next drink" — stages
  // a drink without touching what's currently being served, adding
  // another row to the queue rather than replacing whatever's already
  // there. Separate submit handler from the "switch now" form above since
  // this one passes status 'queued' and refreshes queuedDrinks, not
  // currentDrink.
  const queueVolumeMissing =
    queueName.trim() !== '' && parseVolumeToMl(queueVolumeInput, queueVolumeUnit) == null

  function handleQueueSubmit(e) {
    e.preventDefault()
    const trimmed = queueName.trim()
    const volumeMl = parseVolumeToMl(queueVolumeInput, queueVolumeUnit)
    if (!sessionId || !trimmed || volumeMl == null) return
    addDrink(sessionId, trimmed, volumeMl, 'queued')
      .then(refreshQueuedDrinks)
      .catch((err) => console.error('Failed to queue drink', err))
    // app/drink-switchback: queuing never demotes the current drink, so
    // drinkHistory doesn't need refreshing here — unlike the "serving"
    // paths above, which can quietly turn the old current drink into a
    // history/requeued row.
    setQueueName('')
    setQueueVolumeInput('')
    setQueueVolumeUnit('ml')
    setSwitching(false)
  }

  // app/drink-queue: the one-tap confirm that actually switches to a
  // queued drink — never automatic (see DECISIONS.md). `drinkId` is now
  // required (app/drink-queue-list: more than one row can be queued at
  // once, so "the" queued drink is no longer a single implicit target).
  function handlePromoteQueuedDrink(drinkId) {
    if (!sessionId || !drinkId) return
    switchToDrink(sessionId, drinkId)
      .then(() => {
        refreshCurrentDrink()
        refreshQueuedDrinks()
        refreshDrinkHistory()
      })
      .catch((err) => console.error('Failed to switch to queued drink', err))
    setConfirmDeleteId(null)
  }

  // app/drink-queue-list: opens the inline edit form for one "Up next"
  // row, prefilled from its current name/volume. `volume_ml` is stored as
  // a plain mL integer, so the edit form always reopens in mL regardless
  // of which unit it was originally entered in — same tradeoff the rest
  // of this app already accepts (VolumeInput is an input-time convenience
  // only; nothing downstream remembers the original unit).
  function openEditQueuedDrink(drink) {
    setConfirmDeleteId(null)
    setEditingQueuedId(drink.id)
    setEditName(drink.name)
    setEditVolumeInput(drink.volume_ml != null ? String(drink.volume_ml) : '')
    setEditVolumeUnit('ml')
  }

  function closeEditQueuedDrink() {
    setEditingQueuedId(null)
    setEditName('')
    setEditVolumeInput('')
    setEditVolumeUnit('ml')
  }

  // app/drink-queue-list (UX pass): first tap arms the row's delete
  // confirm, a second tap (on the confirm button, below) actually deletes.
  // Tapping anything else on the row — Edit, Switch now, or arming a
  // different row's confirm — disarms it, so at most one row is ever
  // armed at a time and nothing stays armed longer than the user's
  // attention is actually on it.
  function armDeleteQueuedDrink(drinkId) {
    setEditingQueuedId(null)
    setConfirmDeleteId(drinkId)
  }

  function disarmDeleteQueuedDrink() {
    setConfirmDeleteId(null)
  }

  // app/drink-volume-required: same rule as every other drink form in
  // this app — a name without a volume doesn't save.
  const editVolumeMissing =
    editName.trim() !== '' && parseVolumeToMl(editVolumeInput, editVolumeUnit) == null

  function handleEditQueuedSubmit(e) {
    e.preventDefault()
    const trimmed = editName.trim()
    const volumeMl = parseVolumeToMl(editVolumeInput, editVolumeUnit)
    if (!editingQueuedId || !trimmed || volumeMl == null) return
    // app/drink-edit-current: this form now edits either a queued row or
    // "Now serving" (same drinks-table row, same validation) — refresh
    // both lists rather than branching on which one it was, since only
    // one of the two will actually contain a row with this id.
    updateDrink(editingQueuedId, trimmed, volumeMl)
      .then(() => {
        refreshQueuedDrinks()
        refreshCurrentDrink()
      })
      .catch((err) => console.error('Failed to edit drink', err))
    closeEditQueuedDrink()
  }

  // app/drink-switchback: switching back to any past drink from the
  // picker list — same underlying operation as promoting the queue
  // (switchToDrink demotes whatever's currently serving, re-queuing it
  // as "Up next" if it still has alcohol in it, per DECISIONS.md), just
  // aimed at a drink the user picked rather than the staged queue slot.
  function handleSwitchToPastDrink(drinkId) {
    if (!sessionId) return
    switchToDrink(sessionId, drinkId)
      .then(() => {
        refreshCurrentDrink()
        refreshQueuedDrinks()
        refreshDrinkHistory()
      })
      .catch((err) => console.error('Failed to switch back to drink', err))
    setSwitching(false)
  }

  // app/drink-queue-list: cancelling one queued row no longer touches the
  // others — `drinkId` is required since more than one row can be queued.
  function handleCancelQueuedDrink(drinkId) {
    if (!drinkId) return
    cancelQueuedDrink(drinkId)
      .then(refreshQueuedDrinks)
      .catch((err) => console.error('Failed to cancel queued drink', err))
    setConfirmDeleteId(null)
  }

  // app/undo-last-action: the event this device most recently logged, kept
  // just long enough to undo it (one level only — cleared once undone or
  // once the next action happens, since the snapshot below is one-level too).
  const [lastEvent, setLastEvent] = useState(null)

  // True while the device is pouring (device mode), from POUR sent until
  // the device answers. Pass and the stand-in pills wait; Pour turns into
  // Stop.
  const [isPouring, setIsPouring] = useState(false)
  // ble/esp32-link: the live device connection ({ deviceId, status }), and
  // a one-line notice when a pour didn't happen (no cup, stopped, lost
  // connection). Cleared by the next Pour/Pass or a tap on it.
  const deviceLink = useDeviceLink()
  const [pourNotice, setPourNotice] = useState(null)
  // app/no-cup-dialog: { drinker, kind } of a pour the device refused for
  // no cup, so Pour now in the dialog can retry the same one.
  const [noCup, setNoCup] = useState(null)
  // app/ble-reconnect-handling: while the device is away (App shows the
  // reconnect dialog) Pour waits; "Continue by hand" switches App to
  // manual, and this says so once, since Pour changes meaning.
  const deviceAway = mode === 'hardware' && deviceLink.connection !== 'connected'
  // After "Continue by hand": the device is still known, so the status pill
  // offers a one-tap Reconnect without leaving the round (App switches back
  // to device mode once it's back).
  const canQuickReconnect = mode === 'manual' && Boolean(deviceLink.lastDeviceId) && Boolean(onReconnect)
  const prevModeRef = useRef(mode)
  useEffect(() => {
    if (prevModeRef.current === 'hardware' && mode === 'manual') {
      setPourNotice({
        tone: 'warn',
        text: 'Continuing by hand: Pour now logs drinks poured by hand. Tap Reconnect above when the device is back.',
      })
    }
    prevModeRef.current = mode
  }, [mode])

  // app/drink-outcome: a pour only proves the drink went into the cup. After
  // each pour the turn stays on that person until someone records what
  // happened to it — Finished or Tapon — and only then moves on. `pendingPour` is that waiting state:
  // { participant, eventId, volumeId, drinkName }. eventId starts null and
  // is filled in once the POUR row's insert resolves (onEvent below); the
  // outcome buttons wait for it. In-memory only: if the session ends or the
  // app closes first, the pour simply keeps no outcome (shown as "not
  // confirmed"). When the load cell exists, the cup returning at its
  // pre-pour weight can resolve this automatically instead of a tap.
  const [pendingPour, setPendingPour] = useState(null)
  // Gives every pour its own drink-timer countdown (see timerKey below).
  const pourSeqRef = useRef(0)
  // Tapon asks first (a confirm dialog), since it marks the drink as thrown
  // out rather than drunk and is easy to hit by mistake next to Finished.
  // Finished stays one tap: it's the common case.
  const [confirmingTapon, setConfirmingTapon] = useState(false)
  // app/pass-confirm: Pass asks first, so a stray tap doesn't skip someone's
  // turn (Undo exists, but sits further down the page).
  const [confirmingPass, setConfirmingPass] = useState(false)
  // app/stand-in-drink: which "someone else drinks" picker is open —
  // 'salo' (Drink for them) or 'extra' (Extra shot) — or null.
  const [standInPicker, setStandInPicker] = useState(null)

  // app/confirm-exit-session: "Back" never ends the session on its own.
  // app/end-session-sheet: it opens an "End this session?" bottom sheet
  // (was a cramped three-stage bar unfolding inside the header). One
  // confirm is enough: the red End session button sits at the bottom of
  // the screen, nowhere near where Back was tapped, so a double tap can't
  // land on it; Keep going is focused, and backdrop / Escape keep going.
  const [confirmingExit, setConfirmingExit] = useState(false)
  const sessionPourCount = events.filter((e) => e.type === 'POUR').length
  const sessionPassCount = events.filter((e) => e.type === 'PASS').length
  useEffect(() => {
    if (!confirmingExit) return
    const onKey = (e) => e.key === 'Escape' && setConfirmingExit(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirmingExit])

  // app/pause-participant: the *rotation-skipping* state is session-scoped
  // only (never persisted, never affects the shared roster) — a plain Set
  // is all useTurnManager needs. The *reason* a pause happened, though, is
  // worth keeping even after the pause ends — someone who went home or
  // snuck off (takas) mid-tagay isn't coming back to Resume, so if that
  // reason only lived in memory it'd vanish the moment the session ends.
  // It's logged as a real PAUSE event (app/pause-reason-tag) alongside
  // POUR/PASS, so it survives in this session's Activity log/History same
  // as everything else that happened tonight.
  const [pausedIds, setPausedIds] = useState(() => new Set())
  const [pauseReasons, setPauseReasons] = useState({})
  const [managingParticipants, setManagingParticipants] = useState(false)

  // Pausing requires a reason (the whole point — tag it right away, in
  // case this is the last anyone hears from them tonight); resuming
  // doesn't need one, it's just "they're back".
  function pauseParticipant(id, reason) {
    setPausedIds((prev) => new Set(prev).add(id))
    setPauseReasons((prev) => ({ ...prev, [id]: reason }))
    if (sessionId) {
      logEvent(sessionId, id, 'PAUSE', null, reason)
        .then(refreshEvents)
        .catch((err) => console.error('Failed to log pause event', err))
    }
  }

  function resumeParticipant(id) {
    setPausedIds((prev) => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
    setPauseReasons((prev) => {
      const { [id]: _removed, ...rest } = prev
      return rest
    })
    if (sessionId) {
      logEvent(sessionId, id, 'RESUME')
        .then(refreshEvents)
        .catch((err) => console.error('Failed to log resume event', err))
    }
  }

  // app/edit-participant-name: updates both halves of the one id — the
  // in-memory roster (so the ring/log reflect it immediately) and the DB
  // row for this session (so History picks it up too).
  // First/last kept separate (app/participant-first-last-name) so the
  // person still splits correctly in Who's joining's First/Last fields
  // after the session; a single "name" here used to wipe that split.
  function handleRename(id, firstName, lastName = '') {
    const first = firstName.trim()
    if (!first) return
    const last = lastName.trim()
    const fullName = last ? `${first} ${last}` : first
    onRenameParticipant?.(id, fullName, first, last || null)
    if (sessionId) renameParticipant(id, fullName).catch((err) => console.error('Failed to rename participant', err))
  }

  // app/add-participant-mid-session: someone joins the table after the
  // round's already started — adds them to the live participant list (so
  // the ring/log pick them up right away, same as if they'd been in the
  // original list) and inserts their DB row for *this* session, same shape
  // createSession would have inserted had they been there from the start.
  // app/people-roster: also resolves/creates their roster entry first
  // (same as ParticipantList's own add), so someone added mid-session
  // shows up in autocomplete next time too, not just people added at
  // Start Session.
  // app/welcome-drink: returns the new participant's id once their row is
  // saved, so the sheet can offer them a welcome drink (handleWelcome) —
  // never before the person the POUR belongs to exists.
  // Takes first and last name separately, same as Who's joining: the
  // sheet used to have one box, so "Juan Delacruz" was saved as a first
  // name with no last name and came back that way in Who's joining.
  async function handleAddParticipant(firstName, lastName = '') {
    const first = firstName.trim()
    if (!first) return
    const last = lastName.trim()
    const trimmed = last ? `${first} ${last}` : first
    let personId = null
    try {
      personId = await findOrCreatePerson(first, last)
    } catch (err) {
      console.error('Failed to resolve roster person, adding without one', err)
    }
    const id = onAddParticipant?.(trimmed, personId, first, last || null)
    if (id && sessionId) {
      try {
        await addSessionParticipant(sessionId, id, trimmed, personId)
      } catch (err) {
        console.error('Failed to add participant to session', err)
        return
      }
      // Only offered once their row exists, so a welcome POUR/PASS never
      // lands before the person it belongs to.
      setArrivals((prev) => [...prev, { id, name: trimmed }])
    }
  }

  // app/welcome-drink: people added in this sheet visit who haven't been
  // offered their welcome drink yet. Pour closes the sheet so the
  // Finished/Tapon prompt is right there; once answered, the sheet comes
  // back by itself if anyone's still waiting (see handleOutcome), so three
  // arrivals don't mean reopening it three times. Done (closing the sheet
  // yourself) drops whoever's left with nothing logged — the path for
  // groups that don't do welcome drinks.
  const [arrivals, setArrivals] = useState([])

  function handleWelcome(participant) {
    setArrivals((prev) => prev.filter((a) => a.id !== participant.id))
    setManagingParticipants(false)
    startPour(participant, 'welcome')
  }

  // Not wanting a welcome drink yet counts as a pass in their stats and the
  // log, but not toward the pass limit — it wasn't their turn in the circle.
  function handleWelcomePass(participant) {
    setArrivals((prev) => prev.filter((a) => a.id !== participant.id))
    logEvent(sessionId, participant.id, 'PASS', null, null, null, { kind: 'welcome', forParticipantId: null })
      .then(refreshEvents)
      .catch((err) => console.error('Failed to log welcome pass', err))
  }

  function closeParticipantManager() {
    setArrivals([])
    setManagingParticipants(false)
  }

  // app/reorder-mid-session: drag in Manage participants. Reorders the live
  // list (useTurnManager keeps the turn on the same person) and saves each
  // person's seat so Resume and History keep this order.
  function handleReorderParticipants(from, to) {
    if (from === to) return
    const next = [...participants]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onReorderParticipants?.(from, to)
    if (sessionId) {
      setParticipantSeats(next.map((p) => p.id)).catch((err) =>
        console.error('Failed to save the new turn order', err),
      )
    }
  }

  const activeCount = participants.length - pausedIds.size

  // Session log breakdown (Light/Standard/Heavy, mL) needs to know which
  // volume was selected *at the moment of a pour* — read via a ref inside
  // onEvent below rather than a dependency, so this callback doesn't need
  // to be recreated (and passed back into useTurnManager) every time the
  // selector changes.
  const { volumeId, setVolumeId, ml: pourMl, settings: portionSettings, updateSettings: setPortionSettings } =
    usePourVolume('drink')
  // app/portion-default + app/glass-default: the next session starts on
  // Standard in the Shot glass again, even one resumed from History (which
  // skips Who's joining).
  useEffect(
    () => () => {
      saveSelectedPortion('drink', 'standard')
      resetDrinkGlass()
    },
    [],
  )
  const volumeIdRef = useRef(volumeId)
  volumeIdRef.current = volumeId
  // app/custom-portions: the exact mL of the selected portion, logged on
  // the POUR row (events.ml) so the group's own sizes are what's counted.
  const pourMlRef = useRef(pourMl)
  pourMlRef.current = pourMl
  // app/real-pour-sound: have this portion's pour sound ready before Pour.
  useEffect(() => {
    if (mode === 'hardware' && pourMl) preparePourFeedback(pourMl)
  }, [mode, pourMl])

  // app/drink-switchback: which drink a POUR should be tagged against —
  // read via a ref inside onEvent for the same reason volumeIdRef is
  // (onEvent is set up once by useTurnManager and shouldn't be recreated
  // every time currentDrink changes).
  const currentDrinkIdRef = useRef(currentDrink?.id ?? null)
  currentDrinkIdRef.current = currentDrink?.id ?? null

  const {
    current,
    currentIndex,
    onPass,
    onPourConfirmed,
    onStandInPour,
    advanceTurn,
    currentPassStreak,
    isOverPassLimit,
    canUndo,
    undoTurn,
  } = useTurnManager(participants, {
    passLimit,
    pausedIds,
    onEvent: (type, participant, standIn = null) => {
      const volume = type === 'POUR' ? volumeIdRef.current : null
      const drinkId = type === 'POUR' ? currentDrinkIdRef.current : null
      const ml = type === 'POUR' ? pourMlRef.current : null
      logEvent(sessionId, participant.id, type, volume, null, drinkId, standIn, ml)
        .then((eventId) => {
          setLastEvent({ id: eventId, type, participant })
          if (type === 'POUR') {
            setPendingPour((prev) =>
              prev && prev.participant.id === participant.id && prev.eventId == null
                ? { ...prev, eventId }
                : prev,
            )
          }
          refreshEvents()
        })
        .catch((err) => console.error(`Failed to log ${type} event`, err))
    },
  })

  function handleUndo() {
    if (!canUndo || !lastEvent) return
    // app/drink-outcome: undoing a pour that's still waiting on its outcome
    // just cancels the wait; undoing one that already has an outcome
    // deletes the whole POUR row (outcome included), same as before.
    setPendingPour(null)
    setConfirmingTapon(false)
    undoTurn()
    deleteEvent(lastEvent.id)
      .then(refreshEvents)
      .catch((err) => console.error('Failed to delete undone event', err))
    setLastEvent(null)
  }

  // app/turn-timer: optional, mid-session-settable per-turn countdown —
  // the user's own framing was "make it look more intense", not a real
  // house rule, so this never calls onPass/onPourConfirmed itself (see
  // useTurnTimer's doc comment). `timerSeconds` is null (off) by default;
  // picking a preset from the control below turns it on. `timerPickerOpen`
  // is the little floating dropdown that preset list lives in — same
  // absolute-positioned, non-layout-shifting pattern already used for the
  // "+N more queued" dropdown, since a toggle like this shouldn't nudge
  // TurnRing around every time it's opened either.
  // app/drink-timer-default: on by default (3:00), and the last pick (here
  // or on Who's joining) is remembered as the default for next session.
  const [timerSeconds, setTimerSeconds] = useState(getDrinkTimer)
  function changeTimer(seconds) {
    primeAudio()
    setTimerSeconds(seconds)
    setDrinkTimer(seconds)
  }
  const [timerPickerOpen, setTimerPickerOpen] = useState(false)
  // app/alarm-sounds: the Alarm sound sheet, from the drink timer menu.
  const [alarmSheetOpen, setAlarmSheetOpen] = useState(false)
  // app/session-log-sheet
  const [logOpen, setLogOpen] = useState(false)
  useEffect(() => {
    if (!logOpen) return undefined
    const onKey = (e) => e.key === 'Escape' && setLogOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [logOpen])
  // app/last-drink: shown on the header's Log button.
  const lastDrink = summarizeLastDrink(events, pendingPour?.eventId ?? null)
  // app/drink-timer: the timer times the *drinking*, not the Pour/Pass
  // decision (user's call). It sits at the full duration while someone
  // decides, starts counting once their pour lands (pendingPour set), and
  // stops when Finished/Tapon is recorded. The key is per pour, so every
  // pour starts a fresh countdown, and clearing the pour (outcome or Undo)
  // resets it to full for the next one.
  const timerRunning = Boolean(pendingPour)
  const timerKey = pendingPour ? `pour-${pendingPour.key}` : 'idle'
  const { secondsLeft: timerSecondsLeft, expired: timerExpired } = useTurnTimer(
    timerKey,
    timerSeconds,
    timerRunning,
  )

  // Buzzer fires exactly once per expiry, not once per render while
  // `timerExpired` stays true — `useTurnTimer` only flips `expired` to
  // true once per turn, so a plain effect on it already has that
  // guarantee without needing its own extra ref/flag here.
  // app/turn-timer (ticking): a clock tick every second while the timer
  // runs, alternating tick/tock, higher and louder for the last 5 seconds.
  // Skips 0, where the buzzer plays instead.
  // The drinker, not necessarily the current turn: if they were paused
  // mid-drink the turn already moved past them.
  const timerTargetRef = useRef(null)
  timerTargetRef.current = pendingPour?.participant ?? null
  const timerSecondsRef = useRef(timerSeconds)
  timerSecondsRef.current = timerSeconds
  useEffect(() => {
    // Only while counting: a reset back to full (new pour, outcome, Undo)
    // also changes the seconds, and shouldn't make a sound.
    if (!timerRunning || timerSeconds == null || timerSecondsLeft == null || timerSecondsLeft <= 0) return
    // app/drink-timer-default: silent until the last 10 seconds (ticking
    // through a 3-minute timer would be unbearable), plus one gentle
    // heads-up at 30s left on timers of a minute or more.
    if (timerSecondsLeft === 30 && timerSeconds >= 60) playHeadsUp()
    if (timerSecondsLeft > 10) return
    playTick(timerSecondsLeft % 2 === 1, timerSecondsLeft <= 5)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerSecondsLeft, timerSeconds])

  // app/timer-alarm (repeat): once time's up, the alarm keeps going until
  // the outcome is recorded (Finished / Tapon clear the pour, which resets
  // the timer) or someone taps Stop alarm, which silences it for this pour
  // only. Derived, not stored: on while expired and not silenced.
  const [silencedAlarmKey, setSilencedAlarmKey] = useState(null)
  const alarmOn = timerExpired && silencedAlarmKey !== timerKey
  useEffect(() => {
    if (!alarmOn) return undefined
    return startAlarm()
  }, [alarmOn])

  useEffect(() => {
    if (!timerExpired) return
    // app/turn-timer (timeout log): record in the Activity log that this
    // person's time ran out. Once per expiry: `expired` only flips true
    // once per turn (see useTurnTimer). Read through refs so this effect
    // only depends on the expiry itself. Not undoable and doesn't touch
    // the turn: the timer stays a soft signal.
    const who = timerTargetRef.current
    const seconds = timerSecondsRef.current
    if (sessionId && who) {
      logEvent(sessionId, who.id, 'TIMEOUT', null, seconds != null ? `${seconds}s` : null)
        .then(refreshEvents)
        .catch((err) => console.error('Failed to log timeout event', err))
    }
  }, [timerExpired])

  // ble/esp32-link: device mode sends POUR:<ml> and waits for the device's
  // answer before anything is logged; manual mode logs straight away.
  // Guarded by `isPouring` so a double-tap can't fire two pours.
  // app/stand-in-drink: `kind` is null for an ordinary pour on the current
  // person's own turn, or 'salo'/'extra' when `drinker` is someone else
  // drinking while it's still the current person's turn (see
  // useTurnManager's onStandInPour). Same pour/outcome flow either way.
  function startPour(drinker, kind = null) {
    if (isPouring || pendingPour || !current || !drinker || deviceAway) return
    const pourer = drinker
    const turnOwner = current
    setPourNotice(null)

    const confirm = () => {
      // app/pump-clean-reminder: drink has now been through the pump (device
      // mode only; manual pours never touch it).
      markPumpUsed(mode, sessionName, sessionId)
      pourSeqRef.current += 1
      const key = pourSeqRef.current
      setPendingPour({
        participant: pourer,
        kind,
        forParticipant: kind === 'salo' || kind === 'extra' ? turnOwner : null,
        key,
        eventId: null,
        volumeId: volumeIdRef.current,
        ml: pourMlRef.current,
        drinkName: currentDrink?.name ?? null,
      })
      if (kind) onStandInPour(pourer, kind)
      else onPourConfirmed({ advance: false })
    }

    // app/session-mode: manual mode logs a pour done by hand.
    if (mode !== 'hardware') {
      confirm()
      return
    }

    setIsPouring(true)
    // app/pour-sounds: sound + buzz from the moment the pump really starts
    // (POURING), so a NO_CUP refusal stays silent.
    const ml = pourMlRef.current
    let finishFeedback = null
    const offPouring = onDeviceStatus((status) => {
      if (status === 'POURING' && !finishFeedback) finishFeedback = startPourFeedback({ kind: 'pour', ml })
    })
    const endFeedback = (outcome) => {
      offPouring()
      finishFeedback?.(outcome)
    }
    pourOnDevice(ml)
      .then((result) => {
        setIsPouring(false)
        endFeedback(result === 'POURED' ? 'done' : 'stopped')
        if (result === 'POURED') confirm()
        else if (result === 'NO_CUP') {
          setNoCup({ drinker: pourer, kind })
        } else {
          setPourNotice({ tone: 'info', text: 'Pour stopped. Nothing was logged; tap Pour to try again.' })
        }
      })
      .catch((err) => {
        setIsPouring(false)
        endFeedback('stopped')
        console.error('Pour failed', err)
        setPourNotice({
          tone: 'warn',
          text:
            err?.message === 'timeout'
              ? 'The Lasenggo 3000 didn’t answer. Nothing was logged.'
              : 'Couldn’t reach the Lasenggo 3000. Nothing was logged.',
        })
      })
  }

  function handlePour() {
    startPour(current)
  }

  function handlePickStandIn(drinker) {
    const kind = standInPicker
    setStandInPicker(null)
    if (kind) startPour(drinker, kind)
  }

  // app/pass-confirm: who's up after the current person (skipping paused
  // people), for the Pass confirm's "it's ___'s turn next".
  function nextActiveName() {
    if (!participants.length) return null
    for (let i = 1; i <= participants.length; i++) {
      const p = participants[(currentIndex + i) % participants.length]
      if (!pausedIds.has(p.id)) return p.name
    }
    return null
  }

  // app/turn-voice: say whose turn it is whenever the turn lands on someone
  // new (session start, Pass, a finished drink, a pause or Undo moving it).
  // Keyed on the person, so reordering or renaming someone else doesn't
  // repeat it. Stops talking when the session screen goes away.
  const turnVoiceOn = useTurnVoice()
  const currentRef = useRef(current)
  currentRef.current = current
  useEffect(() => {
    if (current?.id) sayTurn(currentRef.current)
  }, [current?.id])
  useEffect(() => () => stopSpeaking(), [])

  // Who can step in: anyone in the round except the person whose turn it is.
  // The picker still lists everyone (the rest greyed out); this count
  // only decides whether the stand-in buttons are enabled.
  const standInCandidates = participants.filter((p) => p.id !== current?.id && !pausedIds.has(p.id))

  // app/drink-outcome: records the outcome on the POUR row, then moves the
  // turn on. Only advances if the turn is still on the drinker: if they
  // were paused while drinking, useTurnManager already moved past them,
  // and advancing again would skip the next person.
  function handleOutcome(outcome) {
    if (!pendingPour?.eventId) return
    const pouredMl = pendingPour.ml
    setPourOutcome(pendingPour.eventId, outcome, leftMlFor(outcome, pouredMl))
      .then(refreshEvents)
      .catch((err) => console.error('Failed to save drink outcome', err))
    // app/stand-in-drink: a salo finishes the saved person's turn, so the
    // turn moves on from them; an extra shot or a welcome drink doesn't, so
    // the turn stays with the person who was waiting.
    const turnOwnerId = pendingPour.forParticipant?.id ?? pendingPour.participant.id
    const endsTurn = !pendingPour.kind || pendingPour.kind === 'salo'
    if (endsTurn && current?.id === turnOwnerId) advanceTurn()
    // app/welcome-drink: more arrivals still waiting — bring the sheet back.
    if (pendingPour.kind === 'welcome' && arrivals.length > 0) setManagingParticipants(true)
    setPendingPour(null)
    setConfirmingTapon(false)
  }
  // app/drink-queue-list (UX pass: long queues): one row's markup, pulled
  // out of the JSX below so it can be called once for the always-visible
  // oldest row and again, per item, for whatever's behind the "+N more
  // queued" toggle — same row, same handlers, just two call sites instead
  // of duplicated JSX.
  function renderQueuedRow(drink, index) {
    const isNext = drink.id === nextQueuedDrink?.id
    const urgent = isNext && isEmpty
    // app/drink-queue-list (fix: every row said "Up next"): only the
    // oldest-staged row actually is "up next" — later rows are further
    // back in line, so they get their queue position instead of
    // repeating the same label on every row.
    const queueLabel = urgent
      ? `${currentDrink.name} is empty — switch to?`
      : isNext
        ? 'Up next'
        : `#${index + 1} in queue`
    const queuedRemaining = remainingForDrink(drink)
    const isEditing = editingQueuedId === drink.id
    const isConfirmingDelete = confirmDeleteId === drink.id

    if (isEditing) {
      return (
        <form
          key={drink.id}
          onSubmit={handleEditQueuedSubmit}
          className="flex w-full flex-wrap items-center gap-2 rounded-xl bg-smoke/60 px-3 py-2.5 text-sm ring-1 ring-smoke-light"
        >
          <DrinkNameInput
            id={`edit-queued-${drink.id}-name`}
            value={editName}
            onChange={setEditName}
            onPick={(d) => {
                  setEditName(d.name)
                  const v = volumeMlToInput(d.volume_ml)
                  setEditVolumeInput(v.amount)
                  setEditVolumeUnit(v.unit)
                }}
            placeholder="Drink name"
            autoFocus
            wrapperClassName="min-w-0 flex-1"
            className="rounded-xl bg-ink px-3 py-2 text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
          />
          <VolumeInput
            amount={editVolumeInput}
            unit={editVolumeUnit}
            onAmountChange={setEditVolumeInput}
            onUnitChange={setEditVolumeUnit}
            idPrefix={`edit-queued-${drink.id}`}
          />
          <button
            type="submit"
            disabled={!editName.trim() || editVolumeMissing}
            className="rounded-full bg-ember px-3 py-1.5 text-xs font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
          >
            Save
          </button>
          <button
            type="button"
            onClick={closeEditQueuedDrink}
            className="rounded-full px-3 py-1.5 text-xs font-medium text-paper-dim transition hover:text-paper"
          >
            Cancel
          </button>
          {editVolumeMissing && (
            <p className="w-full px-1 text-xs text-maroon-dim">
              Add a volume, or clear the name.
            </p>
          )}
        </form>
      )
    }

    return (
      <div
        key={drink.id}
        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 transition ${
          urgent
            ? 'bg-maroon/15 ring-maroon/40'
            : 'bg-smoke/60 ring-smoke-light'
        }`}
      >
        <div className="min-w-0 flex-1">
          <p className={`truncate text-xs font-medium ${urgent ? 'text-maroon-dim' : 'text-paper-dim'}`}>
            {queueLabel}
          </p>
          <p className="truncate text-sm text-paper">
            {drink.name}
            {queuedRemaining != null && (
              <span className="text-paper-dim"> · {queuedRemaining}mL left</span>
            )}
          </p>
        </div>

        {isConfirmingDelete ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-xs font-medium text-maroon-dim">Delete?</span>
            <button
              type="button"
              onClick={() => handleCancelQueuedDrink(drink.id)}
              className="rounded-full bg-maroon px-2.5 py-1 text-xs font-semibold text-on-maroon transition active:scale-95"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={disarmDeleteQueuedDrink}
              className="rounded-full px-2.5 py-1 text-xs font-medium text-paper-dim transition hover:text-paper"
            >
              No
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => handlePromoteQueuedDrink(drink.id)}
              aria-label={`Switch now to ${drink.name}`}
              title="Switch now"
              className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                urgent
                  ? 'bg-maroon text-on-maroon'
                  : 'bg-smoke-light text-paper hover:bg-ember hover:text-on-ember'
              }`}
            >
              <SwitchIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Switch</span>
            </button>
            <button
              type="button"
              onClick={() => openEditQueuedDrink(drink)}
              aria-label={`Edit ${drink.name}`}
              title="Edit"
              className="rounded-full p-1.5 text-paper-dim/80 transition hover:bg-smoke-light hover:text-paper active:scale-95"
            >
              <EditIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => armDeleteQueuedDrink(drink.id)}
              aria-label={`Delete ${drink.name}`}
              title="Delete"
              className="rounded-full p-1.5 text-paper-dim/80 transition hover:bg-maroon/20 hover:text-maroon-dim active:scale-95"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    // app/one-screen-session: on phones the screen is exactly one viewport
    // tall (100dvh, follows the browser bar) and never scrolls as a page:
    // header on top, the controls bar pinned at the bottom, and only the
    // middle (drink row, status, turn ring, timer) scrolls if a very short
    // screen can't fit it. From md up it's the normal scrolling page with
    // the log beside it.
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-ink px-6 pt-5 text-paper md:block md:h-auto md:min-h-screen md:overflow-visible md:py-10">
      {/* UX pass: wider on desktop/tablet so the session log has real room
          beside the turn ring; the two columns stack (log below) on a
          phone-width viewport, which is this app's primary target.
          Mobile needs its column capped too (grid-cols-[minmax(0,1fr)]):
          an implicit grid column grows to its widest item's min-content,
          and on Chrome Android that widened every w-full row past the
          screen (seen with the status card's Reconnect state). */}
      <div className="mx-auto grid min-h-0 w-full max-w-3xl flex-1 grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_280px] md:items-start">
        <div className="flex min-h-0 min-w-0 flex-col items-center gap-4 md:gap-7">
          {/* app/session-screen-layout: one header style. Back is a round
              icon button (the usual mobile back affordance, and it leaves
              room for the other two on a 360px phone); Participants and
              History are matching pills with icons, same height, all
              vertically centered on one row. app/session-log-sheet added a
              Log pill (phones only); to fit, People/History collapse to
              icons below 420px and Log below 360px (labels still read by
              screen readers). */}
          <div className="flex w-full items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setConfirmingExit(true)}
              aria-label="Back to participants"
              title="Back"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-smoke text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
            >
              <BackIcon />
            </button>

            <div className="flex min-w-0 items-center gap-2">
              {/* app/session-log-sheet: on phones the log lives behind this
                  button (a bottom sheet) instead of at the very bottom of
                  the page. Hidden from md up, where the log is the side
                  panel. app/last-drink: once someone has poured, the button
                  itself shows the last drink ("✓ Juan · 45 mL"): green
                  check = Finished, red cross = Tapon, pulsing dot = still
                  drinking. Truncates the name to fit the header. */}
              <button
                type="button"
                onClick={() => setLogOpen(true)}
                title="Session log"
                aria-label={
                  lastDrink
                    ? `Session log. Last drink: ${lastDrink.name}, ${lastDrink.ml} mL, ${LAST_DRINK_STATUS_LABEL[lastDrink.status]}`
                    : 'Session log'
                }
                className="flex h-9 min-w-0 items-center gap-1.5 rounded-full bg-smoke px-3.5 text-sm font-medium text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95 max-[359px]:px-2.5 md:hidden"
              >
                {lastDrink ? (
                  <>
                    <LastDrinkMark status={lastDrink.status} />
                    <span className="min-w-0 truncate text-paper">{lastDrink.name}</span>
                    <span className="shrink-0 text-paper-dim">· {compactVolumeText(lastDrink.ml)}</span>
                  </>
                ) : (
                  <>
                    <LogIcon />
                    <span className="max-[359px]:sr-only">Log</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setManagingParticipants(true)}
                title="Participants"
                aria-label={`Participants: ${activeCount} in this round${pausedIds.size > 0 ? `, ${pausedIds.size} paused` : ''}`}
                className="flex h-9 items-center gap-1.5 rounded-full bg-smoke px-3.5 text-sm font-medium text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95 max-[419px]:px-2.5"
              >
                <PeopleIcon />
                <span className="max-[419px]:sr-only">People</span>
                {/* app/one-screen-controls: how many are in the round, always
                    visible (the "N participants" line was below the fold). */}
                <span className="rounded-full bg-smoke-light px-1.5 text-[11px] font-semibold tabular-nums leading-5 text-paper">
                  {activeCount}
                  {pausedIds.size > 0 && <span className="font-normal text-paper-dim">+{pausedIds.size}</span>}
                </span>
              </button>
              <button
                type="button"
                onClick={onViewHistory}
                title="Session history"
                className="flex h-9 items-center gap-1.5 rounded-full bg-smoke px-3.5 text-sm font-medium text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95 max-[419px]:px-2.5"
              >
                <HistoryIcon />
                <span className="max-[419px]:sr-only">History</span>
              </button>
            </div>
          </div>

          {/* app/one-screen-session: the middle of the screen. Phones: fills
              the space between header and controls bar, scrolls only inside
              itself. md+: `contents`, i.e. no wrapper at all. */}
          <div className="-mx-1 flex min-h-0 flex-1 flex-col items-center gap-4 self-stretch overflow-y-auto overscroll-contain px-1 pb-2 md:contents [&>*]:shrink-0">

          {/* app/end-session-sheet: always mounted so it can animate out,
              same convention as the drink sheets. */}
          <div
            className={`fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm transition-opacity duration-300 ease-out sm:items-center ${
              confirmingExit ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
            inert={!confirmingExit}
            onClick={() => setConfirmingExit(false)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="end-session-title"
              aria-describedby="end-session-desc"
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md space-y-5 rounded-3xl bg-smoke p-6 shadow-xl shadow-ink/30 ring-1 ring-smoke-light transition-all duration-300 ease-out ${
                confirmingExit ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-8 scale-95 opacity-0 sm:translate-y-0'
              }`}
            >
              <div className="space-y-1.5 text-center">
                <h2 id="end-session-title" className="font-display text-xl font-semibold text-paper">
                  End this session?
                </h2>
                <p className="text-sm text-paper-dim">
                  {sessionName ? <span className="font-medium text-paper">{sessionName}</span> : 'This session'}
                  {' · '}
                  {sessionPourCount} pour{sessionPourCount === 1 ? '' : 's'} · {sessionPassCount} pass
                  {sessionPassCount === 1 ? '' : 'es'}
                </p>
              </div>
              <p id="end-session-desc" className="rounded-2xl bg-ink/60 px-4 py-3 text-center text-sm text-paper-dim">
                Everything logged so far is saved. You can pick it back up later from Session history.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmingExit(false)}
                  autoFocus={confirmingExit}
                  className="rounded-2xl bg-smoke-light px-4 py-3.5 font-display text-base font-semibold text-paper transition hover:brightness-105 active:scale-95"
                >
                  Keep going
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="rounded-2xl bg-maroon px-4 py-3.5 font-display text-base font-semibold text-on-maroon transition hover:brightness-110 active:scale-95"
                >
                  End session
                </button>
              </div>
            </div>
          </div>

          {managingParticipants && (
            <ParticipantManagerSheet
              participants={participants}
              pausedIds={pausedIds}
              pauseReasons={pauseReasons}
              onRename={handleRename}
              onReorder={handleReorderParticipants}
              currentId={current?.id ?? null}
              onPause={pauseParticipant}
              onResume={resumeParticipant}
              onAdd={handleAddParticipant}
              arrivals={arrivals.filter((a) => !pausedIds.has(a.id))}
              canWelcome={!pendingPour && !isPouring && Boolean(current)}
              onWelcome={handleWelcome}
              onWelcomePass={handleWelcomePass}
              onClose={closeParticipantManager}
            />
          )}

          {/* app/session-naming: only rendered when a name was given at
              Start Session — a blank name stays date-only everywhere else too.
              UX pass: promoted from a small pill to the page's actual title —
              it's what everyone at the table calls this round, so it should
              read like one, with the status pill demoted underneath it. */}
          {sessionName && (
            <h1 className="max-w-full truncate px-2 text-center font-display text-4xl font-semibold tracking-tight text-paper">
              {sessionName}
            </h1>
          )}

          {/* app/drink-tracking (+ app/drink-queue follow-ups): "Now
              serving" sits right below the session name, before the status
              pill. Hidden entirely if drink tracking wasn't used at Start
              Session (currentDrink stays null). */}
          {currentDrink && (
            <div className="w-full max-w-md space-y-2">
              <div className="space-y-1.5 rounded-2xl bg-smoke px-4 py-2.5 ring-1 ring-smoke-light">
                {/* app/drink-edit-current: fixes a typo'd name or a
                    mistyped mL on "Now serving" without having to switch
                    away and back. Same inline form, same editingQueuedId/
                    editName state and the same "volume required once a
                    name is given" validation as an "Up next" row's edit
                    — just targeting currentDrink.id instead of a queued
                    row's id. */}
                {editingQueuedId === currentDrink.id ? (
                  <form
                    onSubmit={handleEditQueuedSubmit}
                    className="flex flex-wrap items-center justify-center gap-2 text-sm"
                  >
                    <DrinkNameInput
                      id="edit-current-drink-name"
                      value={editName}
                      onChange={setEditName}
                      onPick={(d) => {
                  setEditName(d.name)
                  const v = volumeMlToInput(d.volume_ml)
                  setEditVolumeInput(v.amount)
                  setEditVolumeUnit(v.unit)
                }}
                      placeholder="Drink name"
                      autoFocus
                      wrapperClassName="min-w-0 flex-1"
                      className="rounded-xl bg-ink px-3 py-2 text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
                    />
                    <VolumeInput
                      amount={editVolumeInput}
                      unit={editVolumeUnit}
                      onAmountChange={setEditVolumeInput}
                      onUnitChange={setEditVolumeUnit}
                      idPrefix="edit-current-drink"
                    />
                    <button
                      type="submit"
                      disabled={!editName.trim() || editVolumeMissing}
                      className="rounded-full bg-ember px-3 py-1.5 text-xs font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={closeEditQueuedDrink}
                      className="rounded-full px-3 py-1.5 text-xs font-medium text-paper-dim transition hover:text-paper"
                    >
                      Cancel
                    </button>
                    {editVolumeMissing && (
                      <p className="w-full px-1 text-center text-xs text-maroon-dim">
                        Add a volume, or clear the name.
                      </p>
                    )}
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-paper-dim">
                    <span className="text-paper">
                      Now serving: {currentDrink.name}
                      {remainingMl != null && (
                        <span className={isEmpty ? 'text-maroon-dim' : ''}>
                          {' '}· {remainingMl}mL left
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditQueuedDrink(currentDrink)}
                      aria-label={`Edit ${currentDrink.name}`}
                      title="Edit"
                      className="rounded-full p-1.5 text-paper-dim/80 transition hover:bg-smoke-light hover:text-paper active:scale-95"
                    >
                      <EditIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => (switching ? setSwitching(false) : openSwitchDifferentDrink())}
                      aria-label="Switch drink now or queue a different drink for later"
                      className="rounded-full bg-smoke-light px-2.5 py-1 text-xs font-medium text-paper transition hover:bg-ember hover:text-on-ember active:scale-95"
                    >
                      Switch / Queue
                    </button>
                  </div>
                )}
                {/* app/drink-queue: visual depletion bar — only drawn when
                    a volume was actually declared (remainingMl null means
                    the drink was logged without one, so there's nothing to
                    show a fraction of). Clamped to [0, 100]% for the bar
                    width itself even though remainingMl can go negative —
                    the number next to "Now serving" above is what carries
                    the deficit, the bar just reads as "empty" at that point
                    rather than trying to draw a negative-width sliver. */}
                {currentDrink.volume_ml != null && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-ink">
                    <div
                      className={`h-full rounded-full transition-[width] duration-500 ease-out ${isEmpty ? 'bg-maroon' : 'bg-ember'}`}
                      style={{ width: `${barWidthPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* app/drink-queue (+ app/drink-queue-list, UX pass):
                  "Up next" — a real multi-item queue, oldest-staged first
                  (getQueuedDrinks orders by started_at ASC), each row
                  independently switchable, editable, and deletable.
                  Rebuilt from flex-wrapped pills into proper stacked cards
                  (full-width rows, left-aligned text, icon buttons on the
                  right) — the pill styling read fine for one row but
                  became a cramped, centered wall of text and buttons once
                  several rows stacked up. Only the first row
                  (nextQueuedDrink) gets the urgent maroon "switch to?"
                  treatment once isEmpty — later rows stay quiet (smoke-
                  toned) since they aren't the immediate concern yet.
                  Delete is a two-tap confirm (armDeleteQueuedDrink /
                  confirmDeleteId) rather than instant, since there's no
                  undo for it; everything else stays a single tap, inline,
                  never a popup (see DECISIONS.md). Edit swaps a row into
                  a form in place instead of opening a dialog. */}
              {queuedDrinks.length > 0 && (
                <div className="relative w-full space-y-2">
                  {renderQueuedRow(queuedDrinks[0], 0)}

                  {queuedDrinks.length > 1 && (
                    <>
                      {/* app/drink-queue-list (UX pass: long queues, then
                          UX pass: floating dropdown): collapsed by default
                          once there's more than one row — the
                          oldest-staged drink above is already the one
                          that matters most. The expanded list used to sit
                          inline, which pushed TurnRing (the turn-order
                          circle, rendered further down this same column)
                          down the page every time it opened — reported as
                          "the circle moves down" when tapping the toggle.
                          It's now an absolutely positioned dropdown
                          instead: anchored to this relative wrapper,
                          floating over whatever's below (`z-20`, `shadow-lg`)
                          rather than pushing it, so opening/closing it
                          never changes anyone else's layout. Capped at
                          `max-h-64` + scroll as a safety net for a queue
                          long enough that even the dropdown would run off
                          the bottom of the screen. */}
                      <button
                        type="button"
                        onClick={() => setQueueExpanded((v) => !v)}
                        className="flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-xs font-medium text-paper-dim transition hover:text-paper"
                      >
                        {queueExpanded
                          ? 'Hide'
                          : `+${queuedDrinks.length - 1} more queued`}
                        <span
                          className={`inline-block transition-transform ${queueExpanded ? 'rotate-180' : ''}`}
                        >
                          ▾
                        </span>
                      </button>
                      {queueExpanded && (
                        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 space-y-2 overflow-y-auto rounded-xl bg-smoke p-2 ring-1 ring-smoke-light shadow-lg">
                          {queuedDrinks.slice(1).map((drink, i) => renderQueuedRow(drink, i + 1))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

            </div>
          )}

          {/* app/drink-tracking (mid-session follow-up): the inverse of
              the panel above - shown only when drink tracking was never
              started this session (currentDrink is still null, meaning
              Start Session's "Drink" field was left blank). Same name +
              volume inputs as the Queue form below, but submits through
              handleStartDrinkSubmit, which creates the drink as the
              *current* one (status 'serving') instead of queuing it, so
              it becomes "Now serving" immediately and this form is
              replaced by that panel on the next render. */}
          {!currentDrink && (
            <div className="flex w-full max-w-md items-center gap-2.5 rounded-full bg-smoke py-1.5 pl-4 pr-1.5 ring-1 ring-smoke-light">
              <GlassIcon className="h-4 w-4 shrink-0 text-paper-dim" />
              <p className="min-w-0 flex-1 truncate text-sm text-paper-dim">No drink tracked</p>
              <button
                type="button"
                onClick={() => setAddingDrink(true)}
                className="shrink-0 rounded-full bg-smoke-light px-3.5 py-1.5 text-sm font-semibold text-paper transition hover:text-ember active:scale-95"
              >
                + Add drink
              </button>
            </div>
          )}

          {/* app/session-screen-layout: the "Start tracking" form, moved
              from inline into a sheet (same always-mounted fade + slide
              convention as the Switch / Queue drink dialog below, so it
              can animate out). Submitting closes it; the slim row above
              then gives way to the "Now serving" panel. */}
          {!currentDrink && (
            <div
              className={`fixed inset-0 z-20 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm transition-opacity duration-300 ease-out sm:items-center ${
                addingDrink ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
              inert={!addingDrink}
              onClick={() => setAddingDrink(false)}
            >
              <form
                onSubmit={handleStartDrinkSubmit}
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light transition-all duration-300 ease-out ${
                  addingDrink ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-6 scale-95 opacity-0 sm:translate-y-0'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-paper">Track a drink</h2>
                  <button
                    type="button"
                    onClick={() => setAddingDrink(false)}
                    className="rounded-full px-2 py-1 text-sm text-paper-dim transition hover:text-paper active:scale-95"
                  >
                    Cancel
                  </button>
                </div>
                <p className="text-xs text-paper-dim">
                  Forgot to add one at the start? Pours already logged this session are counted toward it.
                </p>
                <div className="flex flex-wrap gap-2">
                  <DrinkNameInput
                    id="start-drink-name"
                    value={startDrinkName}
                    onChange={setStartDrinkName}
                    onPick={(d) => {
                    setStartDrinkName(d.name)
                    const v = volumeMlToInput(d.volume_ml)
                    setStartDrinkVolumeInput(v.amount)
                    setStartDrinkVolumeUnit(v.unit)
                  }}
                    placeholder="e.g. Red Horse"
                    wrapperClassName="min-w-[140px] flex-1"
                    className="rounded-xl bg-ink px-3 py-2 text-sm text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
                  />
                  <VolumeInput
                    idPrefix="start-drink-volume"
                    label="Drink volume"
                    amount={startDrinkVolumeInput}
                    unit={startDrinkVolumeUnit}
                    onAmountChange={setStartDrinkVolumeInput}
                    onUnitChange={setStartDrinkVolumeUnit}
                    className="shrink-0"
                  />
                </div>
                {startDrinkVolumeMissing && (
                  <p className="px-1 text-xs text-maroon-dim">
                    Add a volume for {startDrinkName.trim()}, or clear the name to skip drink tracking.
                  </p>
                )}
                <button
                  type="submit"
                  disabled={!startDrinkName.trim() || startDrinkVolumeMissing}
                  className="w-full rounded-xl bg-ember px-3 py-2 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-30"
                >
                  Start tracking
                </button>
              </form>
            </div>
          )}

          {/* app/drink-queue (UX pass: dialog + animation): the "switch
              now" / "queue next" forms used to be an inline-expanding
              section. Rebuilt as a proper modal dialog — bottom sheet on
              phone-width screens, centered on larger ones (same responsive
              convention ParticipantManagerSheet already uses), with a
              smooth fade+scale/slide transition in both directions.
              Deliberately always mounted (never `{switching && (...)}`) —
              that's what makes the *closing* transition possible at all;
              an unmounted element can't animate out. Visibility is driven
              entirely by the `switching` boolean toggling classes instead,
              the same technique this screen's exit-confirm bar already
              uses. `inert` (not manual tabIndex/aria-hidden per field)
              keeps every input unreachable by keyboard/screen reader while
              closed, in one line, covering VolumeInput's internal controls
              too without threading a prop through it. Backdrop click and
              the header's Done button both close it. */}
          {currentDrink && (
            <div
              className={`fixed inset-0 z-20 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm transition-opacity duration-300 ease-out sm:items-center ${
                switching ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
              inert={!switching}
              onClick={() => setSwitching(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light transition-all duration-300 ease-out ${
                  switching ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-6 scale-95 opacity-0 sm:translate-y-0'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-paper">Switch / Queue drink</h2>
                  <button
                    type="button"
                    onClick={() => setSwitching(false)}
                    className="rounded-full px-2 py-1 text-sm text-paper-dim transition hover:text-paper active:scale-95"
                  >
                    Done
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="px-1 text-xs text-paper-dim">Ran out right now? Switch immediately.</p>
                  <button
                    type="button"
                    onClick={handleSwitchSameDrink}
                    className="w-full rounded-xl px-4 py-2 text-sm font-medium text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
                  >
                    Same drink{currentDrink.volume_ml ? ` · ${currentDrink.volume_ml}mL` : ''} (new bottle)
                  </button>
                  <form onSubmit={handleSwitchSubmit} className="space-y-2">
                    <DrinkNameInput
                      id="switch-drink-name"
                      value={switchName}
                      onChange={setSwitchName}
                      onPick={(d) => {
                  setSwitchName(d.name)
                  const v = volumeMlToInput(d.volume_ml)
                  setSwitchVolumeInput(v.amount)
                  setSwitchVolumeUnit(v.unit)
                }}
                      placeholder="Different drink"
                      ariaLabel="Different drink name"
                      className="rounded-xl bg-ink px-3 py-2 text-sm text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
                    />
                    <div className="flex flex-wrap gap-2">
                      <VolumeInput
                        idPrefix="switch-drink-volume"
                        label="Different drink volume"
                        amount={switchVolumeInput}
                        unit={switchVolumeUnit}
                        onAmountChange={setSwitchVolumeInput}
                        onUnitChange={setSwitchVolumeUnit}
                        className="shrink-0"
                      />
                      <button
                        type="submit"
                        disabled={!switchName.trim() || switchVolumeMissing}
                        className="min-w-[80px] flex-1 rounded-xl bg-ember px-3 py-2 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-30"
                      >
                        Log
                      </button>
                    </div>
                    {switchVolumeMissing && (
                      <p className="px-1 text-xs text-maroon-dim">Add a volume, or clear the name.</p>
                    )}
                  </form>
                </div>

                {/* app/drink-queue: stage a drink ahead of time instead of
                    switching to it right now — doesn't touch currentDrink
                    at all, just shows up as "Up next" above until promoted
                    (one tap) or cancelled. */}
                <div className="space-y-2 border-t border-smoke-light pt-3">
                  <p className="px-1 text-xs text-paper-dim">
                    Not empty yet? Set up the next one for later.
                  </p>
                  <form onSubmit={handleQueueSubmit} className="space-y-2">
                    <DrinkNameInput
                      id="queue-drink-name"
                      value={queueName}
                      onChange={setQueueName}
                      onPick={(d) => {
                  setQueueName(d.name)
                  const v = volumeMlToInput(d.volume_ml)
                  setQueueVolumeInput(v.amount)
                  setQueueVolumeUnit(v.unit)
                }}
                      placeholder="Next drink"
                      ariaLabel="Next drink name"
                      className="rounded-xl bg-ink px-3 py-2 text-sm text-paper placeholder-paper-dim/60 outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
                    />
                    <div className="flex flex-wrap gap-2">
                      <VolumeInput
                        idPrefix="queue-drink-volume"
                        label="Next drink volume"
                        amount={queueVolumeInput}
                        unit={queueVolumeUnit}
                        onAmountChange={setQueueVolumeInput}
                        onUnitChange={setQueueVolumeUnit}
                        className="shrink-0"
                      />
                      <button
                        type="submit"
                        disabled={!queueName.trim() || queueVolumeMissing}
                        className="min-w-[80px] flex-1 rounded-xl px-3 py-2 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95 disabled:opacity-30"
                      >
                        Queue
                      </button>
                    </div>
                    {queueVolumeMissing && (
                      <p className="px-1 text-xs text-maroon-dim">Add a volume, or clear the name.</p>
                    )}
                  </form>
                </div>

                                {/* app/drink-switchback: switch back to any past drink
                    and see how much was left and roughly how long ago that
                    was. Only the drink currently "Now serving" is left out
                    — queued ("Up next") drinks now have their own list
                    above (app/drink-queue-list), so they're no longer
                    duplicated into this picker. */}
                {pastDrinks.length > 0 && (
                  <div className="space-y-2 border-t border-smoke-light pt-3">
                    <p className="px-1 text-xs text-paper-dim">
                      Still some left in an earlier drink? Switch back to it.
                    </p>
                    <div className="max-h-40 space-y-1.5 overflow-y-auto">
                      {pastDrinks.map((d) => {
                        const remaining = remainingForDrink(d)
                        const empty = remaining != null && remaining <= 0
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => handleSwitchToPastDrink(d.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
                          >
                            <span className="truncate text-paper">{d.name}</span>
                            <span className={`shrink-0 text-xs ${empty ? 'text-maroon-dim' : 'text-paper-dim'}`}>
                              {remaining != null ? `${remaining}mL left` : 'no volume logged'}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ble/session-status-card: the device's live state (see
              SessionDeviceStatus), with Reconnect when logging by hand. */}
          <SessionDeviceStatus
            mode={mode}
            connection={deviceLink.connection}
            deviceStatus={deviceLink.status}
            isPouring={isPouring}
            pouringMl={isPouring ? pourMlRef.current : null}
            drinkerName={pendingPour?.participant.name ?? null}
            canQuickReconnect={canQuickReconnect}
            onReconnect={() => {
              setPourNotice(null)
              onReconnect()
            }}
          />

          <TurnRing participants={participants} currentIndex={currentIndex} current={current} pausedIds={pausedIds} />

          {/* app/turn-timer: the mid-session on/off + duration control,
              right next to what it's actually timing. A relative wrapper
              + absolute dropdown (not an inline-expanding list) so
              opening it never nudges TurnRing or anything else around it —
              same reasoning as the queue's own floating dropdown. Picking
              a preset both sets the duration and turns the timer on in
              one tap; "Off" is its own option rather than a separate
              toggle, since there's nothing else to configure once it's
              off. */}
          {/* app/turn-voice: timer pill + the speaker that says whose turn
              it is, side by side under the ring. */}
          <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setTimerPickerOpen((v) => !v)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition active:scale-95 ${
                timerExpired
                  ? 'bg-maroon text-on-maroon ring-maroon/40'
                  : timerSeconds != null
                    ? 'bg-smoke-light text-paper ring-smoke-light'
                    : 'bg-smoke text-paper-dim ring-smoke-light hover:text-paper'
              }`}
            >
              <TimerIcon className="h-3.5 w-3.5" />
              {timerExpired
                ? "Time's up!"
                : timerSeconds != null
                  ? timerRunning
                    ? formatClock(timerSecondsLeft)
                    : `Drink timer: ${formatDuration(timerSeconds)}`
                  : 'Drink timer: Off'}
            </button>
            {timerPickerOpen && (
              <div className="absolute left-1/2 top-full z-20 mt-2 w-72 max-w-[calc(100vw-3rem)] -translate-x-1/2 space-y-3 rounded-2xl bg-smoke p-3 shadow-lg ring-1 ring-smoke-light">
                <p className="text-xs font-semibold text-paper">Drink timer</p>
                <DrinkTimerChoices
                  value={timerSeconds}
                  onChange={(s) => {
                    changeTimer(s)
                    setTimerPickerOpen(false)
                  }}
                />
                {/* app/alarm-sounds: pick the time's-up sound. */}
                <button
                  type="button"
                  onClick={() => {
                    setTimerPickerOpen(false)
                    setAlarmSheetOpen(true)
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-xs font-medium text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
                >
                  <BellIcon className="h-3.5 w-3.5" />
                  Alarm sound
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !turnVoiceOn
              setTurnVoice(next)
              if (next) sayTurn(current, { force: true })
            }}
            aria-pressed={turnVoiceOn}
            aria-label={turnVoiceOn ? 'Say whose turn: on' : 'Say whose turn: off'}
            title={turnVoiceOn ? 'Says whose turn it is. Tap to mute.' : 'Tap to say whose turn it is'}
            className={`flex h-[30px] w-[30px] items-center justify-center rounded-full ring-1 transition active:scale-95 ${
              turnVoiceOn
                ? 'bg-smoke-light text-paper ring-smoke-light'
                : 'bg-smoke text-paper-dim ring-smoke-light hover:text-paper'
            }`}
          >
            {turnVoiceOn ? <SpeakerIcon className="h-3.5 w-3.5" /> : <SpeakerOffIcon className="h-3.5 w-3.5" />}
          </button>
          </div>
          {alarmSheetOpen && <AlarmSoundSheet onClose={() => setAlarmSheetOpen(false)} />}

          {/* app/pass-limit-house-rule: soft warning only — Pass stays enabled
              and Pour is the real next step. */}
          {isOverPassLimit && (
            <p className="rounded-xl bg-maroon/15 px-4 py-2 text-center text-sm text-maroon-dim ring-1 ring-maroon/40">
              House rule: {current?.name} has passed {currentPassStreak}x in a row
            </p>
          )}

          {pourNotice && (
            <button
              type="button"
              onClick={() => setPourNotice(null)}
              className={`w-full max-w-md rounded-xl px-4 py-2 text-center text-sm ring-1 ${
                pourNotice.tone === 'warn'
                  ? 'bg-maroon/15 text-maroon-dim ring-maroon/40'
                  : 'bg-smoke text-paper-dim ring-smoke-light'
              }`}
            >
              {pourNotice.text}
            </button>
          )}

          </div>
          {/* /middle */}

          {/* Pass and Pour are equally "live". While the device pours, Pass
              waits and Pour becomes Stop (sends STOP; nothing is logged). */}
          {/* app/drink-outcome: while a pour is waiting on its outcome, the
              outcome buttons take the place of Pour/Pass, so the round can't
              move on until someone says what happened to the drink. */}
          {/* app/session-screen-layout: Pass/Pour (or Finished/Tapon while
              a pour waits on its outcome) stick to the bottom of the
              screen, so they're always in thumb reach however tall the
              content above gets (drink panel, queue, house-rule notice).
              Sticky, not fixed: once the page is scrolled down to the
              session log, they settle back into place above it. The
              gradient fades content out as it scrolls underneath. */}
          <div className="z-10 -mx-6 flex w-[calc(100%+3rem)] shrink-0 flex-col items-center bg-ink px-6 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] md:sticky md:bottom-0 md:-mt-5 md:bg-transparent md:bg-linear-to-t md:from-ink md:from-75% md:to-transparent md:pt-5">
          {pendingPour ? (
            <div className="w-full max-w-md space-y-3 rounded-2xl bg-smoke p-4 shadow-lg shadow-ink/20 ring-1 ring-smoke-light">
              {/* app/timer-alarm (repeat): silence the alarm without
                  recording an outcome (they're still drinking). */}
              {alarmOn && (
                <button
                  type="button"
                  onClick={() => setSilencedAlarmKey(timerKey)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-maroon px-4 py-3 text-base font-display font-semibold text-on-maroon transition active:scale-95"
                >
                  <TimerIcon className="h-5 w-5" />
                  Time’s up · Stop alarm
                </button>
              )}
              <div className="space-y-0.5 text-center">
                <p className="font-display text-base font-semibold text-paper">
                  Did {pendingPour.participant.name} finish it?
                </p>
                <p className="text-xs text-paper-dim">
                  {pendingPour.ml} mL
                  {pendingPour.drinkName ? ` of ${pendingPour.drinkName}` : ''}
                  {pendingPour.kind === 'salo' && ` · for ${pendingPour.forParticipant.name}`}
                  {pendingPour.kind === 'extra' && ` · extra shot, then back to ${pendingPour.forParticipant.name}`}
                  {pendingPour.kind === 'welcome' && ' · welcome drink'}
                </p>
              </div>
              {/* Two choices only. "Left some" was dropped: the cup's LED
                  stays lit while there's still drink in it, so the group can
                  see an unfinished cup and the drinker just keeps going until
                  it's empty. Finished is wider as the common case. */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleOutcome('finished')}
                  disabled={!pendingPour.eventId}
                  className="col-span-2 rounded-xl bg-ember px-6 py-4 text-lg font-display font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
                >
                  Finished
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingTapon(true)}
                  disabled={!pendingPour.eventId}
                  className="rounded-xl bg-smoke px-3 py-4 text-base font-display font-semibold text-maroon-dim ring-1 ring-smoke-light transition active:scale-95 disabled:opacity-40"
                >
                  Tapon
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-md space-y-2.5">
            {/* app/portion-in-reach: glass (cup button) + Light / Standard /
                Heavy right above Pass/Pour, always visible. Locked while
                the device pours, so the logged mL matches POUR:<ml>. */}
            <div className={isPouring ? 'pointer-events-none opacity-60' : undefined}>
              <PourVolumeSelector
                volumeId={volumeId}
                onChange={setVolumeId}
                settings={portionSettings}
                onChangeSettings={setPortionSettings}
                kind="drink"
                part="portions"
                withGlassButton
              />
            </div>
            <div className="grid w-full grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  setPourNotice(null)
                  setConfirmingPass(true)
                }}
                disabled={isPouring || !current}
                className="rounded-xl bg-ember px-6 py-4 text-lg font-display font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
              >
                Pass
              </button>
              <button
                type="button"
                onClick={isPouring ? stopDevice : handlePour}
                disabled={!isPouring && deviceAway}
                title={mode === 'manual' ? 'Log a drink poured by hand' : isPouring ? 'Stop the pump' : 'Pour on the Lasenggo 3000'}
                className={`rounded-xl px-6 py-4 text-lg font-display font-semibold ring-1 transition active:scale-95 disabled:opacity-40 ${
                  isPouring ? 'bg-maroon text-on-maroon ring-maroon' : 'bg-smoke text-paper ring-smoke-light'
                }`}
              >
                {isPouring ? 'Stop' : 'Pour'}
              </button>
            </div>
            </div>
          )}
            {/* app/one-screen-controls: the occasional actions live in the
                sticky bar too (they used to sit below it, off-screen on a
                phone): Drink for them / Extra shot (hidden while a drink is
                waiting on its outcome) and Undo, in one small row. Undo
                keeps its slot even when there's nothing to undo, so the row
                doesn't jump. */}
            <div className="flex w-full max-w-md items-center justify-center gap-2 pt-2.5">
              {!pendingPour &&
                [
                  ['salo', 'Drink for them'],
                  ['extra', 'Extra shot'],
                ].map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setStandInPicker(kind)}
                    disabled={isPouring || standInCandidates.length === 0}
                    className="min-w-0 truncate rounded-full px-3 py-1.5 text-xs font-medium text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95 disabled:opacity-40"
                  >
                    {label}
                  </button>
                ))}
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo || !lastEvent}
                aria-label={
                  canUndo && lastEvent
                    ? `Undo ${lastEvent.type === 'POUR' ? 'pour' : 'pass'} by ${lastEvent.participant.name}`
                    : 'Nothing to undo'
                }
                title={
                  canUndo && lastEvent
                    ? `Undo ${lastEvent.type === 'POUR' ? 'pour' : 'pass'} by ${lastEvent.participant.name}`
                    : undefined
                }
                className="flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95 disabled:opacity-30"
              >
                <span aria-hidden="true">↺</span>
                Undo{canUndo && lastEvent ? ` ${lastEvent.type === 'POUR' ? 'pour' : 'pass'}` : ''}
              </button>
            </div>
          </div>

        </div>

        {/* Side panel from md up; on phones it's in the Log sheet below. */}
        <div className="hidden md:block">
          <SessionLog
            events={events}
            participants={participants}
            currentParticipantId={current?.id}
            pausedIds={pausedIds}
            pauseReasons={pauseReasons}
            drinks={allDrinksForLog}
            pendingEventId={pendingPour?.eventId ?? null}
          />
        </div>
      </div>

      {/* app/session-log-sheet: the session log as a bottom sheet on phones,
          opened from the Log button in the header. Same convention as the
          other sheets: backdrop tap or Escape closes it. */}
      {logOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 backdrop-blur-sm md:hidden"
          onClick={() => setLogOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-log-title"
            onClick={(e) => e.stopPropagation()}
            className="sheet-up flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-smoke shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
          >
            <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
              <div className="min-w-0">
                <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-smoke-light" aria-hidden="true" />
                <h2 id="session-log-title" className="font-display text-lg font-semibold text-paper">
                  Session log
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLogOpen(false)}
                aria-label="Close session log"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper-dim ring-1 ring-smoke-light transition hover:text-paper active:scale-95"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <SessionLog
                events={events}
                participants={participants}
                currentParticipantId={current?.id}
                pausedIds={pausedIds}
                pauseReasons={pauseReasons}
                drinks={allDrinksForLog}
                pendingEventId={pendingPour?.eventId ?? null}
                inSheet
              />
            </div>
          </div>
        </div>
      )}

      {/* app/stand-in-drink: pick who drinks, either for the current person
          (salo) or as an extra shot while their turn waits. */}
      {standInPicker && current && !pendingPour && (
        <StandInPicker
          kind={standInPicker}
          participants={participants}
          current={current}
          pausedIds={pausedIds}
          onPick={handlePickStandIn}
          onClose={() => setStandInPicker(null)}
        />
      )}

      {/* app/drink-outcome: Tapon confirm. Same dialog shape as History's
          delete confirm. Rendered only while a pour is still pending, so an
          Undo that clears the pending pour also closes it. */}
      {confirmingTapon && pendingPour && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setConfirmingTapon(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="tapon-confirm-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
          >
            <h2 id="tapon-confirm-title" className="font-display text-base font-semibold text-paper">
              Mark this drink as tapon?
            </h2>
            <p className="text-sm text-paper-dim">
              <span className="text-paper">{pendingPour.participant.name}</span>'s{' '}
              {pendingPour.ml} mL
              {pendingPour.drinkName ? ` of ${pendingPour.drinkName}` : ''} will be logged as
              thrown out, not drunk. It shows up in their stats and in History.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmingTapon(false)}
                className="flex-1 rounded-xl px-3 py-2 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleOutcome('tapon')}
                className="flex-1 rounded-xl bg-maroon px-3 py-2 text-sm font-semibold text-on-maroon transition active:scale-95"
              >
                Tapon
              </button>
            </div>
          </div>
        </div>
      )}

      {/* app/no-cup-dialog: the device refused a pour, no cup on the scale. */}
      {noCup && !isPouring && !pendingPour && (
        <NoCupDialog
          name={noCup.drinker?.name}
          ml={pourMlRef.current}
          cupReady={deviceLink.status === 'CUP_DETECTED'}
          onCancel={() => setNoCup(null)}
          onPour={() => {
            const { drinker, kind } = noCup
            setNoCup(null)
            startPour(drinker, kind)
          }}
        />
      )}

      {/* app/pass-confirm: same dialog shape as the Tapon confirm. */}
      {confirmingPass && current && !pendingPour && (
        <PassConfirmDialog
          name={current.name}
          nextName={nextActiveName()}
          streak={currentPassStreak}
          passLimit={passLimit}
          onCancel={() => setConfirmingPass(false)}
          onConfirm={() => {
            setConfirmingPass(false)
            onPass()
          }}
        />
      )}
    </div>
  )
}

function PassConfirmDialog({ name, nextName, streak, passLimit, onCancel, onConfirm }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])
  const willHitLimit = passLimit != null && streak + 1 >= passLimit

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pass-confirm-title"
        aria-describedby="pass-confirm-desc"
        onClick={(e) => e.stopPropagation()}
        className="sheet-up w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
      >
        <h2 id="pass-confirm-title" className="font-display text-lg font-semibold text-paper">
          Pass {name}’s turn?
        </h2>
        <p id="pass-confirm-desc" className="text-sm text-paper-dim">
          {name} skips this drink
          {nextName && nextName !== name ? (
            <>
              {' '}
              and it’s <span className="text-paper">{nextName}</span>’s turn next.
            </>
          ) : (
            '.'
          )}
        </p>
        {streak > 0 && (
          <p className={`text-sm ${willHitLimit ? 'text-maroon-dim' : 'text-paper-dim'}`}>
            {name} has already passed {streak}× in a row
            {willHitLimit ? `, this reaches the house rule limit (${passLimit}).` : '.'}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-3 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
          >
            Cancel
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className="rounded-xl bg-ember px-3 py-3 text-sm font-semibold text-on-ember transition active:scale-95"
          >
            Pass
          </button>
        </div>
      </div>
    </div>
  )
}
