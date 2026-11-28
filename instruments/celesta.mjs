import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, noteSeed, dcBlock } from './synth/dsp.mjs';
import {
  freeFreeRatios, freeFreeShape, hertzPulse, contactTime, addMode, resonate, decayLength, fadeTail,
  jitter, lerp, logInterp,
} from './mallets/core.mjs';
import { noiseBurst } from './harpsichord/board.mjs';

export const meta = { name: 'Celesta', range: [60, 108], presets: ['standard', 'pedal', 'soft', 'hard'] };

export const RANGE = { velocity: [0.01, 1], duration: [0.02, 20] };

// Felt hammer per preset: contact time at C4 for a medium stroke, Hertz exponent of the felt, and
// whether the dampers are lifted (pedal).
const PRESETS = {
  standard: { t0: 0.75e-3, p: 2.6, pedal: false },
  pedal: { t0: 0.75e-3, p: 2.6, pedal: true },
  soft: { t0: 1.25e-3, p: 3.0, pedal: false },
  hard: { t0: 0.4e-3, p: 2.2, pedal: false },
};

// Fixed output scale, set so that the loudest note at velocity 1 peaks near -3 dBFS.
const OUT_GAIN = 0.36;

const FUND_T60 = [[261, 5.5], [523, 4.2], [1046, 3.0], [2093, 1.8], [4186, 1.0]];
const WEIGHTS = [1, 0.55, 0.6, 0.35, 0.2];

function num(name, v, def, [lo, hi]) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`celesta: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

// Magnitude of the force pulse's spectrum at f, relative to its total impulse.
function pulseGain(force, f) {
  let re = 0, im = 0, sum = 0;
  for (let i = 0; i < force.length; i++) {
    const w = (2 * Math.PI * f * i) / SR;
    re += force[i] * Math.cos(w); im += force[i] * Math.sin(w); sum += force[i];
  }
  return Math.hypot(re, im) / sum;
}

export function render({ midi = 60, velocity = 0.8, duration = 1, preset = 'standard', seed = 1 } = {}) {
  if (preset == null) preset = 'standard';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`celesta: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  midi = Math.round(num('midi', midi, 60, meta.range));
  const vel = num('velocity', velocity, 0.8, RANGE.velocity);
  const dur = num('duration', duration, 1, RANGE.duration);
  num('seed', seed, 1, [-Infinity, Infinity]);
  const rand = rng(noteSeed(seed, [midi], `celesta-${preset}`));

  const f1 = midiToHz(midi);
  const u = (midi - 60) / 48;
  // The hammer strikes the plate off-centre so the shimmering 2nd mode speaks cleanly on firmer hits.
  const xs = 0.39 + 0.03 * rand();
  const speed = 0.04 + 0.96 * vel ** 1.48;
  // Small hammers in the treble: shorter contact, and felt stiffens nonlinearly with velocity.
  const contact = contactTime(P.t0 * (261.6 / f1) ** 0.45, P.p, 0.22 + 1.35 * vel ** 1.3);
  const force = hertzPulse(contact, P.p, speed);
  // Level compensation for the felt's low-pass at the fundamental, so the register stays even.
  const comp = Math.min(16, 1 / pulseGain(force, f1)) * (f1 / 261.6) ** 0.06;

  const T1 = logInterp(FUND_T60, f1);
  const modes = [];
  const overVel = 0.28 + 1.15 * vel ** 1.5;
  freeFreeRatios.slice(0, WEIGHTS.length).forEach((r, n) => {
    const f = f1 * r * (n === 0 ? 1 : jitter(rand, 0.005));
    if (f > 19000) return;
    const tau = n === 0 ? T1 / 6.91 : (2200 * (f / 2000) ** -0.3) / (Math.PI * f);
    const radiation = n === 0 ? 1 : (Math.sqrt(r) * overVel) / (1 + (f / 11000) ** 2);
    const amp = (freeFreeShape(n, xs) / 2) * WEIGHTS[n] * radiation * jitter(rand, 0.06);
    modes.push({ f, tau, amp });
    // Subtle plate-asymmetry / resonator doublet on the lowest two modes for living shimmer.
    if (n <= 1) {
      const splitCents = n === 0 ? 2.8 + 2.4 * rand() : 4.5 + 4.5 * rand();
      modes.push({ f: f * 2 ** (splitCents / 1200), tau: tau * 1.15, amp: amp * (n === 0 ? 0.26 : 0.32) });
    }
  });

  const start = 1;
  const relIdx = P.pedal ? Infinity : start + Math.round(dur * SR);
  const tauDamped = lerp(0.045, 0.025, u);
  const ring = decayLength(modes.map((m) => m.tau), 60, 14);
  const len = Math.ceil((P.pedal ? ring : Math.min(ring, dur + 0.45)) * SR) + start;
  const pad = new Float64Array(start + force.length);
  pad.set(force, start);

  const bar = new Float64Array(len);
  for (const m of modes) addMode(bar, pad, { ...m, tauDamped, dampAt: relIdx });

  // Wooden resonator box under each plate, tuned to the plate's fundamental.
  const box = resonate(bar, f1, 24, 1.05);
  const out = new Float64Array(len);
  for (let i = 0; i < len; i++) out[i] = bar[i] + box[i];

  // Key bottoming out, the hammer shank, and the damper felt landing again on release.
  noiseBurst(out, start, Math.round(0.008 * SR), 0.004 * speed, 70, 900, rand);
  if (relIdx < len) noiseBurst(out, relIdx, Math.round(0.012 * SR), 0.002, 200, 2200, rand);

  // Subtle wooden cabinet & room air early reflections.
  const d1 = Math.round(0.011 * SR), d2 = Math.round(0.019 * SR), d3 = Math.round(0.031 * SR);
  const dry = Float64Array.from(out);
  let rLp = 0;
  for (let i = 0; i < len; i++) {
    const refl = (i >= d1 ? 0.16 * dry[i - d1] : 0) + (i >= d2 ? 0.11 * dry[i - d2] : 0) + (i >= d3 ? 0.07 * dry[i - d3] : 0);
    rLp += 0.28 * (refl - rLp);
    out[i] = dry[i] + rLp;
  }

  const g = OUT_GAIN * comp;
  for (let i = 0; i < len; i++) out[i] *= g;
  dcBlock(out, 20);
  for (let i = 0; i < len; i++) {
    const s = out[i];
    if (Math.abs(s) > 0.82) out[i] = Math.sign(s) * (0.82 + 0.08 * Math.tanh((Math.abs(s) - 0.82) / 0.08));
  }
  fadeTail(out, 0.04);
  out[0] = 0;
  return out;
}
