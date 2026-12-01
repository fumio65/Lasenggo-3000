/**
 * app/person-profile: numbers that have to fit a small, fixed space (stat
 * tiles, chart scale, readouts) however big they get. Full values stay
 * available for a title/aria-label via formatFull.
 *
 *   compactNumber: 7 -> "7", 1234 -> "1,234", 12345 -> "12.3K", 1234567 -> "1.2M"
 *   compactVolume: 450 -> 450 mL, 1250 -> 1.25 L, 12500 -> 12.5 L,
 *                  125000 -> 125 L, 12345678 -> 12.3K L
 */

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })
const grouped = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })

/** Up to 4 digits as-is (with grouping), then K / M / B. At most ~5 chars. */
export function compactNumber(n) {
  const v = Number(n) || 0
  return Math.abs(v) < 10000 ? grouped.format(v) : compact.format(v)
}

/** Exact value with grouping, for titles and screen readers. */
export function formatFull(n) {
  return grouped.format(Number(n) || 0)
}

/**
 * mL as { value, unit } so the unit can be set smaller than the number.
 * Fewer decimals as liters grow, compact past 9,999 L, so `value` stays
 * around 4-5 characters.
 */
export function compactVolume(ml) {
  const v = Number(ml) || 0
  if (v < 1000) return { value: grouped.format(v), unit: 'mL' }
  const liters = v / 1000
  if (liters < 10) return { value: trim(liters, 2), unit: 'L' }
  if (liters < 100) return { value: trim(liters, 1), unit: 'L' }
  if (liters < 10000) return { value: grouped.format(Math.round(liters)), unit: 'L' }
  return { value: compact.format(liters), unit: 'L' }
}

/** compactVolume as one string: "450 mL", "12.5 L". */
export function compactVolumeText(ml) {
  const { value, unit } = compactVolume(ml)
  return `${value} ${unit}`
}

function trim(n, digits) {
  return String(Number(n.toFixed(digits)))
}
