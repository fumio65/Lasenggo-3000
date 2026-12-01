/**
 * app/custom-theme: theme data + color math. Every color in the app is a
 * `--color-*` token (src/index.css), so a theme is just a set of values for
 * those tokens, written onto <html> at runtime by themeStore.js.
 *
 * Colors are generated in OKLCH (lightness, chroma, hue) rather than listed
 * as hex: equal L/C numbers look equally bright and vivid to the eye, so
 * every accent preset comes out balanced against the others, and the
 * neutrals can carry a faint tint of the accent's hue so each theme reads
 * as one coherent palette (cool gray for Ocean, warm charcoal for Ember)
 * instead of an accent sitting on an unrelated background.
 *
 * A resolved theme is built in three layers:
 *   1. Appearance (White / Dark / OLED, or System = White or Dark from the
 *      phone's setting) supplies the neutrals: background, cards, text.
 *   2. The accent preset supplies the accent hue (also tinting the
 *      neutrals), the pour-size scale, and the success/warning colors.
 *   3. Advanced overrides: any single token, picked by color picker or HEX.
 *      Neutral overrides are kept per appearance (a custom background for
 *      Dark shouldn't leak into White); accent overrides apply everywhere.
 */

export const APPEARANCES = [
  { id: 'system', label: 'System' },
  { id: 'white', label: 'White' },
  { id: 'dark', label: 'Dark' },
  { id: 'oled', label: 'OLED' },
]

/**
 * Neutrals per appearance as [lightness, chroma]; hue comes from the
 * accent. Chroma stays tiny (a tint, not a color). White uses pure white
 * cards on a light gray page; Dark is a near-neutral charcoal; OLED is
 * true black with dark-gray cards.
 */
const BASE_LC = {
  white: {
    ink: [0.972, 0.004],
    smoke: [1, 0],
    'smoke-light': [0.925, 0.007],
    paper: [0.2, 0.012],
    'paper-dim': [0.5, 0.014],
  },
  dark: {
    ink: [0.195, 0.008],
    smoke: [0.245, 0.01],
    'smoke-light': [0.315, 0.012],
    paper: [0.965, 0.004],
    'paper-dim': [0.745, 0.012],
  },
  // app/dark-theme-polish: cards and borders lifted so they don't vanish
  // into the true-black page (cards were ~1.1:1 against it).
  oled: {
    ink: [0, 0],
    smoke: [0.2, 0.007],
    'smoke-light': [0.285, 0.009],
    paper: [0.965, 0.003],
    'paper-dim': [0.72, 0.01],
  },
}

/** Accent presets: just a hue. Lightness/chroma are shared so they match. */
export const PRESETS = [
  { id: 'ember', label: 'Ember', hue: 52 },
  { id: 'ocean', label: 'Ocean', hue: 252 },
  { id: 'grape', label: 'Grape', hue: 298 },
  { id: 'lagoon', label: 'Lagoon', hue: 185 },
  { id: 'rose', label: 'Rose', hue: 355 },
]

const SUCCESS_HUE = 155 // emerald
const WARNING_HUE = 22 // red

/** Accent-side tokens as [L, C, hue offset or absolute hue]. */
function accentSet(hue, light) {
  if (light) {
    return {
      ember: oklch(0.565, 0.17, hue),
      'pour-light': oklch(0.8, 0.11, hue + 8),
      'pour-heavy': oklch(0.44, 0.15, hue - 12),
      bamboo: oklch(0.62, 0.15, SUCCESS_HUE),
      'bamboo-dim': oklch(0.46, 0.12, SUCCESS_HUE),
      maroon: oklch(0.56, 0.2, WARNING_HUE),
      'maroon-dim': oklch(0.5, 0.18, WARNING_HUE),
    }
  }
  // app/dark-theme-polish: Dark/OLED used a pale pastel accent (L 0.74)
  // with near-black text on it, so the main buttons looked washed out and
  // nothing like White's cobalt. Now a deeper, saturated accent that takes
  // white text (~4:1) and still reads as text on the dark page (~4.6:1),
  // with the pour scale spread around it (pale -> accent -> deep).
  return {
    ember: oklch(0.6, 0.19, hue),
    'pour-light': oklch(0.84, 0.1, hue + 8),
    'pour-heavy': oklch(0.55, 0.18, hue - 14),
    bamboo: oklch(0.66, 0.15, SUCCESS_HUE),
    'bamboo-dim': oklch(0.8, 0.12, SUCCESS_HUE),
    maroon: oklch(0.54, 0.19, WARNING_HUE),
    'maroon-dim': oklch(0.74, 0.14, WARNING_HUE),
  }
}

/** Neutral colors of one appearance, tinted with `hue`. */
export function baseColors(base, hue) {
  const lc = BASE_LC[base] ?? BASE_LC.dark
  return Object.fromEntries(Object.entries(lc).map(([t, [l, c]]) => [t, oklch(l, c, hue)]))
}

/** The accent a preset shows on a given appearance (for swatches). */
export function presetAccent(presetId, base) {
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]
  return accentSet(preset.hue, base === 'white').ember
}

/** Rows shown in the Advanced editor, in display order. */
export const NEUTRAL_TOKENS = [
  { token: 'ink', label: 'Background' },
  { token: 'smoke', label: 'Cards' },
  { token: 'smoke-light', label: 'Raised & borders' },
  { token: 'paper', label: 'Text' },
  { token: 'paper-dim', label: 'Secondary text' },
]
export const ACCENT_TOKENS = [
  { token: 'ember', label: 'Accent' },
  { token: 'on-ember', label: 'Text on accent' },
  { token: 'pour-light', label: 'Light pour' },
  { token: 'pour-heavy', label: 'Heavy pour' },
  { token: 'bamboo', label: 'Success' },
  { token: 'bamboo-dim', label: 'Success text' },
  { token: 'maroon', label: 'Warning' },
  { token: 'maroon-dim', label: 'Warning text' },
  { token: 'on-maroon', label: 'Text on warning' },
]
export const NEUTRAL_TOKEN_IDS = NEUTRAL_TOKENS.map((t) => t.token)
/** Tokens computed for readability unless the person overrides them. */
export const AUTO_TOKENS = ['on-ember', 'on-maroon']

export const DEFAULT_THEME = {
  appearance: 'white',
  preset: 'ocean',
  neutralOverrides: { white: {}, dark: {}, oled: {} },
  accentOverrides: {},
}

// ---------------------------------------------------------------- color math

/** OKLCH -> '#rrggbb', reducing chroma until the color fits in sRGB. */
export function oklch(l, c, h) {
  let chroma = c
  for (let i = 0; i < 40; i++) {
    const rgb = oklabToLinearRgb(l, chroma, h)
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005) || chroma <= 0) {
      return rgbToHex(rgb.map((v) => 255 * gammaEncode(Math.min(1, Math.max(0, v)))))
    }
    chroma -= c / 40
  }
  return rgbToHex(oklabToLinearRgb(l, 0, h).map((v) => 255 * gammaEncode(Math.min(1, Math.max(0, v)))))
}

function oklabToLinearRgb(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180
  const a = C * Math.cos(h)
  const b = C * Math.sin(h)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

function gammaEncode(v) {
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
}

/** '#abc' | 'abc' | '#aabbcc' | 'aabbcc' -> '#aabbcc', or null if not a hex color. */
export function normalizeHex(input) {
  if (typeof input !== 'string') return null
  let s = input.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('')
  return /^[0-9a-f]{6}$/.test(s) ? `#${s}` : null
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
}

/** Mix `hex` toward `target` by `amount` (0..1). */
export function mix(hex, target, amount) {
  const a = hexToRgb(hex)
  const b = hexToRgb(target)
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * amount))
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, 1..21. */
export function contrastRatio(a, b) {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export function isDarkColor(hex) {
  return luminance(hex) < 0.18
}

/**
 * White on `bg` when it reads well enough for the short semibold labels
 * these fills carry (>= 3.5:1), else near-black. app/dark-theme-polish:
 * prefers white over "whichever is higher" so a saturated mid-tone accent
 * keeps white labels like a native button, instead of flipping to dark
 * text; a pale accent (e.g. a light custom HEX) still gets dark text.
 */
export function autoTextOn(bg) {
  return contrastRatio(bg, '#ffffff') >= 3.5 ? '#ffffff' : '#111114'
}

// ------------------------------------------------------------------ resolve

/** 'system' -> 'white' | 'dark' from the OS; anything else passes through. */
export function resolveAppearance(appearance, systemPrefersDark) {
  if (appearance === 'system') return systemPrefersDark ? 'dark' : 'white'
  return BASE_LC[appearance] ? appearance : 'dark'
}

/**
 * Full token map for a theme. Returns { base, colors } where `base` is the
 * concrete appearance used (white/dark/oled) and `colors` maps every token
 * name (without the --color- prefix) to a hex value.
 */
export function resolveTheme(theme, systemPrefersDark) {
  const base = resolveAppearance(theme.appearance, systemPrefersDark)
  const preset = PRESETS.find((p) => p.id === theme.preset) ?? PRESETS[0]
  const colors = {
    ...baseColors(base, preset.hue),
    ...(theme.neutralOverrides?.[base] ?? {}),
    ...accentSet(preset.hue, base === 'white'),
    ...(theme.accentOverrides ?? {}),
  }
  if (!theme.accentOverrides?.['on-ember']) colors['on-ember'] = autoTextOn(colors.ember)
  if (!theme.accentOverrides?.['on-maroon']) colors['on-maroon'] = autoTextOn(colors.maroon)
  // Not used by any screen today, kept so the token stays defined.
  colors['ember-dim'] = mix(colors.ember, '#000000', 0.22)
  return { base, colors }
}
