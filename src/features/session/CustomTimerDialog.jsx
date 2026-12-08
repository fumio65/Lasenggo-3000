import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { TimerIcon } from '../../shared/components/TimerIcon'

/**
 * app/drink-timer-dial: set a custom drink timer with a clock dial instead
 * of typing (typing raised the phone keyboard, which covered the card).
 * Works like Android's clock: tap the minutes or seconds in the big
 * read-out to pick which one the dial sets, then drag around the dial or
 * tap a number. Minutes snap to 1 (0–59), seconds to 5. Setting the
 * minutes moves on to the seconds by itself. Arrow keys work on the dial.
 *
 * Rendered into document.body (a portal): it's opened from inside the
 * session screen's timer dropdown, whose CSS transform would otherwise
 * trap a `fixed` overlay inside the dropdown.
 */
const SIZE = 260
const C = SIZE / 2
const LABEL_R = 100
const KNOB_R = 19

export function CustomTimerDialog({ initialSeconds = 180, onSet, onCancel }) {
  const [mins, setMins] = useState(Math.min(59, Math.floor(initialSeconds / 60)))
  const [secs, setSecs] = useState(Math.round((initialSeconds % 60) / 5) * 5 % 60)
  const [mode, setMode] = useState('min')
  const dragging = useRef(false)
  const svgRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const value = mode === 'min' ? mins : secs
  const step = mode === 'min' ? 1 : 5
  const setValue = mode === 'min' ? setMins : setSecs
  const total = mins * 60 + secs

  function valueFromPointer(e) {
    const rect = svgRef.current.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * SIZE - C
    const y = ((e.clientY - rect.top) / rect.height) * SIZE - C
    // Angle from 12 o'clock, clockwise, 0..360.
    const deg = (Math.atan2(x, -y) * 180) / Math.PI
    const angle = (deg + 360) % 360
    const raw = Math.round(angle / 6 / step) * step // 60 positions round the dial
    return raw % 60
  }

  function onPointerDown(e) {
    dragging.current = true
    svgRef.current.setPointerCapture?.(e.pointerId)
    setValue(valueFromPointer(e))
  }
  function onPointerMove(e) {
    if (dragging.current) setValue(valueFromPointer(e))
  }
  function onPointerUp() {
    if (!dragging.current) return
    dragging.current = false
    if (mode === 'min') setMode('sec')
  }
  function onKeyDown(e) {
    const delta = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step }[e.key]
    if (delta == null) return
    e.preventDefault()
    setValue((v) => (v + delta + 60) % 60)
  }

  const angle = (value / 60) * 2 * Math.PI
  const knobX = C + LABEL_R * Math.sin(angle)
  const knobY = C - LABEL_R * Math.cos(angle)
  const labels = Array.from({ length: 12 }, (_, i) => i * 5)
  const onLabel = value % 5 === 0

  const segment = (active) =>
    `rounded-xl px-2 transition ${active ? 'bg-ember/15 text-ember' : 'text-paper-dim hover:text-paper'}`

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-timer-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-center gap-2 text-paper-dim">
          <TimerIcon className="h-4 w-4" />
          <h2 id="custom-timer-title" className="text-sm font-semibold">
            Custom drink timer
          </h2>
        </div>

        {/* Big read-out: tap minutes or seconds to choose what the dial sets. */}
        <div className="flex items-baseline justify-center font-display text-5xl font-semibold tabular-nums">
          <button type="button" onClick={() => setMode('min')} className={segment(mode === 'min')} aria-pressed={mode === 'min'} aria-label={`${mins} minutes, tap to change`}>
            {String(mins).padStart(2, '0')}
          </button>
          <span className="px-0.5 text-paper-dim">:</span>
          <button type="button" onClick={() => setMode('sec')} className={segment(mode === 'sec')} aria-pressed={mode === 'sec'} aria-label={`${secs} seconds, tap to change`}>
            {String(secs).padStart(2, '0')}
          </button>
        </div>
        <p className="-mt-2 text-center text-xs text-paper-dim">
          {mode === 'min' ? 'Drag or tap to set the minutes' : 'Now the seconds'}
        </p>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="mx-auto block w-full max-w-[260px] cursor-pointer touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-ember rounded-full"
          role="slider"
          tabIndex={0}
          aria-label={mode === 'min' ? 'Minutes' : 'Seconds'}
          aria-valuemin={0}
          aria-valuemax={mode === 'min' ? 59 : 55}
          aria-valuenow={value}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        >
          <circle cx={C} cy={C} r={C - 4} className="fill-ink" />
          {/* Minute ticks between the labels (minutes mode only). */}
          {mode === 'min' &&
            Array.from({ length: 60 }, (_, i) => i)
              .filter((i) => i % 5 !== 0)
              .map((i) => {
                const a = (i / 60) * 2 * Math.PI
                return (
                  <circle key={i} cx={C + LABEL_R * Math.sin(a)} cy={C - LABEL_R * Math.cos(a)} r="1.5" className="fill-paper-dim/40" />
                )
              })}
          {/* Hand + knob */}
          <line x1={C} y1={C} x2={knobX} y2={knobY} className="stroke-ember" strokeWidth="2" />
          <circle cx={C} cy={C} r="4" className="fill-ember" />
          <circle cx={knobX} cy={knobY} r={KNOB_R} className="fill-ember" />
          {!onLabel && <circle cx={knobX} cy={knobY} r="3" className="fill-on-ember" />}
          {labels.map((n) => {
            const a = (n / 60) * 2 * Math.PI
            const selected = n === value
            return (
              <text
                key={n}
                x={C + LABEL_R * Math.sin(a)}
                y={C - LABEL_R * Math.cos(a)}
                textAnchor="middle"
                dominantBaseline="central"
                className={`pointer-events-none text-[15px] font-semibold ${selected ? 'fill-on-ember' : 'fill-paper'}`}
              >
                {String(n).padStart(2, '0')}
              </text>
            )
          })}
        </svg>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition active:scale-95"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSet(total)}
            disabled={total === 0}
            className="rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95 disabled:opacity-40"
          >
            Set {total > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : ''}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
