/**
 * app/last-drink: the small status mark on the header's Log button.
 * Finished = green check, Tapon = red cross, drinking = pulsing accent dot,
 * left some = accent half dot, not confirmed = grey dot.
 */
export function LastDrinkMark({ status }) {
  if (status === 'finished' || status === 'tapon') {
    const finished = status === 'finished'
    return (
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
          finished ? 'bg-bamboo text-white' : 'bg-maroon text-on-maroon'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" className="h-2.5 w-2.5">
          {finished ? <path d="m5 12 5 5 9-10" /> : <path d="M7 7l10 10M17 7 7 17" />}
        </svg>
      </span>
    )
  }
  const dot = {
    drinking: 'animate-pulse bg-ember',
    partial: 'bg-ember/60',
    unconfirmed: 'bg-paper-dim/50',
  }[status] ?? 'bg-paper-dim/50'
  return (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true">
      <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
    </span>
  )
}
