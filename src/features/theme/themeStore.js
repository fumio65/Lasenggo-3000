import { useSyncExternalStore } from 'react'
import { DEFAULT_THEME, NEUTRAL_TOKEN_IDS, isDarkColor, normalizeHex, resolveTheme } from './themes'

/**
 * app/custom-theme: the saved theme choice and applying it to the page.
 *
 * Stored in localStorage, not SQLite: it's a per-device display preference
 * with nothing to sync, and it has to be readable synchronously before the
 * first paint (main.jsx calls initTheme() before React renders) so the app
 * never flashes the default colors first. If storage is unavailable the app
 * just uses the default theme.
 */

const STORAGE_KEY = 'lasenggo.theme'
const media = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null

let theme = load()
let snapshot = build()
const listeners = new Set()

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_THEME
    const saved = JSON.parse(raw)
    return {
      ...DEFAULT_THEME,
      ...saved,
      neutralOverrides: { ...DEFAULT_THEME.neutralOverrides, ...(saved.neutralOverrides ?? {}) },
      accentOverrides: { ...(saved.accentOverrides ?? {}) },
    }
  } catch {
    return DEFAULT_THEME
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme))
  } catch {
    // Private mode / storage full: the theme still applies for this run.
  }
}

function build() {
  const resolved = resolveTheme(theme, media?.matches ?? true)
  return { theme, ...resolved }
}

function apply() {
  const root = document.documentElement
  for (const [token, value] of Object.entries(snapshot.colors)) {
    root.style.setProperty(`--color-${token}`, value)
  }
  // Native controls (scrollbars, date/color inputs) follow the background.
  root.style.colorScheme = isDarkColor(snapshot.colors.ink) ? 'dark' : 'light'
  let meta = document.querySelector('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = snapshot.colors.ink
}

function update(next) {
  theme = next
  snapshot = build()
  save()
  apply()
  listeners.forEach((l) => l())
}

/** Apply the saved theme now and follow the OS light/dark setting for System. */
export function initTheme() {
  apply()
  media?.addEventListener?.('change', () => {
    if (theme.appearance !== 'system') return
    snapshot = build()
    apply()
    listeners.forEach((l) => l())
  })
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** { theme, base, colors } — re-renders when the theme or the OS setting changes. */
export function useTheme() {
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function setAppearance(appearance) {
  update({ ...theme, appearance })
}

export function setPreset(preset) {
  // Picking a preset is a fresh start for the accents: custom accent
  // overrides would otherwise silently hide the preset that was just tapped.
  update({ ...theme, preset, accentOverrides: {} })
}

/**
 * Override one token for the appearance currently showing (neutrals) or
 * for every appearance (accents). `value` null clears the override.
 */
export function setTokenOverride(token, value) {
  const hex = value == null ? null : normalizeHex(value)
  if (value != null && !hex) return
  if (NEUTRAL_TOKEN_IDS.includes(token)) {
    const base = snapshot.base
    const forBase = { ...(theme.neutralOverrides[base] ?? {}) }
    if (hex) forBase[token] = hex
    else delete forBase[token]
    update({ ...theme, neutralOverrides: { ...theme.neutralOverrides, [base]: forBase } })
  } else {
    const accents = { ...theme.accentOverrides }
    if (hex) accents[token] = hex
    else delete accents[token]
    update({ ...theme, accentOverrides: accents })
  }
}

export function isOverridden(token) {
  if (NEUTRAL_TOKEN_IDS.includes(token)) return Boolean(theme.neutralOverrides[snapshot.base]?.[token])
  return Boolean(theme.accentOverrides[token])
}

export function resetTheme() {
  update(DEFAULT_THEME)
}
