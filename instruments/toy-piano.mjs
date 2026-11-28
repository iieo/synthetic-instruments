import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, noteSeed, dcBlock } from './synth/dsp.mjs';
import {
  clampedFreeRatios, clampedFreeShape, hertzPulse, contactTime, addMode, decayLength, fadeTail,
  contactNoise, jitter, logInterp,
} from './mallets/core.mjs';
import { makeBody } from './strings-bowed/body.mjs';
import { noiseBurst } from './harpsichord/board.mjs';

export const meta = {
  name: 'Toy Piano', range: [60, 96], presets: ['upright', 'grand', 'plastic'], tuning: ['exact', 'toy'],
};

export const RANGE = { velocity: [0.01, 1] };

// Case modes in Hz with quality factor and gain. The rods sit on a metal rail screwed to the case,
// so almost all of the sound leaves through the thin wooden or plastic walls.
const PRESETS = {
  upright: {
    t60: 1, rattle: 0.03, gain: 0.5,
    body: makeBody({
      modes: [{ f: 185, q: 12, g: 0.5 }, { f: 335, q: 14, g: 0.8 }, { f: 540, q: 15, g: 0.8 }, { f: 820, q: 16, g: 0.7 }, { f: 1240, q: 18, g: 0.6 }],
      dense: { from: 1500, to: 9000, count: 18, q: 14, envelope: (f) => 0.55 * Math.exp(-0.5 * (Math.log2(f / 2600) / 1.2) ** 2) },
      direct: 0.45, lowpassHz: 9000, lowpassOrder: 1, seed: 4411,
    }),
  },
  grand: {
    t60: 1.4, rattle: 0.02, gain: 0.5,
    body: makeBody({
      modes: [{ f: 128, q: 12, g: 0.5 }, { f: 236, q: 14, g: 0.7 }, { f: 395, q: 15, g: 0.8 }, { f: 610, q: 16, g: 0.8 }, { f: 905, q: 18, g: 0.7 }, { f: 1330, q: 18, g: 0.6 }],
      dense: { from: 1600, to: 10000, count: 22, q: 16, envelope: (f) => 0.5 * Math.exp(-0.5 * (Math.log2(f / 2400) / 1.3) ** 2) },
      direct: 0.4, lowpassHz: 10000, lowpassOrder: 1, seed: 5521,
    }),
  },
  plastic: {
    t60: 0.55, rattle: 0.35, gain: 0.55,
    body: makeBody({
      modes: [{ f: 430, q: 8, g: 0.7 }, { f: 760, q: 9, g: 0.9 }, { f: 1320, q: 9, g: 0.8 }, { f: 2150, q: 10, g: 0.6 }],
      dense: { from: 2500, to: 8000, count: 12, q: 10, envelope: (f) => 0.45 * Math.exp(-0.5 * (Math.log2(f / 3200) / 0.9) ** 2) },
      direct: 0.35, lowpassHz: 7000, lowpassOrder: 2, seed: 6631,
    }),
  },
};

const OUT_GAIN = 1.85;
const FUND_T60 = [[261, 2.4], [523, 1.9], [1046, 1.4], [2093, 0.9]];
const WEIGHTS = [1, 0.8, 0.45, 0.25];

function num(name, v, def, [lo, hi]) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`toy-piano: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

// Fixed tuning error of each rod for tuning 'toy', in cents. It belongs to the key, not to the seed:
// the same toy piano is out of tune the same way every time.
export function toyCents(midi) {
  const r = rng(midi * 7919 + 13);
  r();
  return 14 * (2 * r() - 1);
}

/**
 * One key. A toy piano has no dampers, the rod rings until it dies away, so there is no duration.
 */
export function render({ midi = 72, velocity = 0.8, preset = 'upright', tuning = 'exact', seed = 1 } = {}) {
  if (preset == null) preset = 'upright';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`toy-piano: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  if (tuning == null) tuning = 'exact';
  if (!meta.tuning.includes(tuning)) throw new Error(`toy-piano: tuning must be 'exact' or 'toy', got ${String(tuning)}`);
  midi = Math.round(num('midi', midi, 72, meta.range));
  const vel = num('velocity', velocity, 0.8, RANGE.velocity);
  num('seed', seed, 1, [-Infinity, Infinity]);
  const rand = rng(noteSeed(seed, [midi], `toy-piano-${preset}`));

  const f1 = midiToHz(midi) * (tuning === 'toy' ? 2 ** (toyCents(midi) / 1200) : 1);
  // Struck close to the free end of the rod; every mode is near an antinode there.
  const xs = 0.82 + 0.06 * rand();
  const speed = 0.04 + 0.96 * vel ** 1.48;
  const contact = contactTime(0.55e-3, 1.8, 0.2 + 1.45 * vel ** 1.4);
  const force = hertzPulse(contact, 1.8, speed);

  const T1 = logInterp(FUND_T60, f1) * P.t60;
  const modes = [];
  const overVel = 0.25 + 1.25 * vel ** 1.5;
  clampedFreeRatios.slice(0, WEIGHTS.length).forEach((r, n) => {
    const f = f1 * r * (n === 0 ? 1 : jitter(rand, 0.012));
    if (f > 18000) return;
    const tau = n === 0 ? T1 / 6.91 : (2400 * P.t60 * (f / 2000) ** -0.3) / (Math.PI * f);
    const velScale = n === 0 ? 1 : overVel;
    const amp = (clampedFreeShape(n, xs) / 2) * WEIGHTS[n] * velScale * jitter(rand, 0.08) / (1 + (f / 12000) ** 2);
    // Two bending planes of a rod that is not perfectly round: a slightly higher twin for organic shimmer.
    const split = (n === 0 ? 3.5 + 4.5 * rand() : 6 + 14 * rand()) / 1200;
    modes.push({ f, tau, amp }, { f: f * 2 ** split, tau: tau * 1.18, amp: amp * (0.3 + 0.22 * rand()) });
  });
  // Asymmetric rail-mounting harmonic: louder strikes bend the rod against the rail, exciting 2*f1 & 3*f1.
  if (2 * f1 < 18000) {
    const railAmp = modes[0].amp * (0.02 + 0.45 * vel ** 1.7);
    modes.push({ f: 2 * f1 * jitter(rand, 0.004), tau: (T1 / 6.91) * 0.45, amp: railAmp });
  }
  if (3 * f1 < 18000) {
    const railAmp3 = modes[0].amp * (0.01 + 0.24 * vel ** 1.9);
    modes.push({ f: 3 * f1 * jitter(rand, 0.006), tau: (T1 / 6.91) * 0.3, amp: railAmp3 });
  }

  const start = 1;
  const len = Math.ceil(decayLength(modes.map((m) => m.tau), 60, 8) * SR) + start;
  const pad = new Float64Array(start + force.length);
  pad.set(force, start);
  const rod = new Float64Array(len);
  const fund = new Float64Array(len);
  addMode(fund, pad, modes[0]);
  for (let i = 0; i < len; i++) rod[i] = fund[i];
  for (const m of modes.slice(1)) addMode(rod, pad, m);

  // Loose rod on its rail: once the swing exceeds the play in the mounting it knocks against it,
  // a burst of noise on every peak of the fundamental until the rod has calmed down.
  if (P.rattle > 0) {
    let pk = 0;
    for (const v of fund) pk = Math.max(pk, Math.abs(v));
    const gap = 0.5 * pk / Math.max(0.3, speed) ** 0.5;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const over = Math.abs(fund[i]) - gap;
      lp = 0.6 * lp + 0.4 * (2 * rand() - 1);
      if (over > 0) rod[i] += P.rattle * over * lp;
    }
  }

  const tick = contactNoise(len, contact, 0.05 * speed, rand);
  for (let i = 0; i < len; i++) rod[i] += tick[i];
  // The plastic key hits its stop a few milliseconds before the hammer reaches the rod.
  noiseBurst(rod, start, Math.round(0.004 * SR), 0.03 * speed, 300, 3500, rand);

  const out = P.body(rod);
  // Subtle wooden-box / room early reflections.
  const d1 = Math.round(0.01 * SR), d2 = Math.round(0.017 * SR), d3 = Math.round(0.026 * SR);
  const dry = Float64Array.from(out);
  let rLp = 0;
  for (let i = 0; i < len; i++) {
    const refl = (i >= d1 ? 0.15 * dry[i - d1] : 0) + (i >= d2 ? 0.1 * dry[i - d2] : 0) + (i >= d3 ? 0.06 * dry[i - d3] : 0);
    rLp += 0.32 * (refl - rLp);
    out[i] = dry[i] + rLp;
  }
  const g = OUT_GAIN * P.gain * (261.6 / f1) ** -0.1;
  for (let i = 0; i < len; i++) out[i] *= g;
  dcBlock(out, 20);
  for (let i = 0; i < len; i++) {
    const s = out[i];
    if (Math.abs(s) > 0.82) out[i] = Math.sign(s) * (0.82 + 0.08 * Math.tanh((Math.abs(s) - 0.82) / 0.08));
  }
  fadeTail(out, 0.05);
  out[0] = 0;
  return out;
}
