import { useEffect, useState } from 'react'
import { PICKABLE_VOLUMES } from './usePourVolume'
import { CUP_SIZES, DEFAULT_PORTIONS, MAX_ML, MIN_ML, clampMl, glassFor, presetsFor } from './portions'
import { CupGauge, MiniCup } from './CupGauge'
import { Stepper } from '../../shared/components/Stepper'

/**
 * app/custom-portions: the glass + portion editor.
 *
 * app/portion-editor-v2 (rebuilt after the user found it hard to use):
 * - All three portions are on screen at once, each a row with − / +
 *   (hold to repeat). The old editor showed one at a time, and its
 *   Light / Standard / Heavy buttons both chose what to pour and what to
 *   edit, so adjusting Heavy also switched the pour to Heavy.
 * - Editing a size never changes what's poured; that's picked with the
 *   portion buttons on the session screen. The row being poured is tagged.
 * - No keyboard and no hidden gestures: the old drag-in-the-cup, slider
 *   and typed field are replaced by steppers. Each row has its own small
 *   cup filled to that portion, so the three compare at a glance.
 * - A custom glass size uses the same stepper (was a typed number).
 * - Header and Done stay put; only the middle scrolls, so nothing is cut
 *   off on a short phone.
 * Changes save as they're made (per phone, portions.js).
 */

const CUSTOM_GLASS_MIN = 20

function fullness(ml, cupMl) {
  if (ml > cupMl) return { text: `${ml - cupMl} mL over the brim`, over: true }
  const pct = Math.round((ml / cupMl) * 100)
  return { text: pct >= 95 ? 'To the brim' : `${pct}% full`, over: false }
}

export function PortionSheet({ kind = 'drink', settings, selectedId, onChangeSettings, onClose }) {
  const cupMl = settings.cupMl
  const presets = presetsFor(settings, kind)
  const glass = glassFor(kind, cupMl)
  const [customOpen, setCustomOpen] = useState(!glass)
  const title = kind === 'chaser' ? 'Chaser glass & portions' : 'Glass & portions'
  const step = cupMl <= 60 ? 5 : 10
  const glassName = glass ? glass.label : 'Custom glass'
  const changedForGlass = settings.cups?.[cupMl] != null

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function pickGlass(size) {
    setCustomOpen(false)
    onChangeSettings({ ...settings, cupMl: size })
  }

  function openCustom() {
    setCustomOpen(true)
    // Start from the current glass size, so nothing jumps.
  }

  function setCustomCup(ml) {
    onChangeSettings({ ...settings, cupMl: clampMl(ml) })
  }

  function setPortion(id, value) {
    onChangeSettings({
      ...settings,
      cups: { ...settings.cups, [cupMl]: { ...presets, [id]: clampMl(value) } },
    })
  }

  function resetGlass() {
    const rest = { ...(settings.cups ?? {}) }
    delete rest[cupMl]
    onChangeSettings({ ...settings, cups: rest })
  }

  function resetAll() {
    onChangeSettings({ ...DEFAULT_PORTIONS[kind], cups: {} })
    setCustomOpen(false)
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="portion-sheet-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col rounded-3xl bg-smoke shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0">
            <h2 id="portion-sheet-title" className="font-display text-lg font-semibold text-paper">
              {title}
            </h2>
            <p className="text-xs text-paper-dim">Saved on this phone as you change them.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-paper-dim transition hover:bg-smoke-light hover:text-paper"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-4 no-scrollbar">
          {/* Glass */}
          <section className="space-y-2">
            <p className="px-1 text-xs font-semibold uppercase tracking-wider text-paper-dim">Glass</p>
            <div className="grid grid-cols-3 gap-2">
              {CUP_SIZES[kind].map((c) => {
                const active = !customOpen && c.ml === cupMl
                return (
                  <button
                    key={c.ml}
                    type="button"
                    onClick={() => pickGlass(c.ml)}
                    aria-pressed={active}
                    className={`flex min-w-0 flex-col items-center rounded-2xl px-1 pb-2 pt-1.5 text-center transition active:scale-95 ${
                      active ? 'bg-ember/10 text-ember ring-2 ring-ember' : 'bg-ink text-paper-dim ring-1 ring-smoke-light hover:text-paper'
                    }`}
                  >
                    <MiniCup cupMl={c.ml} className="h-8 w-8" />
                    <span className="mt-0.5 w-full truncate text-xs font-semibold leading-tight text-paper">{c.label}</span>
                    <span className="text-[11px] tabular-nums">{c.ml} mL</span>
                  </button>
                )
              })}
              <button
                type="button"
                onClick={openCustom}
                aria-pressed={customOpen}
                className={`flex min-w-0 flex-col items-center justify-center rounded-2xl px-1 pb-2 pt-1.5 text-center transition active:scale-95 ${
                  customOpen ? 'bg-ember/10 text-ember ring-2 ring-ember' : 'bg-ink text-paper-dim ring-1 ring-smoke-light hover:text-paper'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center text-2xl font-light">+</span>
                <span className="text-xs font-semibold text-paper">Custom</span>
                <span className="text-[11px] tabular-nums">{customOpen ? `${cupMl} mL` : 'any size'}</span>
              </button>
            </div>
            {customOpen && (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink px-3 py-2.5 ring-1 ring-smoke-light">
                <span className="text-sm text-paper-dim">Glass holds</span>
                <Stepper
                  value={cupMl}
                  onChange={setCustomCup}
                  step={5}
                  min={CUSTOM_GLASS_MIN}
                  max={MAX_ML}
                  label="Custom glass size"
                />
              </div>
            )}
          </section>

          {/* Portions for this glass */}
          <section className="space-y-2">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-wider text-paper-dim">
                Portions <span className="font-normal normal-case tracking-normal">· {glassName}, {cupMl} mL</span>
              </p>
              {changedForGlass && (
                <button
                  type="button"
                  onClick={resetGlass}
                  className="shrink-0 text-xs font-medium text-paper-dim underline-offset-2 transition hover:text-paper hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            {/* One line per portion: a cup filled to that level, how full
                it is, and − / +. All three visible at once to compare. */}
            <ul className="divide-y divide-smoke-light overflow-hidden rounded-2xl bg-ink ring-1 ring-smoke-light">
              {PICKABLE_VOLUMES.map((v) => {
                const value = presets[v.id]
                const f = fullness(value, cupMl)
                return (
                  <li key={v.id} className="flex items-center gap-2 py-2 pl-1.5 pr-2">
                    <CupGauge ml={value} cupMl={cupMl} heightClass="h-12" label={`${v.label}: ${f.text}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-paper">{v.label}</span>
                      <span className={`block truncate text-[11px] ${f.over ? 'font-semibold text-maroon' : 'text-paper-dim'}`}>
                        {v.id === selectedId && <span className="font-semibold text-ember">Pouring · </span>}
                        {v.id === selectedId && !f.over ? f.text.replace(' full', '') : f.text}
                      </span>
                    </span>
                    <Stepper
                      value={value}
                      onChange={(n) => setPortion(v.id, n)}
                      step={step}
                      min={MIN_ML}
                      max={MAX_ML}
                      label={`${v.label} portion`}
                    />
                  </li>
                )
              })}
            </ul>
            <p className="px-1 text-[11px] text-paper-dim/80">Hold − or + to change faster.</p>
          </section>
        </div>

        <div className="flex items-center gap-2 border-t border-smoke-light px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={resetAll}
            className="shrink-0 rounded-xl px-3 py-3 text-xs font-medium text-paper-dim transition hover:text-paper"
          >
            Reset all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-w-0 flex-1 rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
