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
export function PourVolumeSelector({ volumeId, onChange, settings, onChangeSettings, kind = 'drink' }) {
  const [editing, setEditing] = useState(false)
  const glass = glassFor(kind, settings.cupMl)

  return (
    <>
      {/* The glass comes first (it decides what each portion means) and is
          a full-width row that opens the editor, not a small text link. */}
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
      <div className="grid w-full grid-cols-3 gap-2">
        {PICKABLE_VOLUMES.map((v) => {
          const active = v.id === volumeId
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onChange(v.id)}
              aria-pressed={active}
              className={`min-w-0 rounded-xl px-1 py-2 transition active:scale-95 ${
                active ? 'bg-ember text-on-ember shadow-sm shadow-ember/30' : 'bg-smoke text-paper ring-1 ring-smoke-light hover:ring-ember/50'
              }`}
            >
              <span className="block truncate text-xs font-medium opacity-80">{v.label}</span>
              <span className="block font-display text-base font-semibold tabular-nums">
                {portionMl(settings, kind, v.id)}
                <span className="ml-0.5 text-[10px] font-medium opacity-70">mL</span>
              </span>
            </button>
          )
        })}
      </div>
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
