/**
 * app/real-pour-sound: a pour synthesized the way real liquid sounds are
 * made, so it doesn't sound like a synth. Most of what we hear when liquid
 * hits liquid is tiny air bubbles ringing as they form (each one a short
 * sine that dies in a few ms and glides up as it shrinks, its pitch set by
 * its size: Minnaert's formula), on top of the splashy hiss of the stream.
 * The glass's air column rings through it all and climbs as the glass
 * fills. Physics after van den Doel, "Physically based models for liquid
 * sounds" (2005).
 *
 *   seconds:    length of the buffer
 *   fill:       true for a pour into a glass (resonance and bubbles rise
 *               over `riseSeconds`); false for a flat stream into a sink
 *   riseSeconds how long the glass takes to fill (the pour's length)
 *
 * Returns a Float32Array at `sampleRate`, peak about 0.9. Pure, so it runs
 * the same in the app and in node (for previews).
 */
export function renderPour({ seconds, sampleRate = 48000, fill = true, riseSeconds = seconds }) {
  const n = Math.max(1, Math.floor(seconds * sampleRate))
  const out = new Float32Array(n)
  const rand = Math.random
  const sr = sampleRate
  const rise = Math.max(0.3, riseSeconds)

  // Fill level 0..1 at sample i.
  const level = (i) => (fill ? Math.min(1, i / sr / rise) : 0.35)

  // --- 1. Bubbles. Poisson arrivals; radius log-uniform 0.7..4.5 mm.
  const bubbles = new Float32Array(n)
  const rate = fill ? 140 : 95 // per second
  let t = 0.012 + (-Math.log(1 - rand()) / rate)
  while (t < seconds) {
    const i0 = Math.floor(t * sr)
    const p = level(i0)
    const r = 0.0007 * Math.exp(rand() * Math.log(4.5 / 0.7)) // metres
    // Minnaert: f0 = 3.26 / r. The filling glass shortens the stream's
    // fall, so bubbles get a touch smaller (higher) as it fills.
    const f0 = (3.26 / r) * (1 + 0.35 * p)
    const d = 0.043 * f0 + 0.0014 * Math.pow(f0, 1.5) // damping, 1/s
    const sigma = 0.1 * d // upward glide
    const amp = Math.pow(r / 0.0045, 0.9) * (0.5 + rand() * 0.5)
    const len = Math.min(n - i0, Math.floor((6.9 / d) * sr))
    let phase = rand() * 0.2
    for (let k = 0; k < len; k++) {
      const tt = k / sr
      const f = f0 * (1 + sigma * tt)
      phase += (2 * Math.PI * f) / sr
      // a 0.4 ms attack keeps the onset from clicking
      const att = k < 20 ? k / 20 : 1
      bubbles[i0 + k] += amp * att * Math.exp(-d * tt) * Math.sin(phase)
    }
    t += -Math.log(1 - rand()) / rate
  }

  // --- 2. The stream's hiss, with slow turbulence in its loudness.
  // --- 3. The glass's air column: a resonant band-pass on the hiss that
  //        climbs as the glass fills (a shorter column rings higher).
  let lp = 0
  let hpIn = 0
  let hpOut = 0
  let flutter = 1
  let flutterTarget = 1
  // biquad band-pass state
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  let b0 = 0, b2 = 0, a1 = 0, a2 = 0
  const lpA = Math.exp((-2 * Math.PI * (fill ? 4000 : 3200)) / sr)
  const hpA = Math.exp((-2 * Math.PI * 250) / sr)
  for (let i = 0; i < n; i++) {
    if (i % 64 === 0) {
      const p = level(i)
      const fc = fill ? 480 / (1 - 0.62 * p) : 760
      const q = fill ? 4.5 : 2.5
      const w = (2 * Math.PI * fc) / sr
      const alpha = Math.sin(w) / (2 * q)
      const a0 = 1 + alpha
      b0 = alpha / a0
      b2 = -alpha / a0
      a1 = (-2 * Math.cos(w)) / a0
      a2 = (1 - alpha) / a0
      if (i % 1024 === 0) flutterTarget = 0.7 + rand() * 0.6
    }
    flutter += (flutterTarget - flutter) * 0.0006
    const white = rand() * 2 - 1
    lp = (1 - lpA) * white + lpA * lp
    hpOut = hpA * (hpOut + lp - hpIn)
    hpIn = lp
    const hiss = hpOut * flutter
    const y = b0 * hiss + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = hiss
    y2 = y1
    y1 = y
    out[i] = 0.7 * bubbles[i] + (fill ? 1.4 : 1.2) * y + (fill ? 0.12 : 0.22) * hiss
  }

  // The first splash: a short burst of louder hiss as the stream lands.
  const splash = Math.min(n, Math.floor(0.09 * sr))
  for (let i = 0; i < splash; i++) out[i] *= 1 + 0.8 * (1 - i / splash)

  // Normalize, 25 ms fade-in.
  let peak = 0
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]))
  const g = peak > 0 ? 0.9 / peak : 1
  const fadeIn = Math.floor(0.025 * sr)
  for (let i = 0; i < n; i++) out[i] *= g * (i < fadeIn ? i / fadeIn : 1)
  return out
}
