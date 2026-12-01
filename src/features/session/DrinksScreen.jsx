import { useEffect, useState } from 'react'
import { BackIcon } from '../../shared/components/BackIcon'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { deleteSavedDrinks, getSavedDrinks, updateSavedDrink } from '../storage/savedDrinkQueries'
import { formatVolumeMl } from '../pour/volumeUnits'
import { DrinkDetail } from './DrinkDetail'

/**
 * app/saved-drinks: the saved drinks list (the drinks counterpart of
 * PeopleScreen). No "Add" button on purpose: drinks join the list on their
 * own whenever one is logged at Start Session or mid-session. This screen
 * is for tidying up: fixing a typo or a wrong size, or removing one nobody
 * buys anymore. Edits only change future picks; past sessions keep the
 * name and size they were logged with.
 *
 * app/drink-profile: tapping a drink opens its profile (DrinkDetail:
 * stats, Who loves it, sizes, report, chart, sessions), and editing the
 * name / size lives there now. Which drink is open is owned by App
 * (`openDrinkId`), so a session or person opened from it can come Back.
 */
export function DrinksScreen({ onBack, openDrinkId = null, onOpenDrink, onOpenSession, onOpenPerson }) {
  const [drinks, setDrinks] = useState([])
  const [loading, setLoading] = useState(true)
  // app/drinks-bulk-delete: the confirm dialog takes a list, so it serves
  // both the single ✕ and "Remove N selected" (same as PeopleScreen).
  const [confirmDrinks, setConfirmDrinks] = useState(null)
  const [deleting, setDeleting] = useState(false)
  // app/drinks-bulk-delete: Select mode, same as the People screen: rows
  // become checkboxes, Select all above the list, a pinned Remove bar.
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const allSelected = drinks.length > 0 && selectedIds.size === drinks.length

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
    setSelectedIds(allSelected ? new Set() : new Set(drinks.map((d) => d.id)))
  }

  useEffect(() => {
    getSavedDrinks()
      .then(setDrinks)
      .catch((err) => console.error('Failed to load saved drinks', err))
      .finally(() => setLoading(false))
  }, [])

  // Returns true when saved, so the profile's edit form knows to close.
  async function handleSave(id, name, volumeMl) {
    try {
      await updateSavedDrink(id, name, volumeMl)
      setDrinks((prev) => prev.map((d) => (d.id === id ? { ...d, name, volume_ml: volumeMl } : d)))
      return true
    } catch (err) {
      console.error('Failed to update saved drink', err)
      return false
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDrinks?.length) return
    const ids = confirmDrinks.map((d) => d.id)
    setDeleting(true)
    try {
      await deleteSavedDrinks(ids)
      const removed = new Set(ids)
      setDrinks((prev) => prev.filter((d) => !removed.has(d.id)))
      setConfirmDrinks(null)
      if (selecting) stopSelecting()
    } catch (err) {
      console.error('Failed to delete saved drinks', err)
    } finally {
      setDeleting(false)
    }
  }

  const selectedDrinks = drinks.filter((d) => selectedIds.has(d.id))
  const drinkLabel = (d) => (d.volume_ml != null ? `${d.name} (${formatVolumeMl(d.volume_ml)})` : d.name)

  const openDrink = openDrinkId ? drinks.find((d) => d.id === openDrinkId) : null
  if (openDrink) {
    return (
      <DrinkDetail
        key={openDrink.id}
        drink={openDrink}
        onBack={() => onOpenDrink(null)}
        onSave={(name, volumeMl) => handleSave(openDrink.id, name, volumeMl)}
        onOpenSession={(sessionId) => onOpenSession(openDrink.id, sessionId)}
        onOpenPerson={(personId) => onOpenPerson(openDrink.id, personId)}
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
            <h1 className="font-display text-2xl font-semibold tracking-tight">Drinks</h1>
            {drinks.length > 0 && (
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
            Drinks you've poured before. Tap one to see who loves it and how it's poured, or remove
            one you don't buy anymore. New drinks join this list on their own when you log them.
          </p>
        </header>

        {loading ? (
          <ul className="space-y-2" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-12 animate-pulse rounded-xl bg-smoke" />
            ))}
          </ul>
        ) : drinks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-smoke-light px-4 py-8 text-center text-sm text-paper-dim">
            <GlassIcon className="mx-auto mb-2 h-5 w-5 opacity-40" />
            No drinks yet. Drinks you add to a session show up here automatically.
          </div>
        ) : (
          <div className="space-y-2">
            {selecting && (
              <div className="flex items-center justify-between px-1">
                <span className="text-sm text-paper-dim" aria-live="polite">
                  {selectedIds.size === 0 ? 'Tap drinks to select them' : `${selectedIds.size} selected`}
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="rounded-full px-3 py-1 text-sm font-semibold text-ember transition hover:bg-ember/10 active:scale-95"
                >
                  {allSelected ? 'Deselect all' : `Select all (${drinks.length})`}
                </button>
              </div>
            )}
            <ul className="space-y-2">
              {drinks.map((drink) =>
                selecting ? (
                  <li key={drink.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={selectedIds.has(drink.id)}
                      onClick={() => toggleSelected(drink.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition active:scale-[0.99] ${
                        selectedIds.has(drink.id) ? 'bg-maroon/10 ring-maroon/40' : 'bg-smoke ring-smoke-light'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 transition ${
                          selectedIds.has(drink.id) ? 'bg-maroon text-on-maroon ring-maroon' : 'bg-ink ring-smoke-light'
                        }`}
                      >
                        {selectedIds.has(drink.id) && (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                            <path d="m5 12 5 5 9-10" />
                          </svg>
                        )}
                      </span>
                      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3 text-sm text-paper">
                        <span className="min-w-0 break-words">{drink.name}</span>
                        {drink.volume_ml != null && (
                          <span className="shrink-0 text-xs tabular-nums text-paper-dim">
                            {formatVolumeMl(drink.volume_ml)}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ) : (
                  <li
                    key={drink.id}
                    className="flex items-center gap-2 rounded-xl bg-smoke px-3 py-2.5 ring-1 ring-smoke-light"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDrink(drink.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left text-sm text-paper transition hover:text-ember"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">{drink.name}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        {drink.volume_ml != null && (
                          <span className="text-xs tabular-nums text-paper-dim">{formatVolumeMl(drink.volume_ml)}</span>
                        )}
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-paper-dim" aria-hidden="true">
                          <path d="m9 6 6 6-6 6" />
                        </svg>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDrinks([drink])}
                      aria-label={`Remove ${drink.name} from saved drinks`}
                      className="shrink-0 rounded-lg px-2.5 py-1.5 text-maroon-dim transition hover:bg-maroon/20 active:scale-90"
                    >
                      ✕
                    </button>
                  </li>
                ),
              )}
            </ul>
          </div>
        )}

        {/* app/drinks-bulk-delete: Remove bar, pinned so it's reachable
            however long the list is. */}
        {selecting && (
          <div className="sticky bottom-0 -mx-6 bg-linear-to-t from-ink from-70% to-transparent px-6 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setConfirmDrinks(selectedDrinks)}
              disabled={selectedIds.size === 0}
              className="w-full rounded-xl bg-maroon px-4 py-3 text-sm font-semibold text-on-maroon transition active:scale-95 disabled:opacity-40"
            >
              {selectedIds.size === 0
                ? 'Remove'
                : allSelected
                  ? `Remove all drinks (${selectedIds.size})`
                  : `Remove ${selectedIds.size} ${selectedIds.size === 1 ? 'drink' : 'drinks'}`}
            </button>
          </div>
        )}
      </div>

      {confirmDrinks && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => !deleting && setConfirmDrinks(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-drink-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
          >
            <h2 id="remove-drink-title" className="font-display text-base font-semibold text-paper">
              {confirmDrinks.length === 1
                ? 'Remove this drink?'
                : confirmDrinks.length === drinks.length
                  ? `Remove all ${confirmDrinks.length} drinks?`
                  : `Remove ${confirmDrinks.length} drinks?`}
            </h2>
            <p className="text-sm text-paper-dim">
              Removes{' '}
              <span className="text-paper">
                {confirmDrinks.length <= 3
                  ? confirmDrinks.map(drinkLabel).join(', ')
                  : `${confirmDrinks.slice(0, 2).map(drinkLabel).join(', ')} and ${confirmDrinks.length - 2} others`}
              </span>{' '}
              from your saved drinks. Past sessions keep their own record of{' '}
              {confirmDrinks.length === 1 ? 'it' : 'them'}.{' '}
              {confirmDrinks.length === 1 ? 'It comes' : 'They come'} back the next time you log{' '}
              {confirmDrinks.length === 1 ? 'it' : 'them'}.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDrinks(null)}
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
