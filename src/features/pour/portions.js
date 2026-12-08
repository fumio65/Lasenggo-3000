/**
 * app/custom-portions: pour sizes the group sets for itself.
 *
 * Each pour is one of four portions: the three presets (Light / Standard /
 * Heavy) whose mL the group can change, or Custom (any mL, picked on the
 * spot). The preset values and the cup size are saved per phone in
 * localStorage, separately for the drink and (later) the chaser, so every
 * group keeps its own "Standard".
 *
 * Every POUR row stores the exact mL it poured (`events.ml`). Rows from
 * before this feature have no mL and are read with the sizes the app had
 * back then (LEGACY_ML), so changing a preset never rewrites history.
 */

export const PORTION_IDS = ['light', 'standard', 'heavy', 'custom']
export const PRESET_IDS = ['light', 'standard', 'heavy']

/** The fixed sizes every pour used before app/custom-portions. */
export const LEGACY_ML = { light: 15, standard: 30, heavy: 50 }

export const emptyPortions = () => ({ light: 0, standard: 0, heavy: 0, custom: 0 })

/** mL of one POUR event: its stored mL, or the legacy size for old rows. */
export function eventMl(event) {
  if (event.ml != null) return event.ml
  return LEGACY_ML[event.volume] ?? 0
}

/** The same rule as eventMl, as SQL, for queries that sum mL. */
export function mlSql(alias = 'e') {
  return `COALESCE(${alias}.ml, CASE ${alias}.volume WHEN 'light' THEN 15 WHEN 'standard' THEN 30 WHEN 'heavy' THEN 50 ELSE 0 END)`
}

// Glasses offered as one-tap picks in the portion editor, named the way a
// Filipino inuman calls them. Sizes are the common ones (1 oz = ~30 mL);
// real glasses vary, so any size can also be typed ("Other"). Each glass
// comes with its own Light / Standard / Heavy, since 20 mL is a lot in a
// shot glass and nothing in a baso; the group can change them per glass.
export const CUP_SIZES = {
  drink: [
    { label: 'Shot glass', ml: 30, hint: '1 oz', presets: { light: 10, standard: 20, heavy: 30 } },
    { label: 'Tagay glass', ml: 45, hint: '1.5 oz', presets: { light: 15, standard: 30, heavy: 45 } },
    { label: 'Double shot', ml: 60, hint: '2 oz', presets: { light: 15, standard: 30, heavy: 50 } },
    { label: 'Small baso', ml: 150, presets: { light: 50, standard: 90, heavy: 130 } },
    { label: 'Baso', ml: 240, hint: '8 oz', presets: { light: 80, standard: 150, heavy: 210 } },
  ],
  chaser: [
    { label: 'Small baso', ml: 150, presets: { light: 50, standard: 100, heavy: 140 } },
    { label: 'Baso', ml: 240, hint: '8 oz', presets: { light: 80, standard: 150, heavy: 210 } },
    { label: 'Tall glass', ml: 350, presets: { light: 120, standard: 220, heavy: 320 } },
    { label: 'Mug', ml: 400, presets: { light: 130, standard: 250, heavy: 360 } },
  ],
}

// Settings per kind: the glass in use, the Custom mL, and each glass's own
// presets (`cups`, keyed by glass mL; filled in only once changed).
// app/glass-default: every session starts on the Shot glass (30 mL).
export const SHOT_GLASS_ML = 30

export const DEFAULT_PORTIONS = {
  drink: { cupMl: SHOT_GLASS_ML, custom: 40, cups: {} },
  chaser: { cupMl: 240, custom: 120, cups: {} },
}

export const MIN_ML = 5
export const MAX_ML = 1000

const STORAGE_KEY = 'lasenggo.portions'

export function clampMl(ml) {
  const n = Math.round(Number(ml))
  if (!Number.isFinite(n)) return MIN_ML
  return Math.min(MAX_ML, Math.max(MIN_ML, n))
}

const round5 = (n) => Math.max(MIN_ML, Math.round(n / 5) * 5)

/** The named glass for a size, if it's one of the picks. */
export function glassFor(kind, cupMl) {
  return CUP_SIZES[kind].find((c) => c.ml === cupMl) ?? null
}

/** Light / Standard / Heavy for a glass: the group's own if set, else the
 * glass's built-in ones, else worked out from its size (about a third,
 * three fifths and most of the glass). */
export function presetsFor(settings, kind, cupMl = settings.cupMl) {
  const saved = settings.cups?.[cupMl]
  if (saved) return saved
  const glass = glassFor(kind, cupMl)
  if (glass) return glass.presets
  return { light: round5(cupMl * 0.33), standard: round5(cupMl * 0.6), heavy: round5(cupMl * 0.85) }
}

/** mL of a portion id ('light' | 'standard' | 'heavy' | 'custom'). */
export function portionMl(settings, kind, id) {
  if (id === 'custom') return settings.custom
  return presetsFor(settings, kind)[id] ?? presetsFor(settings, kind).standard
}

/** Saved portion settings for 'drink' or 'chaser', falling back to the
 * defaults for anything missing or unreadable. Settings saved before
 * per-glass presets (flat light/standard/heavy) become that glass's own. */
export function loadPortions(kind = 'drink') {
  const defaults = DEFAULT_PORTIONS[kind]
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    const saved = all?.[kind] ?? {}
    const cupMl = typeof saved.cupMl === 'number' && saved.cupMl > 0 ? clampMl(saved.cupMl) : defaults.cupMl
    const custom = typeof saved.custom === 'number' && saved.custom > 0 ? clampMl(saved.custom) : defaults.custom
    const cups = {}
    for (const [ml, p] of Object.entries(saved.cups ?? {})) {
      if (p && p.light > 0 && p.standard > 0 && p.heavy > 0) {
        cups[ml] = { light: clampMl(p.light), standard: clampMl(p.standard), heavy: clampMl(p.heavy) }
      }
    }
    if (typeof saved.light === 'number' && !cups[cupMl]) {
      cups[cupMl] = {
        light: clampMl(saved.light),
        standard: clampMl(saved.standard ?? saved.light),
        heavy: clampMl(saved.heavy ?? saved.standard ?? saved.light),
      }
    }
    return { cupMl, custom, cups }
  } catch {
    return { ...defaults, cups: {} }
  }
}

/** app/glass-default: put the drink glass back to the Shot glass, keeping
 * every glass's own saved portion sizes. Called when Who's joining opens
 * and when a session closes, so each session starts on the Shot glass. */
export function resetDrinkGlass() {
  const current = loadPortions('drink')
  if (current.cupMl === SHOT_GLASS_ML) return current
  const next = { ...current, cupMl: SHOT_GLASS_ML }
  savePortions('drink', next)
  return next
}

export function savePortions(kind, portions) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    all[kind] = portions
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Storage unavailable: the values still apply for this session.
  }
}

/** The portion last picked (light/standard/heavy/custom) for 'drink' or
 * 'chaser', so the one chosen on Who's joining is still selected when the
 * session screen opens (and next time). */
export function loadSelectedPortion(kind = 'drink') {
  try {
    const id = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')?.selected?.[kind]
    return PRESET_IDS.includes(id) ? id : 'standard'
  } catch {
    return 'standard'
  }
}

export function saveSelectedPortion(kind, id) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    all.selected = { ...(all.selected ?? {}), [kind]: id }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // ignore
  }
}

/** app/reset-all-data: back to the defaults. */
export function resetPortions() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
