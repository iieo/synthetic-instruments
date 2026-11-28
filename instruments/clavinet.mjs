import { SR, rng, midiToHz } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { biquad } from './drums/dsp.mjs';
import { logInterp } from './mallets/core.mjs';

export const meta = { name: 'Clavinet', range: [29, 88], presets: ['bright', 'mellow', 'full', 'phase', 'muted'] };

export const RANGE = { velocity: [0.01, 1], duration: [0.02, 20] };

// Pickup gains [lower (near the bridge), upper] and the tone switch. 'phase' runs both coils
// against each other, 'muted' pushes the foam strip of the mute slider onto the strings.
const PRESETS = {
  bright: { pickups: [1, 0], filter: 'brilliant', mute: false, level: -7.3 },
  mellow: { pickups: [0, 1], filter: 'soft', mute: false, level: 1.8 },
  full: { pickups: [1, 1], filter: 'medium', mute: false, level: -6 },
  phase: { pickups: [1, -1], filter: 'treble', mute: false, level: -6.8 },
  muted: { pickups: [1, 1], filter: 'medium', mute: true, level: -4.5 },
};

// Distance of the two coils from the bridge in metres.
const PICKUP_D = [0.045, 0.11];
const FMAX = 9500;
// Quadratic term of the magnetic pickup: the flux grows faster when the string comes closer.
const PICKUP_NL = 0.22;
const OUT_GAIN = 0.5;

const HELD_T60 = [[43.7, 6], [110, 4.5], [440, 2.6], [1320, 1.3]];

function num(name, v, def, [lo, hi]) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`clavinet: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function toneStack(y, filter) {
  // Coil resonance with the cable load, then the four tone tabs of the instrument.
  y = biquad(y, 'peak', 4300, 1.4, 4);
  y = biquad(y, 'lp', 7500, 0.6);
  if (filter === 'brilliant') return biquad(biquad(y, 'hp', 320, 0.6), 'hshelf', 2500, 0.7, 4);
  if (filter === 'treble') return biquad(biquad(y, 'hp', 190, 0.6), 'hshelf', 2500, 0.7, 2);
  if (filter === 'soft') return biquad(biquad(y, 'hp', 60, 0.7), 'lp', 1300, 0.65);
  return biquad(y, 'hp', 90, 0.7);
}

export function render({ midi = 60, velocity = 0.8, duration = 0.5, preset = 'full', seed = 1 } = {}) {
  if (preset == null) preset = 'full';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`clavinet: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  midi = Math.round(num('midi', midi, 60, meta.range));
  const vel = num('velocity', velocity, 0.8, RANGE.velocity);
  const dur = num('duration', duration, 0.5, RANGE.duration);
  num('seed', seed, 1, [-Infinity, Infinity]);
  const rand = rng(noteSeed(seed, [midi], `clavinet-${preset}`));

  const f0 = midiToHz(midi);
  const L = 0.7 * 2 ** (-(midi - 29) / 29.5);
  const B = Math.min(6e-4, 2e-5 * 2 ** ((midi - 29) / 14)) * (0.95 + 0.1 * rand());
  const h = 0.08 + 0.92 * vel ** 1.32;
  // The rubber tip flattens against the string: a harder blow makes the contact stiffer and brighter.
  const fc = 550 + 3400 * vel ** 1.3 * (0.95 + 0.1 * rand());
  const T1 = logInterp(HELD_T60, f0);
  const relT60 = 0.05 + 0.04 * (110 / f0) ** 0.3;
  // Rise time of the tangent pressing the string onto the anvil.
  const nRise = Math.max(3, Math.round(Math.min(0.00012 + 0.0003 * (1 - vel), 0.35 / f0) * SR));

  const nRel = Math.round(0.003 * SR);
  const t0 = 1;
  const rel = t0 + Math.round(dur * SR);
  const n = rel + Math.round((relT60 * 1.3 + 0.03) * SR) + nRel;
  // Coordinate along the string from the tangent (0) to the bridge (L).
  const sp = PICKUP_D.map((d) => Math.min(0.45, d / L));
  // Strike and release go into separate buffers, because the finger lets the key up more slowly
  // than the tangent hits: each gets its own smoothing below.
  const u = [new Float64Array(n), new Float64Array(n)], r = [new Float64Array(n), new Float64Array(n)];

  // Static part: the tangent holds the string up by h, the pickup sees the straight line to the bridge.
  for (let k = 0; k < 2; k++) {
    if (!P.pickups[k]) continue;
    for (let i = t0; i < n; i++) u[k][i] = h * sp[k];
    for (let i = rel; i < n; i++) r[k][i] = -h * sp[k];
  }

  for (let m = 1; ; m++) {
    const f = f0 * m * Math.sqrt((1 + B * m * m) / (1 + B));
    if (f > FMAX) break;
    // Initial shape relative to the new rest position is -h (1 - s/L), the sine series of a ramp.
    const c = (-2 * h / (m * Math.PI)) / Math.sqrt(1 + (f / fc) ** 2);
    const w = [0, 1].map((k) => (P.pickups[k] ? c * Math.sin(m * Math.PI * (1 - sp[k])) : 0));
    if (!w[0] && !w[1]) continue;
    let T = T1 / (1 + (f / 1800) ** 1.3);
    if (P.mute) T = Math.min(T, 0.32 / (1 + f / 700));
    const wr = (2 * Math.PI * f) / SR, d = Math.exp(-6.91 / (T * SR)), dRel = Math.exp(-6.91 / (Math.min(T, relT60) * SR));
    const cr = Math.cos(wr), ci = Math.sin(wr);
    const thr = 1e-5;
    let zr = 1, zi = 0, i = t0;
    for (; i < rel; i++) {
      u[0][i] += w[0] * zr; u[1][i] += w[1] * zr;
      const nr = (zr * cr - zi * ci) * d; zi = (zr * ci + zi * cr) * d; zr = nr;
      if (((i - t0) & 255) === 0 && Math.abs(c) * Math.hypot(zr, zi) < thr) { zr = 0; zi = 0; break; }
    }
    // Key up: the tangent leaves and the string springs back to its rest line, straight into the yarn.
    let kr = -1, ki = 0;
    for (i = rel; i < n; i++) {
      u[0][i] += w[0] * zr; u[1][i] += w[1] * zr;
      r[0][i] += w[0] * kr; r[1][i] += w[1] * kr;
      let nr = (zr * cr - zi * ci) * dRel; zi = (zr * ci + zi * cr) * dRel; zr = nr;
      nr = (kr * cr - ki * ci) * dRel; ki = (kr * ci + ki * cr) * dRel; kr = nr;
      if (((i - rel) & 255) === 255 && Math.abs(c) * Math.hypot(kr, ki) < thr && Math.abs(c) * Math.hypot(zr, zi) < thr) break;
    }
  }

  // The tangent's finite speed rounds the strike, the slower key release rounds the spring-back:
  // Hann-shaped smoothing kernels.
  const hann = (len) => {
    const k = new Float64Array(len);
    let sum = 0;
    for (let j = 0; j < len; j++) { k[j] = Math.sin((Math.PI * (j + 0.5)) / len) ** 2; sum += k[j]; }
    return k.map((v) => v / sum);
  };
  const kerA = hann(nRise), kerR = hann(nRel);
  const conv = (x, ker, i) => {
    let s = 0;
    for (let j = 0, lo = Math.min(i, ker.length - 1); j <= lo; j++) s += ker[j] * x[i - j];
    return s;
  };
  let y = new Float64Array(n);
  const nl = PICKUP_NL * (0.65 + 0.75 * vel);
  for (let k = 0; k < 2; k++) {
    const g = P.pickups[k];
    if (!g) continue;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const s = conv(u[k], kerA, i) + (i >= rel ? conv(r[k], kerR, i) : 0);
      const flux = s + nl * s * s;
      // The coil voltage is the time derivative of the flux.
      y[i] += g * (flux - prev) * (SR / (2 * Math.PI * 440));
      prev = flux;
    }
  }

  y = toneStack(y, P.filter);
  // Short treble strings put the fixed coils relatively further from the bridge; level that out.
  const gain = OUT_GAIN * 10 ** (P.level / 20) * (L / 0.7) ** 0.6;
  for (let i = 0; i < n; i++) {
    const s = y[i] * gain;
    y[i] = Math.abs(s) > 0.85 ? Math.sign(s) * (0.85 + 0.08 * Math.tanh((Math.abs(s) - 0.85) / 0.08)) : s;
  }
  const fade = Math.round(0.01 * SR);
  for (let i = 0; i < fade; i++) y[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
  y[0] = 0;
  return y;
}
