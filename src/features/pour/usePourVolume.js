import { useState } from 'react'
import { loadPortions, loadSelectedPortion, portionMl, resetDrinkGlass, savePortions, saveSelectedPortion } from './portions'

/**
 * Pour portion: Light / Standard / Heavy / Custom (app/custom-portions).
 * Originally three fixed sizes (PRD.md, DECISIONS.md "Pour volume:
 * configurable, not fixed"); now each preset's mL is the group's own,
 * saved per phone (portions.js), and Custom pours any mL. Standard is the
 * default. Turning the mL into a pump duration over BLE is
 * `app/ble-commands`.
 *
 * POUR_VOLUMES is the list of portion ids and labels, used for colors,
 * legends and the activity feed. `approxMl` is the legacy size, only for
 * reading rows from before app/custom-portions (see portions.eventMl).
 */
export const POUR_VOLUMES = [
  { id: 'light', label: 'Light', approxMl: 15 },
  { id: 'standard', label: 'Standard', approxMl: 30 },
  { id: 'heavy', label: 'Heavy', approxMl: 50 },
  // Not pickable any more (dropped as redundant with per-glass presets);
  // kept so a pour already logged as Custom still reads and colors right.
  { id: 'custom', label: 'Custom', approxMl: 0 },
]

/** The portions offered in the pickers: Light / Standard / Heavy. */
export const PICKABLE_VOLUMES = POUR_VOLUMES.filter((v) => v.id !== 'custom')

/** The selected portion and the group's portion settings. `kind` is
 * 'drink' or 'chaser' (each has its own saved settings). */
export function usePourVolume(kind = 'drink', { startAtStandard = false } = {}) {
  // The pick is saved, so the portion chosen on Who's joining carries into
  // the session. app/portion-default + app/glass-default: Who's joining
  // passes startAtStandard, so every new session begins on Standard in the
  // Shot glass (the session screen also resets both when it closes,
  // covering resume-from-History).
  const [volumeId, setVolumeIdState] = useState(() => {
    if (!startAtStandard) return loadSelectedPortion(kind)
    saveSelectedPortion(kind, 'standard')
    return 'standard'
  })

  function setVolumeId(id) {
    setVolumeIdState(id)
    saveSelectedPortion(kind, id)
  }
  const [settings, setSettings] = useState(() =>
    startAtStandard && kind === 'drink' ? resetDrinkGlass() : loadPortions(kind),
  )

  function updateSettings(next) {
    setSettings(next)
    savePortions(kind, next)
  }

  // app/custom-portions: the mL comes from the glass in use (each glass
  // has its own Light / Standard / Heavy) or the Custom amount.
  const ml = portionMl(settings, kind, volumeId)
  const volume = POUR_VOLUMES.find((v) => v.id === volumeId) ?? POUR_VOLUMES[1]

  return { volume, volumeId, setVolumeId, ml, settings, updateSettings, kind }
}
