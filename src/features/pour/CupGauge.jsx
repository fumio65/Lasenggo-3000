import { useRef } from 'react'

/**
 * app/custom-portions: a drawn cup that fills to the chosen portion, so
 * "30 mL" reads as "half a tagay glass" at a glance. The fill is the
 * portion's share of the cup size; preset levels are marked on the side.
 * Dragging (or tapping) inside the cup sets the level when `onChange` is
 * given. Over the brim, the cup shows full in the warning color.
 *
 * The cup's shape follows its size: up to 75 mL it's a shot / tagay glass
 * (short, thick base), above that a baso that gets taller with the size,
 * so a 30 mL shot and a 240 mL baso don't look like the same glass. The
 * fill is linear in height (the cups are only slightly tapered), which is
 * close enough for "how full will it be".
 */

const VIEW_W = 140 // room on the right for the L / S / H level labels
const CX = 58
const VIEW_H = 160
const FLOOR = 156 // outer bottom of every cup
const WALL = 3

export function cupShape(cupMl) {
  const isShot = cupMl <= 75
  const base = isShot ? 16 : 6
  const innerBottom = FLOOR - base
  // Taller for bigger cups, levelling off around a tall glass.
  const height = Math.round(48 + 92 * Math.min(1, Math.sqrt(cupMl / 350)))
  const innerTop = Math.max(innerBottom - height, 10)
  const topHalf = isShot ? 34 : 44
  const bottomHalf = isShot ? 27 : 33
  const cx = CX
  return { isShot, innerBottom, innerTop, topHalf, bottomHalf, cx }
}

export function CupGauge({ ml, cupMl, marks = [], onChange, step = 5, label, heightClass = 'h-44' }) {
  const svgRef = useRef(null)
  const dragging = useRef(false)
  const over = ml > cupMl
  const frac = cupMl > 0 ? Math.min(ml / cupMl, 1) : 0
  const { innerBottom, innerTop, topHalf, bottomHalf, cx } = cupShape(cupMl)
  const innerH = innerBottom - innerTop

  // Half-width of the inside at a given height (for the level marks).
  const halfAt = (y) => bottomHalf + ((innerBottom - y) / innerH) * (topHalf - bottomHalf)

  const outline = [
    `M${cx - topHalf - WALL} ${innerTop}`,
    `L${cx + topHalf + WALL} ${innerTop}`,
    `L${cx + bottomHalf + WALL} ${FLOOR - 4}`,
    `Q${cx + bottomHalf + WALL} ${FLOOR} ${cx + bottomHalf} ${FLOOR}`,
    `L${cx - bottomHalf} ${FLOOR}`,
    `Q${cx - bottomHalf - WALL} ${FLOOR} ${cx - bottomHalf - WALL} ${FLOOR - 4}`,
    'Z',
  ].join(' ')
  const inside = `M${cx - topHalf} ${innerTop + 2} L${cx + topHalf} ${innerTop + 2} L${cx + bottomHalf} ${innerBottom} L${cx - bottomHalf} ${innerBottom} Z`

  function setFromPointer(e) {
    const svg = svgRef.current
    if (!svg || !onChange) return
    const rect = svg.getBoundingClientRect()
    const y = ((e.clientY - rect.top) / rect.height) * VIEW_H
    const f = Math.min(Math.max((innerBottom - y) / innerH, 0), 1)
    const value = Math.max(step, Math.round((f * cupMl) / step) * step)
    onChange(value)
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role={onChange ? 'slider' : 'img'}
      aria-label={label ?? `${ml} mL in a ${cupMl} mL cup`}
      aria-valuemin={onChange ? step : undefined}
      aria-valuemax={onChange ? cupMl : undefined}
      aria-valuenow={onChange ? ml : undefined}
      className={`${heightClass} w-auto shrink-0 touch-none select-none ${onChange ? 'cursor-ns-resize' : ''}`}
      onPointerDown={(e) => {
        if (!onChange) return
        dragging.current = true
        e.currentTarget.setPointerCapture?.(e.pointerId)
        setFromPointer(e)
      }}
      onPointerMove={(e) => dragging.current && setFromPointer(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <defs>
        <clipPath id="cup-inside">
          <path d={inside} />
        </clipPath>
      </defs>
      {/* Liquid: a full-height block scaled from the bottom. */}
      <g clipPath="url(#cup-inside)">
        <rect x="0" y={innerTop} width={VIEW_W} height={innerH} className="fill-ink" />
        <rect
          x="0"
          y={innerTop}
          width={VIEW_W}
          height={innerH}
          className={`${over ? 'fill-maroon/70' : 'fill-ember/70'} transition-transform duration-200 ease-out`}
          style={{ transform: `scaleY(${frac})`, transformOrigin: 'bottom', transformBox: 'fill-box' }}
        />
      </g>
      {/* Preset levels: a tick through the glass's right wall with its
          letter beside it (L / S / H), so the marks read as levels. */}
      {marks
        .filter((m) => m.ml > 0 && m.ml <= cupMl)
        .map((m) => {
          const y = innerBottom - (m.ml / cupMl) * innerH
          const x = cx + halfAt(y)
          return (
            <g key={m.id} className={m.active ? 'text-ember' : 'text-paper-dim'}>
              <line x1={x - 6} x2={x + 7} y1={y} y2={y} stroke="currentColor" strokeWidth={m.active ? 2 : 1.25} />
              <text
                x={x + 10}
                y={y + 3.5}
                fill="currentColor"
                className={`text-[10px] ${m.active ? 'font-bold' : 'font-medium'}`}
              >
                {m.short}
              </text>
            </g>
          )
        })}
      <path d={outline} fill="none" className="stroke-paper-dim" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

/** app/custom-portions: a small outline of a glass, drawn to the same
 * shape rules as CupGauge, for the glass picker cards. */
export function MiniCup({ cupMl, className = 'h-9 w-9' }) {
  const { innerBottom, innerTop, topHalf, bottomHalf, cx } = cupShape(cupMl)
  const d = [
    `M${cx - topHalf - WALL} ${innerTop}`,
    `L${cx + topHalf + WALL} ${innerTop}`,
    `L${cx + bottomHalf + WALL} ${FLOOR}`,
    `L${cx - bottomHalf - WALL} ${FLOOR}`,
    'Z',
  ].join(' ')
  return (
    <svg viewBox={`${CX - 60} 0 120 ${VIEW_H}`} className={className} aria-hidden="true">
      <path d={`M${cx - bottomHalf} ${innerBottom} L${cx + bottomHalf} ${innerBottom}`} stroke="currentColor" strokeWidth="6" opacity="0.5" />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="9" strokeLinejoin="round" />
    </svg>
  )
}
