/**
 * app/stand-in-drink: "Drink for them" (kind 'salo') / "Extra shot" (kind
 * 'extra') picker — who drinks, either for the current person or as an
 * extra shot while their turn waits. Same dialog shape as the Tapon
 * confirm on the session screen.
 *
 * app/stand-in-list-all: lists everyone in turn order. The person whose
 * turn it is and paused people can't be picked, but stay visible with the
 * reason, so nobody looks missing. The list grows to fit the screen and
 * only scrolls past that.
 */
export function StandInPicker({ kind, participants, current, pausedIds, onPick, onClose }) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stand-in-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col gap-3 rounded-2xl bg-smoke p-5 ring-1 ring-smoke-light"
      >
        <div className="space-y-1">
          <h2 id="stand-in-title" className="font-display text-base font-semibold text-paper">
            {kind === 'salo' ? `Who's drinking for ${current.name}?` : 'Who wants an extra shot?'}
          </h2>
          <p className="text-sm text-paper-dim">
            {kind === 'salo'
              ? `Counts as a pass for ${current.name}. The turn moves on after.`
              : `${current.name}'s turn waits until they're done.`}
          </p>
        </div>
        <div className="-mx-1 grid min-h-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-2 overflow-y-auto p-1">
          {participants.map((p) => {
            const isTurnOwner = p.id === current.id
            const isPaused = pausedIds.has(p.id)
            const unavailable = isTurnOwner || isPaused
            return (
              <button
                key={p.id}
                type="button"
                disabled={unavailable}
                onClick={() => onPick(p)}
                className="min-w-0 rounded-xl bg-ink px-3 py-3 text-left ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-ink disabled:active:scale-100"
              >
                <span className="line-clamp-2 text-sm font-semibold leading-snug break-words text-paper">{p.name}</span>
                {unavailable && (
                  <span className="block text-[11px] text-paper-dim">{isTurnOwner ? 'Their turn' : 'Paused'}</span>
                )}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="w-full shrink-0 rounded-xl px-3 py-2 text-sm font-semibold text-paper ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
