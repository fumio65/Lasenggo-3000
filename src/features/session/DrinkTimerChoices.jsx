import { useState } from 'react'
import { DRINK_TIMER_MAX, DRINK_TIMER_PRESETS, DEFAULT_DRINK_TIMER, formatDuration } from './drinkTimer'
import { CustomTimerDialog } from './CustomTimerDialog'

/**
 * app/drink-timer-default: the drink timer's choices, shared by Who's
 * joining (Session settings) and the session screen's timer menu:
 * 1 · 2 · 3 · 5 min, Custom, Off. Custom opens a clock dial
 * (app/drink-timer-dial) rather than number fields, so the phone's keyboard
 * never covers it. A custom value shows on its chip ("1:30").
 */
export function DrinkTimerChoices({ value, onChange }) {
  const isPreset = value == null || DRINK_TIMER_PRESETS.includes(value)
  const [dialOpen, setDialOpen] = useState(false)

  const chip = (selected) =>
    `rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition active:scale-95 ${
      selected ? 'bg-ember text-on-ember ring-ember' : 'text-paper-dim ring-smoke-light hover:bg-smoke-light hover:text-paper'
    }`

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {DRINK_TIMER_PRESETS.map((s) => (
          <button key={s} type="button" onClick={() => onChange(s)} className={chip(value === s)}>
            {formatDuration(s)}
          </button>
        ))}
        <button type="button" onClick={() => setDialOpen(true)} className={chip(!isPreset)}>
          {isPreset ? 'Custom' : formatDuration(value)}
        </button>
        <button type="button" onClick={() => onChange(null)} className={chip(value == null)}>
          Off
        </button>
      </div>
      {dialOpen && (
        <CustomTimerDialog
          initialSeconds={value ?? DEFAULT_DRINK_TIMER}
          onCancel={() => setDialOpen(false)}
          onSet={(seconds) => {
            setDialOpen(false)
            onChange(Math.min(seconds, DRINK_TIMER_MAX))
          }}
        />
      )}
    </>
  )
}
