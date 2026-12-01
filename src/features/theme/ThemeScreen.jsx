import { useState } from 'react'
import { BackIcon } from '../../shared/components/BackIcon'
import {
  ACCENT_TOKENS,
  APPEARANCES,
  AUTO_TOKENS,
  NEUTRAL_TOKENS,
  PRESETS,
  baseColors,
  contrastRatio,
  normalizeHex,
  presetAccent,
} from './themes'
import {
  isOverridden,
  resetTheme,
  setAppearance,
  setPreset,
  setTokenOverride,
  useTheme,
} from './themeStore'

/**
 * app/custom-theme: Appearance (System / White / Dark / OLED), accent
 * presets, and an Advanced editor with a color picker + HEX field for every
 * color. Changes apply to the whole app immediately (this screen included),
 * so the screen is its own preview; the small sample card covers the parts
 * that don't otherwise appear here (accent button, status chips, pour bar).
 */

// Text-on-background pairs worth warning about. Each token is checked
// against the backgrounds it actually sits on in the app; the minimum is
// WCAG AA (4.5:1 for body text, 3:1 for the accent, which is mostly used
// for large/bold text and fills).
const CONTRAST_CHECKS = {
  paper: { on: ['ink', 'smoke'], min: 4.5 },
  'paper-dim': { on: ['ink', 'smoke'], min: 4.5 },
  'on-ember': { on: ['ember'], min: 4.5 },
  'on-maroon': { on: ['maroon'], min: 4.5 },
  ember: { on: ['ink'], min: 3 },
  'bamboo-dim': { on: ['ink', 'smoke'], min: 4.5 },
  'maroon-dim': { on: ['ink', 'smoke'], min: 4.5 },
}

function worstContrast(token, colors) {
  const check = CONTRAST_CHECKS[token]
  if (!check) return null
  const ratio = Math.min(...check.on.map((bg) => contrastRatio(colors[token], colors[bg])))
  return ratio < check.min ? ratio : null
}

export function ThemeScreen({ onBack }) {
  const { theme, base, colors } = useTheme()
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const baseLabel = APPEARANCES.find((a) => a.id === base)?.label
  const hue = (PRESETS.find((p) => p.id === theme.preset) ?? PRESETS[0]).hue

  return (
    <div className="min-h-screen bg-ink px-6 py-10 text-paper">
      <div className="mx-auto max-w-md space-y-8">
        <header className="space-y-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-full bg-smoke px-3 py-1.5 text-sm text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
          >
            <BackIcon /> Back
          </button>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Theme</h1>
          <p className="text-sm text-paper-dim">
            Pick a look for the app. Changes apply right away and are saved on this phone.
          </p>
        </header>

        <section className="space-y-3" aria-labelledby="appearance-heading">
          <h2 id="appearance-heading" className="font-display text-sm font-semibold uppercase tracking-wider text-paper-dim">
            Appearance
          </h2>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Appearance">
            {APPEARANCES.map((a) => (
              <AppearanceTile
                key={a.id}
                appearance={a}
                selected={theme.appearance === a.id}
                hue={hue}
                accent={colors.ember}
                onSelect={() => setAppearance(a.id)}
              />
            ))}
          </div>
          {theme.appearance === 'system' && (
            <p className="text-xs text-paper-dim">
              Following your phone's setting. Showing {baseLabel} right now.
            </p>
          )}
        </section>

        <section className="space-y-3" aria-labelledby="accent-heading">
          <h2 id="accent-heading" className="font-display text-sm font-semibold uppercase tracking-wider text-paper-dim">
            Accent color
          </h2>
          <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Accent color">
            {PRESETS.map((p) => {
              const swatch = presetAccent(p.id, base)
              const selected = theme.preset === p.id && !theme.accentOverrides.ember
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPreset(p.id)}
                  className="flex flex-col items-center gap-1.5 text-xs text-paper-dim transition active:scale-95"
                >
                  <span
                    className={`h-11 w-11 rounded-full ring-offset-2 ring-offset-ink transition ${
                      selected ? 'ring-2 ring-paper' : 'ring-1 ring-smoke-light'
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                  <span className={selected ? 'font-semibold text-paper' : undefined}>{p.label}</span>
                </button>
              )
            })}
            {theme.accentOverrides.ember && (
              <div className="flex flex-col items-center gap-1.5 text-xs">
                <span
                  className="h-11 w-11 rounded-full ring-2 ring-paper ring-offset-2 ring-offset-ink"
                  style={{ backgroundColor: colors.ember }}
                />
                <span className="font-semibold text-paper">Custom</span>
              </div>
            )}
          </div>
        </section>

        <ThemePreview />

        <section className="space-y-3">
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            aria-expanded={advancedOpen}
            className="flex w-full items-center justify-between rounded-xl bg-smoke px-4 py-3 text-left ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-[0.99]"
          >
            <span>
              <span className="block font-display font-semibold">Advanced</span>
              <span className="block text-xs text-paper-dim">Set any color with the picker or a HEX code</span>
            </span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={`h-5 w-5 text-paper-dim transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {advancedOpen && (
            <div className="space-y-6 pt-1">
              <ColorGroup
                title={`Base colors (${baseLabel})`}
                hint={`Only changes the ${baseLabel} appearance.`}
                rows={NEUTRAL_TOKENS}
                colors={colors}
              />
              <ColorGroup
                title="Accent colors"
                hint="Applies to every appearance. Picking a preset above clears these."
                rows={ACCENT_TOKENS}
                colors={colors}
              />
            </div>
          )}
        </section>

        <div className="border-t border-smoke-light pt-6">
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <p className="flex-1 text-sm text-paper-dim">Go back to White + Ocean and clear custom colors?</p>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-full bg-smoke px-3 py-1.5 text-sm text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  resetTheme()
                  setConfirmReset(false)
                }}
                className="rounded-full bg-maroon px-3 py-1.5 text-sm font-semibold text-on-maroon transition active:scale-95"
              >
                Reset
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full rounded-xl bg-smoke px-4 py-2.5 text-sm text-paper-dim ring-1 ring-smoke-light transition hover:bg-smoke-light hover:text-paper active:scale-95"
            >
              Reset theme to default
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function AppearanceTile({ appearance, selected, hue, accent, onSelect }) {
  const id = appearance.id
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex flex-col items-center gap-1.5 rounded-xl p-2 text-xs transition active:scale-95 ${
        selected ? 'bg-smoke text-paper ring-2 ring-ember' : 'text-paper-dim ring-1 ring-smoke-light hover:bg-smoke'
      }`}
    >
      <span className="relative block h-14 w-full overflow-hidden rounded-lg ring-1 ring-smoke-light">
        {id === 'system' ? (
          <>
            <MiniScreen colors={baseColors('white', hue)} accent={accent} />
            <span
              className="absolute inset-0"
              style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}
            >
              <MiniScreen colors={baseColors('dark', hue)} accent={accent} />
            </span>
          </>
        ) : (
          <MiniScreen colors={baseColors(id, hue)} accent={accent} />
        )}
      </span>
      <span className={selected ? 'font-semibold' : undefined}>{appearance.label}</span>
    </button>
  )
}

/** Tiny static mock of a screen, drawn in a base's own colors. */
function MiniScreen({ colors, accent }) {
  return (
    <span className="absolute inset-0 flex flex-col gap-1 p-1.5" style={{ backgroundColor: colors.ink }}>
      <span className="h-1.5 w-3/5 rounded-full" style={{ backgroundColor: colors.paper }} />
      <span className="h-1 w-2/5 rounded-full" style={{ backgroundColor: colors['paper-dim'] }} />
      <span className="mt-auto flex gap-1">
        <span className="h-3 flex-1 rounded" style={{ backgroundColor: colors.smoke }} />
        <span className="h-3 flex-1 rounded" style={{ backgroundColor: accent }} />
      </span>
    </span>
  )
}

/** Sample of the session screen's key colors, using the live tokens. */
function ThemePreview() {
  return (
    <section aria-label="Preview" className="space-y-3 rounded-2xl bg-smoke p-4 ring-1 ring-smoke-light">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-lg font-semibold">Juan's turn</p>
        <p className="text-xs text-paper-dim">Round 3</p>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-bamboo/15 px-2.5 py-1 text-bamboo-dim ring-1 ring-bamboo/40">Finished</span>
        <span className="rounded-full bg-maroon/15 px-2.5 py-1 text-maroon-dim ring-1 ring-maroon/40">Tapon</span>
        <span className="rounded-full bg-ember/15 px-2.5 py-1 text-ember ring-1 ring-ember/40">Standard</span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-smoke-light" aria-hidden="true">
        <span className="w-1/4 bg-pour-light" />
        <span className="w-2/5 bg-ember" />
        <span className="w-1/5 bg-pour-heavy" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <span className="rounded-xl bg-smoke-light px-4 py-2.5 text-center text-sm font-semibold text-paper">Pass</span>
        <span className="rounded-xl bg-ember px-4 py-2.5 text-center font-display text-sm font-semibold text-on-ember">
          Pour
        </span>
      </div>
    </section>
  )
}

function ColorGroup({ title, hint, rows, colors }) {
  return (
    <div className="space-y-2">
      <div>
        <h3 className="font-display text-sm font-semibold">{title}</h3>
        <p className="text-xs text-paper-dim">{hint}</p>
      </div>
      <ul className="divide-y divide-smoke-light overflow-hidden rounded-xl bg-smoke ring-1 ring-smoke-light">
        {rows.map((row) => (
          <ColorRow key={row.token} token={row.token} label={row.label} colors={colors} />
        ))}
      </ul>
    </div>
  )
}

function ColorRow({ token, label, colors }) {
  const value = colors[token]
  const overridden = isOverridden(token)
  const lowContrast = worstContrast(token, colors)
  // While typing, the field shows the draft; otherwise it shows the live
  // value, so picker/preset changes show up without clobbering typing.
  const [draft, setDraft] = useState(null)
  const editing = draft != null

  function handleHexChange(e) {
    const text = e.target.value
    setDraft(text)
    // Commit as soon as a full 6-digit code is typed; 3-digit shorthand
    // waits for blur, since it's also the first half of a 6-digit code.
    if (/^#?[0-9a-fA-F]{6}$/.test(text.trim())) setTokenOverride(token, text)
  }

  function handleHexBlur() {
    const hex = normalizeHex(draft ?? '')
    if (hex && hex !== value) setTokenOverride(token, hex)
    setDraft(null)
  }

  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm">{label}</p>
        {AUTO_TOKENS.includes(token) && !overridden && <p className="text-xs text-paper-dim">Auto</p>}
        {lowContrast != null && (
          <p className="text-xs text-maroon-dim">Hard to read ({lowContrast.toFixed(1)}:1)</p>
        )}
      </div>
      <label
        className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-full ring-1 ring-smoke-light"
        style={{ backgroundColor: value }}
      >
        <span className="sr-only">{label} color picker</span>
        <input
          type="color"
          value={value}
          onChange={(e) => setTokenOverride(token, e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <input
        value={editing ? draft : value.toUpperCase()}
        onFocus={() => setDraft(value.toUpperCase())}
        onChange={handleHexChange}
        onBlur={handleHexBlur}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        maxLength={7}
        spellCheck={false}
        autoCapitalize="characters"
        aria-label={`${label} HEX code`}
        className="w-[5.5rem] shrink-0 rounded-lg bg-ink px-2 py-1.5 font-mono text-sm uppercase text-paper outline-none ring-1 ring-smoke-light focus:ring-2 focus:ring-ember"
      />
      <button
        type="button"
        onClick={() => setTokenOverride(token, null)}
        disabled={!overridden}
        aria-label={`Reset ${label}`}
        title="Reset to theme color"
        className="shrink-0 rounded-full p-1.5 text-paper-dim transition hover:bg-smoke-light hover:text-paper active:scale-95 disabled:invisible"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      </button>
    </li>
  )
}
