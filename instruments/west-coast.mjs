import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, SVF, decimate, dcBlock, fadeIn, fadeOut, ceilPeak, noteSeed } from './synth/dsp.mjs';

const OS = 4, FS = SR * OS;

// Five parallel folding cells. Each cell stays silent below its threshold and adds a straight line
// above it, so the summed transfer curve is piecewise linear with alternating slopes. The slopes
// are uneven, as with the real resistor values, which keeps the folds from being perfectly regular.
const THRESH = [0.6, 1.8, 3.0, 4.2, 5.4];
const SLOPES = [1, -1.15, 1.05, -0.95, 0.9, -0.85];
const CELLS = THRESH.map((e, k) => [e, SLOPES[k + 1] - SLOPES[k]]);

export function foldCurve(x) {
  const a = Math.abs(x), s = x < 0 ? -1 : 1;
  let y = SLOPES[0] * a;
  for (const [e, c] of CELLS) if (a > e) y += c * (a - e);
  return s * y;
}

// Antiderivative of foldCurve, for first-order antiderivative antialiasing.
function foldInt(x) {
  const a = Math.abs(x);
  let y = 0.5 * SLOPES[0] * a * a;
  for (const [e, c] of CELLS) if (a > e) y += 0.5 * c * (a - e) * (a - e);
  return y;
}

// ratio: modulator frequency over carrier; index: peak linear-FM index at full vactrol; fold: 0..1
// folder drive; sym: offset into the folder (even harmonics); strike: trigger pulse length in s (0 =
// held gate); on/off: vactrol time constants; lfo: slow fold sweep for the drone.
const PRESETS = {
  bongo: { ratio: 1, index: 0.5, fold: 0.22, sym: 0.12, strike: 0.003, on: 0.0015, off: 0.035, lpg: 'combo', gain: 1.25 },
  pluck: { ratio: 2, index: 1.2, fold: 0.5, sym: 0.05, strike: 0.004, on: 0.002, off: 0.09, lpg: 'combo', gain: 1.3 },
  bell: { ratio: 3.5, index: 1.6, fold: 0.15, sym: 0, strike: 0.003, on: 0.0015, off: 0.25, lpg: 'combo', gain: 1.25 },
  drone: { ratio: 1, index: 0.8, fold: 0.55, sym: 0.08, strike: 0, on: 0.02, off: 0.05, lpg: 'lowpass', lfo: 0.13, gain: 0.9 },
};

export const meta = { name: 'West-Coast-Synth', range: [24, 96], presets: Object.keys(PRESETS), lpg: ['combo', 'lowpass', 'vca'] };

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`west-coast: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

/**
 * Complex oscillator into a wavefolder into a low-pass gate. The plucked presets ping the vactrol
 * once and ring out on their own, the drone holds the gate for `duration`. `fold` (0..1) overrides
 * the folder drive, `lpg` ('combo', 'lowpass', 'vca') the gate mode. Mono.
 */
export function render({
  midi = 60, velocity = 0.8, duration = 1, seed = 1, preset = 'bongo', fold, lpg,
} = {}) {
  if (preset == null) preset = 'bongo';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`west-coast: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  midi = num('midi', midi, 60, ...meta.range);
  const vel = num('velocity', velocity, 0.8, 0, 1);
  const dur = num('duration', duration, 1, 0.02, 30);
  num('seed', seed, 1, -Infinity, Infinity);
  const fd = num('fold', fold, P.fold, 0, 1);
  const mode = lpg == null ? P.lpg : lpg;
  if (!meta.lpg.includes(mode)) throw new Error(`west-coast: unknown lpg mode ${lpg}, use one of ${meta.lpg.join(', ')}`);

  const rand = rng(noteSeed(seed, [midi], `west-coast-${preset}`));
  const f0 = midiToHz(midi), fm = f0 * P.ratio;
  const gateEnd = P.strike ? P.strike : dur;
  const level = 0.05 + 0.95 * vel ** 1.3;
  // The vactrol cannot ring longer than this; the loop stops once the cell is 60 dB down.
  const maxN = Math.round((gateEnd + 3) * FS);
  const x = new Float64Array(maxN);
  const filt = new SVF(FS);
  const kOn = 1 / (P.on * FS);
  const drive = 0.5 + 6.5 * fd * (0.35 + 0.8 * vel);
  const lpgOct = 6.0 + 3.4 * vel;
  let g = 0, pc = rand(), pm = rand(), lfoPh = rand(), prevIn = 0, prevG = 0, n = maxN;
  for (let i = 0; i < maxN; i++) {
    const t = i / FS;
    // Vactrol: the LED lights the cell quickly; the cell recovers slowly, and slower the darker it
    // gets, so the tail stretches out like a struck object.
    const c = t < gateEnd ? level : 0;
    if (c > g) g += (c - g) * kOn;
    else g -= g / (P.off * FS * (1 + 2.5 * (1 - g / level)));
    if (t > gateEnd && g < 1e-3 * level) { n = i; break; }

    pm += fm / FS; if (pm >= 1) pm -= 1;
    const mod = Math.sin(2 * Math.PI * pm);
    const idx = P.index * (P.strike ? Math.min(1, g / level) : 1);
    pc += f0 * (1 + idx * mod) / FS;
    pc -= Math.floor(pc);
    const car = Math.sin(2 * Math.PI * pc);

    let dr = drive * (P.strike ? 0.55 + 0.45 * g / level : 1);
    if (P.lfo) { lfoPh += P.lfo / FS; dr *= 0.75 + 0.25 * Math.sin(2 * Math.PI * lfoPh); }
    const u = dr * (car + P.sym);
    const du = u - prevIn;
    const folded = Math.abs(du) > 1e-7 ? (foldInt(u) - foldInt(prevIn)) / du : foldCurve(0.5 * (u + prevIn));
    prevIn = u;
    const sig = folded / Math.max(0.6, Math.min(dr, 1.2));

    // Low-pass gate: the same cell sets the cutoff of a two-pole filter and the level.
    const gs = 0.5 * (g + prevG) / level; prevG = g;
    let y;
    if (mode === 'vca') y = sig * gs * level;
    else {
      if ((i & 7) === 0) filt.set(45 * 2 ** (lpgOct * Math.min(1, gs ** 0.7)), 0.6);
      y = filt.tick(sig) * (mode === 'combo' ? gs * level : Math.min(1, 5 * gs) * level);
    }
    x[i] = y;
  }
  const out = decimate(x.subarray(0, n), OS);
  dcBlock(out, 15);
  for (let i = 0; i < out.length; i++) out[i] *= P.gain * 1.15;
  fadeIn([out], 0.0005);
  fadeOut([out], 0.005);
  ceilPeak([out], -1);
  return out;
}
