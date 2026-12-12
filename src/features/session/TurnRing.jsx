/**
 * The visual signature of the active session screen: participants arranged
 * as a ring, the current turn glowing at the position it's reached — the
 * ring *is* the turn order, not decoration around it. Advancing the turn
 * (Pass/Pour) animates the glow handing off to the next dot rather than
 * jumping, echoing the physical ritual of passing a drink around a circle.
 */
import { useEffect, useState } from 'react'

// app/one-screen-controls: the sticky bar now holds portions, Pass/Pour and
// the Drink for them / Extra shot / Undo row, so on a short phone screen the
// ring shrinks a little to keep everything on one screen.
function useRingSize() {
  const pick = () => {
    const h = typeof window !== 'undefined' ? window.innerHeight : 900
    return h < 700 ? 160 : h < 820 ? 184 : 224
  }
  const [size, setSize] = useState(pick)
  useEffect(() => {
    const onResize = () => setSize(pick())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

// The longest word decides how small the name has to go (a long single
// word can't wrap), and the whole length decides it too (more words means
// more lines).
function nameSize(name, ringSize) {
  const longestWord = Math.max(0, ...name.split(/\s+/).map((w) => w.length))
  const small = ringSize < 200
  if (name.length > 18 || longestWord > 9) return small ? 'line-clamp-3 text-base' : 'line-clamp-3 text-xl'
  if (name.length > 11 || longestWord > 7) return small ? 'line-clamp-2 text-xl' : 'line-clamp-2 text-2xl'
  return small ? 'line-clamp-2 text-2xl' : 'line-clamp-2 text-3xl'
}

export function TurnRing({ participants, currentIndex, current, pausedIds }) {
  const size = useRingSize() // px
  const radius = size / 2 - 14
  const center = size / 2

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div className="absolute inset-0 rounded-full border border-smoke-light" />

      {participants.map((p, i) => {
        const angle = (360 / participants.length) * i - 90
        const x = center + Math.cos((angle * Math.PI) / 180) * radius
        const y = center + Math.sin((angle * Math.PI) / 180) * radius
        const isCurrent = i === currentIndex
        const isPaused = pausedIds?.has(p.id)

        return (
          <span
            key={p.id}
            aria-hidden="true"
            style={{ left: x, top: y }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            <span
              className={`block rounded-full transition-all duration-500 ease-out ${
                isCurrent
                  ? 'h-4 w-4 bg-ember shadow-[0_0_18px_5px_color-mix(in_srgb,var(--color-ember)_55%,transparent)]'
                  : isPaused
                    ? 'h-2 w-2 bg-smoke-light opacity-35'
                    : 'h-2 w-2 bg-smoke-light'
              }`}
            />
          </span>
        )
      })}

      {/* Long names step down a size (three lines for the longest), so they stay
          inside the ring instead of spilling over the dots. */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-7 text-center">
        <p className="text-xs text-paper-dim">Current turn</p>
        <h1
          title={current?.name}
          className={`font-display font-semibold leading-tight tracking-tight break-words text-paper ${nameSize(
            current?.name ?? '',
            size,
          )}`}
        >
          {current?.name ?? '—'}
        </h1>
      </div>
    </div>
  )
}
