import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * app/portion-editor-v2: − value + control for sizes set on a phone, with
 * no keyboard (which covered the dialog). One tap = one step; holding a
 * button repeats after a short pause, so 30 → 210 mL doesn't take 18 taps.
 * Keyboard users press Enter / Space on the buttons (one step each).
 *
 * The buttons stay focusable at the limits (aria-disabled, dimmed) rather
 * than `disabled`, so a held press that reaches the limit still gets its
 * pointerup and stops repeating.
 */
function useHoldRepeat(fn) {
  const fnRef = useRef(fn)
  useLayoutEffect(() => {
    fnRef.current = fn
  })
  const timer = useRef(null)

  function stop() {
    clearTimeout(timer.current)
    clearInterval(timer.current)
    timer.current = null
  }

  useEffect(() => stop, [])

  return {
    onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      stop()
      fnRef.current()
      timer.current = setTimeout(() => {
        timer.current = setInterval(() => fnRef.current(), 70)
      }, 400)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    // Keyboard activation (a pointer press already stepped on pointerdown).
    onClick(e) {
      if (e.detail === 0) fnRef.current()
    },
    onContextMenu: (e) => e.preventDefault(),
  }
}

export function Stepper({ value, onChange, step = 5, min = 0, max = Infinity, unit = 'mL', label, size = 'md' }) {
  // The repeat runs between renders, so it reads the latest value here.
  const valueRef = useRef(value)
  useLayoutEffect(() => {
    valueRef.current = value
  })
  const clamp = (n) => Math.min(max, Math.max(min, n))
  const down = useHoldRepeat(() => onChange(clamp(valueRef.current - step)))
  const up = useHoldRepeat(() => onChange(clamp(valueRef.current + step)))

  const atMin = value <= min
  const atMax = value >= max
  const btn = size === 'lg' ? 'h-11 w-11 text-xl' : 'h-9 w-9 text-lg'
  const num = size === 'lg' ? 'min-w-[4.5rem] text-2xl' : 'min-w-[3.25rem] text-lg'

  const button = (props, disabled, aria, glyph) => (
    <button
      type="button"
      {...props}
      aria-label={aria}
      aria-disabled={disabled}
      className={`flex shrink-0 touch-none select-none items-center justify-center rounded-full bg-smoke font-semibold text-paper ring-1 ring-smoke-light transition active:scale-90 ${btn} ${
        disabled ? 'opacity-30' : 'hover:bg-smoke-light'
      }`}
    >
      {glyph}
    </button>
  )

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label}>
      {button(down, atMin, `${step} ${unit} less`, '−')}
      <span
        aria-live="polite"
        className={`text-center font-display font-semibold tabular-nums leading-none text-paper ${num}`}
      >
        {value}
        <span className="ml-0.5 text-[11px] font-medium text-paper-dim">{unit}</span>
      </span>
      {button(up, atMax, `${step} ${unit} more`, '+')}
    </div>
  )
}
