import { useState } from 'react'
import { PICKABLE_VOLUMES } from './usePourVolume'
import { PortionSheet } from './PortionSheet'
import { glassFor, portionMl } from './portions'
import { MiniCup } from './CupGauge'

/**
 * Portion picker (app/custom-portions): Light / Standard / Heavy as
 * one-tap buttons showing this glass's mL, and below them the glass in
 * use, which opens the editor (glass + portions + cup). Purely a selector
 * for now: the Pour button isn't wired to BLE yet (`app/ble-commands`),
 * which will turn the selected mL into a pump duration.
 */
export function PourVolumeSelector({
  volumeId,
  onChange,
  settings,
  onChangeSettings,
  kind = 'drink',
  // app/portion-in-reach: the session screen shows the glass row in the
  // page ('glass') and the portion buttons in the sticky bar above Pass/Pour
  // ('portions', compact), so they're never hidden behind it. 'all' = both.
  part = 'all',
  compact = false,
  // With part='portions': a small cup button before the portions that opens
  // the glass/portion editor, so the session's sticky bar holds both.
  withGlassButton = false,
}) {
  const [editing, setEditing] = useState(false)
  const glass = glassFor(kind, settings.cupMl)
  const showGlass = part !== 'portions'
  const showPortions = part !== 'glass'

  return (
    <>
      {/* The glass comes first (it decides what each portion means) and is
          a full-width row that opens the editor, not a small text link. */}
      {showGlass && (
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Glass: ${glass ? glass.label : 'Your glass'}, ${settings.cupMl} mL. Change glass or portion sizes`}
        className="flex w-full items-center gap-3 rounded-xl bg-smoke py-2 pl-2 pr-3 text-left ring-1 ring-smoke-light transition hover:ring-ember/50 active:scale-[0.99]"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ember/10 text-ember">
          <MiniCup cupMl={settings.cupMl} className="h-7 w-7" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-paper">{glass ? glass.label : 'Your glass'}</span>
          <span className="block text-xs text-paper-dim">Tap to change glass or sizes</span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-paper-dim">{settings.cupMl} mL</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-paper-dim" aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      )}
      {showPortions && (
      <div
        className={`grid w-full gap-2 ${withGlassButton ? 'grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]' : 'grid-cols-3'}`}
        role="group"
        aria-label="Portion"
      >
        {withGlassButton && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Glass: ${glass ? glass.label : 'Your glass'}, ${settings.cupMl} mL. Change glass or portion sizes`}
            title={glass ? glass.label : 'Your glass'}
            className="flex w-12 flex-col items-center justify-center rounded-xl bg-smoke text-ember ring-1 ring-smoke-light transition hover:ring-ember/50 active:scale-95"
          >
            <MiniCup cupMl={settings.cupMl} className="h-6 w-6" />
            <span className="text-[9px] font-semibold tabular-nums text-paper-dim">{settings.cupMl}</span>
          </button>
        )}
        {PICKABLE_VOLUMES.map((v) => {
          const active = v.id === volumeId
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onChange(v.id)}
              aria-pressed={active}
              className={`min-w-0 rounded-xl px-1 transition active:scale-95 ${compact ? 'py-1.5' : 'py-2'} ${
                active ? 'bg-ember text-on-ember shadow-sm shadow-ember/30' : 'bg-smoke text-paper ring-1 ring-smoke-light hover:ring-ember/50'
              }`}
            >
              {compact ? (
                <span className="flex items-baseline justify-center gap-1 truncate">
                  <span className="truncate text-xs font-medium opacity-80">{v.label}</span>
                  <span className="font-display text-sm font-semibold tabular-nums">
                    {portionMl(settings, kind, v.id)}
                    <span className="ml-0.5 text-[10px] font-medium opacity-70">mL</span>
                  </span>
                </span>
              ) : (
                <>
                  <span className="block truncate text-xs font-medium opacity-80">{v.label}</span>
                  <span className="block font-display text-base font-semibold tabular-nums">
                    {portionMl(settings, kind, v.id)}
                    <span className="ml-0.5 text-[10px] font-medium opacity-70">mL</span>
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>
      )}
      {editing && (
        <PortionSheet
          kind={kind}
          settings={settings}
          selectedId={volumeId}
          onSelect={onChange}
          onChangeSettings={onChangeSettings}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  )
}
