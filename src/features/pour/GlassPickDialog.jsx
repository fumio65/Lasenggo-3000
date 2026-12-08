import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CUP_SIZES, presetsFor } from './portions'
import { CupGauge, MiniCup } from './CupGauge'

const CUSTOM_MIN = 20
const CUSTOM_MAX = 500
const CUSTOM_STEP = 5

const PORTIONS = [
  { id: 'light', label: 'Light', short: 'L' },
  { id: 'standard', label: 'Standard', short: 'S' },
  { id: 'heavy', label: 'Heavy', short: 'H' },
]

/**
 * app/glass-check: the last step of Start session. The glass decides how
 * many mL each pour is, so a wrong one (e.g. Double shot portions into a
 * shot glass) means a spill. The group sees the glass drawn, with its
 * Light / Standard / Heavy levels marked; tapping a portion fills the cup
 * to it, so "Heavy goes to the brim" is visible before anything is poured.
 * The portion tapped there is also where the session starts (Standard
 * unless changed), so Who's joining has no separate glass/portion picker.
 * Glasses are a 3-column grid plus Custom, a size set with a slider and
 * − / + (no keyboard, which used to cover the dialog). Start begins the
 * session with the chosen glass. The glass in use (Shot glass unless
 * changed on Who's joining) is preselected, so the usual case is one tap.
 * Sized to fit a ~700px phone screen; the middle scrolls if it can't.
 */
export function GlassPickDialog({ settings, onPick, onCancel }) {
  const named = CUP_SIZES.drink
  const startNamed = named.some((g) => g.ml === settings.cupMl)
  const [selectedMl, setSelectedMl] = useState(settings.cupMl)
  const [customOpen, setCustomOpen] = useState(!startNamed)
  const [customMl, setCustomMl] = useState(startNamed ? 100 : settings.cupMl)
  const [previewId, setPreviewId] = useState('standard')

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const cupMl = customOpen ? customMl : selectedMl
  const glass = named.find((g) => g.ml === cupMl)
  const presets = presetsFor(settings, 'drink', cupMl)
  const glassName = customOpen ? 'Custom glass' : (glass?.label ?? 'Your glass')
  const marks = PORTIONS.map((p) => ({ id: p.id, short: p.short, ml: presets[p.id], active: p.id === previewId }))
  const previewMl = presets[previewId]

  function setCustom(ml) {
    setCustomMl(Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, Math.round(ml / CUSTOM_STEP) * CUSTOM_STEP)))
  }

  const card = (selected) =>
    `flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1.5 py-2 ring-1 transition active:scale-95 ${
      selected ? 'bg-ember/10 ring-2 ring-ember' : 'bg-ink ring-smoke-light hover:ring-ember/50'
    }`

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 p-3 backdrop-blur-sm sm:items-center" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="glass-pick-title"
        onClick={(e) => e.stopPropagation()}
        className="sheet-up flex max-h-[92vh] w-full max-w-md flex-col rounded-3xl bg-smoke shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="px-5 pt-4 pb-2">
          <h2 id="glass-pick-title" className="font-display text-lg font-semibold text-paper">
            Which glass tonight?
          </h2>
          <p className="text-xs text-paper-dim">It sets how much each pour is.</p>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-2">
          {/* Live preview: the glass, its L / S / H levels, filled to the
              portion picked below it. */}
          <div className="space-y-2 rounded-2xl bg-ink/60 px-3 py-2 ring-1 ring-smoke-light">
            <div className="flex items-center gap-3">
              <CupGauge
                ml={previewMl}
                cupMl={cupMl}
                marks={marks}
                heightClass="h-28"
                label={`${glassName}, ${cupMl} mL. ${PORTIONS.find((p) => p.id === previewId).label} fills it to ${previewMl} mL.`}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-base font-semibold text-paper">{glassName}</p>
                <p className="text-xs text-paper-dim">
                  {cupMl} mL{glass?.hint ? ` · ${glass.hint}` : ''}
                </p>
                <p className="mt-2 text-[11px] leading-snug text-paper-dim">
                  The session starts on the highlighted portion. Tap one to see how full it gets.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Starting portion">
              {PORTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreviewId(p.id)}
                  aria-pressed={p.id === previewId}
                  className={`min-w-0 rounded-xl px-1 py-1.5 transition active:scale-95 ${
                    p.id === previewId ? 'bg-ember text-on-ember' : 'bg-smoke text-paper ring-1 ring-smoke-light'
                  }`}
                >
                  <span className="block text-[11px] font-medium opacity-80">{p.label}</span>
                  <span className="block font-display text-base font-semibold tabular-nums">
                    {presets[p.id]}
                    <span className="ml-0.5 text-[10px] font-medium opacity-70">mL</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Glasses + Custom. */}
          <div className="grid grid-cols-3 gap-2">
            {named.map((g) => {
              const selected = !customOpen && g.ml === selectedMl
              return (
                <button
                  key={g.ml}
                  type="button"
                  onClick={() => {
                    setCustomOpen(false)
                    setSelectedMl(g.ml)
                  }}
                  aria-pressed={selected}
                  className={card(selected)}
                >
                  <MiniCup cupMl={g.ml} className="h-8 w-8 text-ember" />
                  <span className="w-full truncate text-center text-xs font-semibold text-paper">{g.label}</span>
                  <span className="text-[10px] tabular-nums text-paper-dim">{g.ml} mL</span>
                </button>
              )
            })}
            <button type="button" onClick={() => setCustomOpen(true)} aria-pressed={customOpen} className={card(customOpen)}>
              <span className="flex h-8 w-8 items-center justify-center text-ember">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-6 w-6" aria-hidden="true">
                  <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                  <circle cx="16" cy="7" r="2" />
                  <circle cx="10" cy="17" r="2" />
                </svg>
              </span>
              <span className="text-xs font-semibold text-paper">Custom</span>
              <span className="text-[10px] tabular-nums text-paper-dim">{customOpen ? `${customMl} mL` : 'any size'}</span>
            </button>
          </div>

          {/* Custom size: slider + − / +, no keyboard. */}
          {customOpen && (
            <div className="space-y-1.5 rounded-2xl bg-ink/60 px-3 py-2 ring-1 ring-smoke-light">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustom(customMl - CUSTOM_STEP)}
                  aria-label="5 mL smaller"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-smoke text-lg font-semibold text-paper ring-1 ring-smoke-light active:scale-95"
                >
                  −
                </button>
                <input
                  type="range"
                  min={CUSTOM_MIN}
                  max={CUSTOM_MAX}
                  step={CUSTOM_STEP}
                  value={customMl}
                  onChange={(e) => setCustom(Number(e.target.value))}
                  aria-label="Glass size in mL"
                  className="min-w-0 flex-1 accent-[var(--color-ember)]"
                />
                <button
                  type="button"
                  onClick={() => setCustom(customMl + CUSTOM_STEP)}
                  aria-label="5 mL bigger"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-smoke text-lg font-semibold text-paper ring-1 ring-smoke-light active:scale-95"
                >
                  +
                </button>
              </div>
              <p className="text-center text-[11px] text-paper-dim">
                Portions start at ⅓ · 60% · 85% full. Fine-tune them later with the cup button.
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-[auto_1fr] gap-2 px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-paper-dim ring-1 ring-smoke-light transition hover:text-paper active:scale-95"
          >
            Cancel
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => onPick(cupMl, previewId)}
            className="min-w-0 rounded-xl bg-ember px-4 py-2 text-on-ember transition active:scale-95"
          >
            <span className="block font-display text-base font-semibold leading-tight">Start session</span>
            <span className="block truncate text-xs opacity-85">
              {glassName} · {PORTIONS.find((p) => p.id === previewId).label} {previewMl} mL
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
