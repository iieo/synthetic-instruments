import { SR, rng, midiToHz } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { biquad } from './drums/dsp.mjs';
import { pianoParams, promptLoss } from './piano/params.mjs';
import { strike } from './piano/hammer.mjs';
import { coupledModes } from './piano/unison.mjs';
import { bodyGain, bridgeLossMod, knock } from './piano/soundboard.mjs';
import { noiseBurst } from './harpsichord/board.mjs';

export const meta = { name: 'Honky-Tonk Piano', range: [21, 105], presets: ['saloon', 'barrelhouse', 'tack', 'upright'] };

export const RANGE = { velocity: [0.01, 1], duration: [0, 20] };

// spread: how far the unison strings of one key have drifted apart (cents, before removing the mean).
// felt: stiffness factor of the hammer against a new grand-piano felt. pExp: Hertz exponent of the
// contact. tone: [high-shelf gain dB] of the case. level: dB so the presets match.
const PRESETS = {
  saloon: { spread: 12, felt: 3, pExp: 2.4, tone: 1.5, level: 0.3, tacks: 0 },
  barrelhouse: { spread: 24, felt: 5, pExp: 2.3, tone: 3, level: -0.4, tacks: 0 },
  tack: { spread: 8, felt: 14, pExp: 1.9, tone: 4, level: -4.4, tacks: 1 },
  upright: { spread: 3.5, felt: 1.6, pExp: 2.6, tone: 0, level: 0.4, tacks: 0 },
};

const OUT_GAIN = 2.2e-3;
const KNOCK_GAIN = 2.5e-7;
const AFTER_RATIO = 0.3;
const LEVEL = 3.5;

function num(name, v, def, [lo, hi]) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`honky-tonk: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}

// How the strings of one key have drifted, in cents with zero mean. It belongs to the key and the
// preset, not to the seed: the piano is out of tune the same way every time it is played.
export function unisonCents(midi, nStrings, spread) {
  if (nStrings === 1) return [0];
  const r = rng(midi * 104729 + 7);
  r();
  const raw = nStrings === 2
    ? [-(0.6 + 0.4 * r()), 0.6 + 0.4 * r()]
    : [-(0.55 + 0.45 * r()), 0.5 * (r() - 0.5), 0.55 + 0.45 * r()];
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  return raw.map((x) => (x - mean) * spread / 2);
}

export function render({ midi = 60, velocity = 0.8, duration = 1, preset = 'saloon', seed = 1 } = {}) {
  if (preset == null) preset = 'saloon';
  const S = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!S) throw new Error(`honky-tonk: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  midi = Math.round(num('midi', midi, 60, meta.range));
  const vel = num('velocity', velocity, 0.8, RANGE.velocity);
  const dur = num('duration', duration, 1, RANGE.duration);
  num('seed', seed, 1, [-Infinity, Infinity]);
  const r = rng(noteSeed(seed, [midi], `honky-tonk-${preset}`));

  // An upright: shorter, stiffer strings than the grand the parameters come from, a smaller board
  // that lets the strings ring less long, and no stretched tuning: the centre of each unison sits on
  // equal temperament (A = 440 Hz).
  const G = pianoParams(midi);
  const B = G.B * 1.5;
  const L = G.L * 0.72;
  const f0 = midiToHz(midi) / Math.sqrt(1 + B);
  const P = {
    ...G, B, L, f0, mu: G.T / (2 * L * f0) ** 2, T60: G.T60 * 0.55,
    mH: G.mH * 0.85, p: S.pExp, K: G.K * S.felt ** (midi > 80 ? 1 - (midi - 80) / 50 : 1) * 1e-3 ** (G.p - S.pExp),
  };
  const Ns = P.nStrings;

  const fMax = Math.min(16000, 0.45 * SR);
  const freq = [];
  for (let n = 1; n <= 200; n++) {
    const f = n * P.f0 * Math.sqrt(1 + P.B * n * n);
    if (f > fMax) break;
    freq.push(f);
  }
  const N = freq.length;
  const beta = P.beta * (1 + 0.03 * gauss(r));
  const omega = Float64Array.from(freq, (f) => 2 * Math.PI * f);
  const phi = Float64Array.from(freq, (_, i) => Math.sin((i + 1) * Math.PI * beta));
  // A small upright board radiates the low bass even worse than a grand's.
  const small = (f) => 1 / Math.sqrt(1 + (75 / f) ** 2);
  const weights = Float64Array.from(freq, (f, i) => (i % 2 ? -1 : 1) * (i + 1) * Math.PI * Ns * P.T / P.L * bodyGain(f) * small(f) * OUT_GAIN);
  // Hammer speed in m/s. A little less spread than the grand: a worn action has less pianissimo.
  const v0 = 0.3 + 4.7 * vel ** 1.7;

  const hit = strike({ omega, phi, modalMass: Ns * P.mu * P.L / 2, weights, mH: P.mH, K: P.K, p: P.p, v0 });
  const t0 = 1 + hit.nWin;

  const detune = unisonCents(midi, Ns, S.spread).map((c) => c + 0.3 * gauss(r));
  const Bk = detune.map(() => P.B * (1 + 0.02 * gauss(r)));
  const share = detune.map(() => { const m = 1 + 0.06 * gauss(r), ph = 0.05 * gauss(r); return [m * Math.cos(ph), m * Math.sin(ph)]; });
  const shareSum = share.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
  const polAmp = detune.map(() => 0.03 + 0.06 * r());
  const polShift = detune.map(() => (r() < 0.5 ? -1 : 1) * 2 * Math.PI * (0.05 + 0.3 * r()));
  const polPhase = detune.map(() => 2 * Math.PI * r());

  const comps = [];
  for (let n = 0; n < N; n++) {
    const f = freq[n], nn = (n + 1) * (n + 1);
    const sFast = promptLoss(P, f);
    const sInt = AFTER_RATIO * sFast;
    const g = (sFast - sInt) / Ns * bridgeLossMod(f);
    const c = [-g, 0];
    const Z = [hit.Zr[n] * weights[n], hit.Zi[n] * weights[n]];
    const den = shareSum[0] ** 2 + shareSum[1] ** 2;
    const zs = [(Z[0] * shareSum[0] + Z[1] * shareSum[1]) / den, (Z[1] * shareSum[0] - Z[0] * shareSum[1]) / den];
    const d = [], a0 = [];
    for (let k = 0; k < Ns; k++) {
      const wk = omega[n] * 2 ** (detune[k] / 1200) * Math.sqrt((1 + Bk[k] * nn) / (1 + P.B * nn));
      d.push([-sInt, wk - omega[n]]);
      let a = [zs[0] * share[k][0] - zs[1] * share[k][1], zs[0] * share[k][1] + zs[1] * share[k][0]];
      const pa = Math.hypot(...a) * polAmp[k] / Math.sqrt(1 + n / 8);
      const pr = [pa * Math.cos(polPhase[k] + n), pa * Math.sin(polPhase[k] + n)];
      a = [a[0] - pr[0], a[1] - pr[1]];
      a0.push(a);
      comps.push({ s: sInt * 1.15, w: wk + polShift[k] * (0.5 + r()), r: pr });
    }
    for (const { mu, r: res } of coupledModes(d, c, a0)) comps.push({ s: -mu[0], w: omega[n] + mu[1], r: res });
  }

  const relIdx = Math.max(t0, Math.round(dur * SR));
  const ramp = Math.round(0.03 * SR);
  const sDamp = P.hasDamper ? 6.91 / P.Tdamp : 0;
  let ref = 0;
  for (const cp of comps) ref += Math.hypot(...cp.r);
  const thr = ref * 10 ** (-90 / 20);
  let len = t0;
  for (const cp of comps) {
    const a = Math.hypot(...cp.r);
    if (a < thr) { cp.end = t0; continue; }
    const s = Math.max(cp.s, 0.05);
    let end = t0 + Math.ceil(Math.log(a / thr) / s * SR);
    if (P.hasDamper && end > relIdx) {
      const aRel = a * Math.exp(-s * (relIdx - t0) / SR);
      end = relIdx + ramp + Math.ceil(Math.max(0, Math.log(aRel / thr)) / (s + sDamp) * SR);
    }
    cp.end = end;
    len = Math.max(len, end);
  }
  len = Math.min(len, relIdx + Math.round(15 * SR));
  const fadeN = Math.round(0.03 * SR);
  len += fadeN;
  let out = new Float64Array(len);
  out.set(hit.out.subarray(0, Math.min(hit.out.length, len - 1)), 1);

  for (const cp of comps) {
    const end = Math.min(cp.end, len);
    if (end <= t0) continue;
    const e = Math.exp(-cp.s / SR);
    let cr = e * Math.cos(cp.w / SR), ci = e * Math.sin(cp.w / SR);
    let zr = cp.r[0], zi = cp.r[1];
    const relEnd = P.hasDamper ? Math.min(end, relIdx) : end;
    let i = t0;
    for (; i < relEnd; i++) {
      out[i] += zr;
      const nr = zr * cr - zi * ci; zi = zr * ci + zi * cr; zr = nr;
    }
    if (i >= end) continue;
    const q = Math.exp(-sDamp / (ramp * SR));
    let m = 1;
    for (let k = 0; k < ramp && i < end; k++, i++) {
      out[i] += zr;
      m *= q;
      const nr = (zr * cr - zi * ci) * m; zi = (zr * ci + zi * cr) * m; zr = nr;
    }
    const ed = Math.exp(-sDamp / SR);
    cr *= ed; ci *= ed;
    for (; i < end; i++) {
      out[i] += zr;
      const nr = zr * cr - zi * ci; zi = zr * ci + zi * cr; zr = nr;
    }
  }

  const kn = knock(hit.force, Math.min(len, Math.round(1.5 * SR)), KNOCK_GAIN * OUT_GAIN * 1e3);
  for (let i = 0; i + 1 < len && i < kn.length; i++) out[i + 1] += kn[i];

  // Upright case: a boxy midrange, subtle wooden-body warmth, hard (or tacked) hammers lift the top.
  out = biquad(out, 'peak', 190, 0.9, 1.2);
  out = biquad(out, 'peak', 520, 1, 2);
  if (S.tone) out = biquad(out, 'hshelf', 3500, 0.7, S.tone);
  out = biquad(out, 'hp', 35, 0.7);
  let pk = 0;
  for (let i = 0; i < Math.min(len, t0 + 4800); i++) pk = Math.max(pk, Math.abs(out[i]));
  if (S.tacks) noiseBurst(out, 1, Math.round(0.0015 * SR), 0.35 * pk * (0.4 + 0.6 * vel), 2500, 11000, r);
  // Key and action: the wooden key hits the rail, later the damper falls back.
  noiseBurst(out, 1, Math.round(0.01 * SR), 0.03 * pk, 60, 700, r);
  if (P.hasDamper && relIdx < len) noiseBurst(out, relIdx, Math.round(0.015 * SR), 0.015 * pk, 100, 1500, r);

  // Subtle saloon-room early reflections for natural acoustic air.
  const d1 = Math.round(0.011 * SR), d2 = Math.round(0.019 * SR), d3 = Math.round(0.028 * SR);
  const dry = Float64Array.from(out);
  let rLp = 0;
  for (let i = 0; i < len; i++) {
    const refl = (i >= d1 ? 0.14 * dry[i - d1] : 0) + (i >= d2 ? 0.09 * dry[i - d2] : 0) + (i >= d3 ? 0.06 * dry[i - d3] : 0);
    rLp += 0.3 * (refl - rLp);
    out[i] = dry[i] + rLp;
  }

  const gain = LEVEL * 10 ** (S.level / 20);
  for (let i = 0; i < len; i++) {
    const s = out[i] * gain;
    out[i] = Math.abs(s) > 0.86 ? Math.sign(s) * (0.86 + 0.08 * Math.tanh((Math.abs(s) - 0.86) / 0.08)) : s;
  }
  for (let k = 0; k < fadeN; k++) out[len - fadeN + k] *= 0.5 + 0.5 * Math.cos(Math.PI * (k + 1) / fadeN);
  out[0] = 0;
  return out;
}
