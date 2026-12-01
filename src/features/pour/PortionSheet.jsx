import { useEffect, useState } from 'react'
import { POUR_VOLUMES, PICKABLE_VOLUMES } from './usePourVolume'
import { CUP_SIZES, DEFAULT_PORTIONS, MIN_ML, clampMl, glassFor, portionMl, presetsFor } from './portions'
import { CupGauge, MiniCup } from './CupGauge'

/**
 * app/custom-portions: the portion editor, in the order the decision is
 * made: 1. the glass (Filipino glass sizes, or Other to type one), then
 * 2. the portion for that glass (each glass has its own Light / Standard
 * / Heavy). Custom was dropped: with editable per-glass sizes it only
 * duplicated them and read as unclear. The cup underneath fills live and can be
 * dragged; the slider and mL field fine-tune it. Changes save as they're
 * made (per phone, portions.js), and the portion being edited becomes the
 * one poured.
 */

const STEP = 5
const SHORT = { light: 'L', standard: 'S', heavy: 'H' }

function fullnessText(ml, cupMl) {
  if (ml > cupMl) return `${ml - cupMl} mL over the brim`
  const f = ml / cupMl
  if (f >= 0.95) return 'Full to the brim'
  if (f >= 0.7) return 'Mostly full'
  if (f >= 0.45) return 'About half full'
  if (f >= 0.2) return 'About a quarter full'
  return 'Just a splash'
}

function StepLabel({ n, children, aside }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <p className="flex items-center gap-2 text-sm font-semibold text-paper">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ember/15 text-[11px] font-bold text-ember">
          {n}
        </span>
        {children}
      </p>
      {aside}
    </div>
  )
}

export function PortionSheet({ kind = 'drink', settings, selectedId, onSelect, onChangeSettings, onClose }) {
  const [editId, setEditId] = useState(selectedId === 'custom' ? 'standard' : selectedId)
  const cupMl = settings.cupMl
  const presets = presetsFor(settings, kind)
  const ml = portionMl(settings, kind, editId)
  const glass = glassFor(kind, cupMl)
  const [otherOpen, setOtherOpen] = useState(!glass)
  const [typedCup, setTypedCup] = useState(String(cupMl))
  const [typedMl, setTypedMl] = useState(String(ml))
  const title = kind === 'chaser' ? 'Chaser portions' : 'Drink portions'
  const editLabel = POUR_VOLUMES.find((v) => v.id === editId)?.label

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Keep the typed field in step with drags, slider and glass changes.
  useEffect(() => setTypedMl(String(ml)), [ml])

  function pickPortion(id) {
    setEditId(id)
    onSelect(id)
  }

  function pickGlass(size) {
    setOtherOpen(false)
    setTypedCup(String(size))
    onChangeSettings({ ...settings, cupMl: size })
  }

  function setOtherCup(value) {
    const next = clampMl(value)
    setTypedCup(String(next))
    onChangeSettings({ ...settings, cupMl: next })
  }

  function setMl(value) {
    const next = clampMl(value)
    onChangeSettings({ ...settings, cups: { ...settings.cups, [cupMl]: { ...presets, [editId]: next } } })
  }

  function resetGlass() {
    const rest = { ...(settings.cups ?? {}) }
    delete rest[cupMl]
    onChangeSettings({ ...settings, cups: rest })
  }

  function resetAll() {
    onChangeSettings({ ...DEFAULT_PORTIONS[kind], cups: {} })
    setOtherOpen(false)
    setTypedCup(String(DEFAULT_PORTIONS[kind].cupMl))
  }

  const marks = ['light', 'standard', 'heavy'].map((id) => ({
    id,
    ml: presets[id],
    short: SHORT[id],
    active: id === editId,
  }))
  const glassName = glass ? glass.label : `${cupMl} mL glass`
  const changedForGlass = settings.cups?.[cupMl] != null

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
        className="max-h-[94vh] w-full max-w-md space-y-5 overflow-y-auto rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="portion-sheet-title" className="font-display text-lg font-semibold text-paper">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-paper-dim transition hover:bg-smoke-light hover:text-paper"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {/* 1. Glass: cards with each glass drawn to scale. */}
        <section className="space-y-2.5">
          <StepLabel n={1}>Glass</StepLabel>
          {/* A 3-column grid, not a sideways-scrolling row: every glass is
              visible at once and nothing runs off the edge of the sheet. */}
          <div className="grid grid-cols-3 gap-2">
            {CUP_SIZES[kind].map((c) => {
              const active = !otherOpen && c.ml === cupMl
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
                  <MiniCup cupMl={c.ml} className="h-9 w-9" />
                  <span className="mt-0.5 w-full truncate text-xs font-semibold leading-tight text-paper">{c.label}</span>
                  <span className="text-[11px] tabular-nums">
                    {c.ml} mL{c.hint ? ` · ${c.hint}` : ''}
                  </span>
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => setOtherOpen(true)}
              aria-pressed={otherOpen}
              className={`flex min-w-0 flex-col items-center justify-center rounded-2xl px-1 pb-2 pt-1.5 text-center transition active:scale-95 ${
                otherOpen ? 'bg-ember/10 text-ember ring-2 ring-ember' : 'bg-ink text-paper-dim ring-1 ring-smoke-light hover:text-paper'
              }`}
            >
              <span className="flex h-9 w-9 items-center justify-center text-2xl font-light">+</span>
              <span className="text-xs font-semibold text-paper">Other</span>
              <span className="text-[11px]">type a size</span>
            </button>
          </div>
          {otherOpen && (
            <label className="flex items-center gap-2 rounded-xl bg-ink px-3 py-2 ring-1 ring-smoke-light focus-within:ring-2 focus-within:ring-ember">
              <span className="text-sm text-paper-dim">Glass holds</span>
              <input
                type="number"
                inputMode="numeric"
                min={MIN_ML}
                value={typedCup}
                onChange={(e) => setTypedCup(e.target.value)}
                onBlur={() => typedCup && setOtherCup(typedCup)}
                onKeyDown={(e) => e.key === 'Enter' && typedCup && setOtherCup(typedCup)}
                aria-label="Glass size in mL"
                className="min-w-0 flex-1 bg-transparent text-right font-display text-lg font-semibold tabular-nums text-paper outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="text-sm text-paper-dim">mL</span>
            </label>
          )}
        </section>

        {/* 2. Portion for this glass. */}
        <section className="space-y-2.5">
          <StepLabel
            n={2}
            aside={
              changedForGlass && (
                <button
                  type="button"
                  onClick={resetGlass}
                  className="text-xs font-medium text-paper-dim transition hover:text-paper"
                >
                  Reset this glass
                </button>
              )
            }
          >
            Portion <span className="font-normal text-paper-dim">· {glassName}</span>
          </StepLabel>
          <div className="grid grid-cols-3 gap-2">
            {PICKABLE_VOLUMES.map((v) => {
              const active = v.id === editId
              const value = portionMl(settings, kind, v.id)
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => pickPortion(v.id)}
                  aria-pressed={active}
                  className={`min-w-0 rounded-xl px-1 py-2 transition active:scale-95 ${
                    active ? 'bg-ember text-on-ember shadow-sm shadow-ember/30' : 'bg-ink text-paper ring-1 ring-smoke-light hover:ring-ember/50'
                  }`}
                >
                  <span className="block truncate text-xs font-medium opacity-80">{v.label}</span>
                  <span className="block font-display text-base font-semibold tabular-nums">
                    {value}
                    <span className="ml-0.5 text-[10px] font-medium opacity-70">mL</span>
                  </span>
                </button>
              )
            })}
          </div>

          {/* The cup, filling live; drag it, or fine-tune below. */}
          <div className="flex items-center gap-3 rounded-2xl bg-ink/60 px-3 py-3 ring-1 ring-smoke-light">
            <CupGauge
              ml={ml}
              cupMl={cupMl}
              marks={marks}
              step={STEP}
              onChange={setMl}
              label={`${editLabel}: ${ml} mL in a ${cupMl} mL glass. Drag to change.`}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-medium text-paper-dim">{editLabel}</p>
              <p className="font-display text-4xl font-semibold leading-none tabular-nums text-paper">
                {ml}
                <span className="ml-1 text-base font-medium text-paper-dim">mL</span>
              </p>
              <p className={`text-sm ${ml > cupMl ? 'font-semibold text-maroon' : 'text-paper-dim'}`}>
                {fullnessText(ml, cupMl)}
              </p>
              <p className="text-[11px] text-paper-dim/80">Drag inside the glass to change</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={MIN_ML}
              max={Math.max(cupMl, ml)}
              step={STEP}
              value={ml}
              onChange={(e) => setMl(e.target.value)}
              aria-label={`${editLabel} portion in mL`}
              className="min-w-0 flex-1 accent-ember"
            />
            <label className="flex shrink-0 items-center gap-1 rounded-xl bg-ink px-2.5 py-1.5 ring-1 ring-smoke-light focus-within:ring-2 focus-within:ring-ember">
              <input
                type="number"
                inputMode="numeric"
                min={MIN_ML}
                value={typedMl}
                onChange={(e) => setTypedMl(e.target.value)}
                onBlur={() => typedMl && setMl(typedMl)}
                onKeyDown={(e) => e.key === 'Enter' && typedMl && setMl(typedMl)}
                aria-label={`${editLabel} portion, type mL`}
                className="w-12 bg-transparent text-right text-sm font-semibold tabular-nums text-paper outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="text-xs text-paper-dim">mL</span>
            </label>
          </div>
        </section>

        <div className="space-y-1">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95"
          >
            Use {editLabel} · {ml} mL
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="w-full rounded-xl px-4 py-2 text-xs font-medium text-paper-dim transition hover:text-paper"
          >
            Reset all glasses and portions
          </button>
        </div>
      </div>
    </div>
  )
}
