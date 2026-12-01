import { VOLUME_UNITS } from '../../features/pour/volumeUnits'

/**
 * app/drink-tracking (volume unit follow-up): a number input paired with
 * an mL/L segmented toggle, used anywhere a drink volume is entered
 * ("Who's joining" and the mid-session "different drink" form). Fully
 * controlled — the parent owns `amount`/`unit` and converts to mL (via
 * `parseVolumeToMl`) only at submit time, same pattern the rest of this
 * app's optional-field inputs already follow.
 *
 * app/volume-input-polish: one field, not two boxes side by side. The
 * number and the mL/L toggle share a single ring (focus-within lights
 * the whole thing), and the toggle is an inset pill with real tap
 * targets instead of thin slivers stretched to the input's height.
 */
export function VolumeInput({
  amount,
  unit,
  onAmountChange,
  onUnitChange,
  idPrefix,
  label = 'Volume',
  className = '',
  widthClass = 'w-40',
}) {
  return (
    <div
      className={`flex ${widthClass} items-center rounded-xl bg-ink ring-1 ring-smoke-light transition focus-within:ring-2 focus-within:ring-ember ${className}`}
    >
      <input
        id={idPrefix ? `${idPrefix}-amount` : undefined}
        type="number"
        min="0"
        step="any"
        inputMode="decimal"
        value={amount}
        onChange={(e) => onAmountChange(e.target.value)}
        placeholder={unit === 'l' ? '1' : '750'}
        aria-label={label}
        className="min-w-0 flex-1 bg-transparent py-2 pl-3 pr-1 text-paper placeholder-paper-dim/60 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <div
        role="group"
        aria-label={`${label} unit`}
        className="mr-1 flex shrink-0 rounded-lg bg-smoke p-0.5 ring-1 ring-smoke-light"
      >
        {VOLUME_UNITS.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => onUnitChange(u.id)}
            aria-pressed={unit === u.id}
            className={`min-w-9 rounded-md px-2 py-1 text-xs font-semibold transition ${
              unit === u.id
                ? 'bg-ember text-on-ember shadow-sm'
                : 'text-paper-dim hover:text-paper'
            }`}
          >
            {u.label}
          </button>
        ))}
      </div>
    </div>
  )
}
