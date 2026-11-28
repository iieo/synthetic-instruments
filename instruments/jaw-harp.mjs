import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { seedInt, decimate, SVF, ceilPeak } from './synth/dsp.mjs';
import { num, pick, design, edges } from './electric-guitar/dsp.mjs';

const OS = 4, FS = SR * OS;
// Mode ratios of a clamped-free beam: (beta_n L)^2 / (beta_1 L)^2.
const BEAM = [1, 6.267, 17.55];
const OUT_GAIN = 1e-3;

// Mouth resonance as breakpoints [time, F1, F2] in Hz. Times are fractions of the note length;
// the vowel names say which mouth shape gives the resonance.
const PRESETS = {
  // Mouth held on a steady "o".
  drone: { mouth: [[0, 620, 1100]], q: 14, beam2: 0.04, out: 1.6 },
  // "u" opening to "a" and closing again.
  wow: { mouth: [[0, 420, 900], [0.35, 1050, 1500], [0.7, 1050, 1500], [1, 420, 900]], q: 14, beam2: 0.04, out: 1.6 },
  // "i" to "o" and back to "i", quicker.
  yoi: { mouth: [[0, 1700, 2500], [0.2, 560, 1000], [0.55, 560, 1000], [0.8, 1700, 2500]], q: 14, beam2: 0.04, out: 0.74 },
  // Mouth wide open on "ä", a softer resonance and more of the bright second beam mode.
  twang: { mouth: [[0, 1250, 2100]], q: 8, beam2: 0.12, out: 0.46 },
};

export const meta = { name: 'Maultrommel', range: [36, 57], presets: Object.keys(PRESETS) };

const W = 'jaw-harp.render';

// erf with |error| < 1.5e-7 (Abramowitz and Stegun 7.1.26).
function erf(x) {
  const s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  const p = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return s * (1 - p * Math.exp(-a * a));
}

function mouthCurve(points, n, fs, dur) {
  const f1 = new Float64Array(n), f2 = new Float64Array(n);
  const pts = points.map(([t, a, b]) => [t * dur, Math.log(a), Math.log(b)]);
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    let k = 0;
    while (k < pts.length - 1 && pts[k + 1][0] <= t) k++;
    let a = pts[k][1], b = pts[k][2];
    if (k < pts.length - 1) {
      const [t0, a0, b0] = pts[k], [t1, a1, b1] = pts[k + 1];
      const u = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
      a = a0 + (a1 - a0) * u; b = b0 + (b1 - b0) * u;
    }
    f1[i] = Math.exp(a); f2[i] = Math.exp(b);
  }
  return { f1, f2 };
}

/**
 * One pluck of the tongue. `midi` is the pitch of the harp itself (its fundamental), from 36 to 57;
 * the mouth picks which of its harmonics stand out. `harmonic` (2 to 16) holds the mouth on that
 * harmonic instead of the preset's vowel movement, which is how melodies are played.
 */
export function render({
  midi = 45, velocity = 0.8, duration = 1.5, seed = 1, preset = 'wow', harmonic,
} = {}) {
  preset = pick(W, 'preset', preset, 'wow', meta.presets);
  const P = PRESETS[preset];
  midi = num(W, 'midi', midi, 45, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1.5, 0.05, 30);
  const sd = num(W, 'seed', seed, 1, -1e15, 1e15);
  const ot = harmonic == null ? 0 : Math.round(num(W, 'harmonic', harmonic, 0, 2, 16));
  const r = rng((Math.imul(seedInt(sd) ^ 0x6a09e667, 2654435761) + Math.round(midi * 64) * 69069 + 41) >>> 0 || 1);

  const f0 = midiToHz(midi) * 2 ** ((r() - 0.5) * 1.6 / 1200);
  const n = Math.round((duration + 0.25) * FS);

  // Tongue tip displacement in units of the frame clearance w: the lowest beam mode, a little of the
  // second, both decaying. The tongue rests slightly off the centre of the slot.
  const A = 4 + 12 * v;
  const x0 = 0.6;
  const t60 = 5 * (110 / f0) ** 0.3 * (0.92 + 0.16 * r());
  const d1 = Math.log(1000) / t60, d2 = d1 * 4;
  const f2b = f0 * BEAM[1];
  const ph2 = 2 * Math.PI * r();
  const stopAt = duration, stopT = 0.03;

  // While the tongue is inside the slot it pushes air like a piston; outside, the air slips around
  // it. The volume pushed is G(x) = erf(x - x0), so the flow is its time derivative.
  const G = new Float64Array(n);
  const a2 = P.beam2 * A * (0.8 + 0.4 * v);
  for (let i = 0; i < n; i++) {
    const t = i / FS;
    const stop = t < stopAt ? 1 : Math.exp(-(t - stopAt) / stopT);
    const e1 = Math.exp(-d1 * t) * stop, e2 = Math.exp(-d2 * t) * stop;
    let x = A * e1 * Math.cos(2 * Math.PI * f0 * t);
    if (f2b < 0.45 * FS) x += a2 * e2 * Math.sin(2 * Math.PI * f2b * t + ph2);
    G[i] = erf(x - x0);
  }
  const u = new Float64Array(n);
  for (let i = 1; i < n; i++) u[i] = (G[i] - G[i - 1]) * FS / (2 * Math.PI * f0);

  // The mouth cavity behind the harp: two resonant peaks that move with the tongue and lips.
  const { f1, f2 } = ot ? { f1: new Float64Array(n).fill(Math.min(3500, ot * f0)), f2: new Float64Array(n).fill(Math.min(5000, Math.max(ot * f0 * 1.6, 1800))) }
    : mouthCurve(P.mouth, n, FS, Math.max(duration, 0.3));
  const s1 = new SVF(FS), s2 = new SVF(FS);
  const peak1 = (10 ** (22 / 20) - 1) * (0.82 + 0.32 * v), peak2 = (10 ** (12 / 20) - 1) * (0.75 + 0.45 * v);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) { s1.set(f1[i], P.q); s2.set(f2[i], P.q * 0.8); }
    let s = u[i];
    s1.tick(s); s += peak1 * s1.k * s1.bp;
    s2.tick(s); s += peak2 * s2.k * s2.bp;
    y[i] = s;
  }
  // Sound leaving the lips: pressure follows the change of flow.
  for (let i = n - 1; i > 0; i--) y[i] = (y[i] - y[i - 1]) * FS / (2 * Math.PI * Math.sqrt(110 * f0));
  y[0] = 0;

  const out = decimate(y, OS);
  // The finger flicking the tongue: a short tick.
  const bp = design('bp', 2500 + 1000 * r(), 1.5), m = Math.round(0.002 * SR);
  for (let i = 0; i < m; i++) out[i] += 40 * v * bp.step(r() * 2 - 1) * Math.sin(Math.PI * i / m) ** 2;
  design('hp', 50, 0.7).run(out);
  design('lp', 2400 + 3000 * v ** 1.3, 0.7).run(out);
  const g = OUT_GAIN * 1.2 * P.out * (0.36 + 0.64 * v ** 1.35);
  for (let i = 0; i < out.length; i++) out[i] *= g;
  // A fixed mouth resonance on a high harmonic of a low harp rings up more than the vowel presets;
  // such notes are turned down as a whole to the ceiling.
  ceilPeak([out], -3);
  return edges(out, 0.001, 0.02);
}
