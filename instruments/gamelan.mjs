import { SR, rng } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import {
  freeFreeShape, hertzPulse, contactTime, addMode, resonate, decayLength, fadeTail, contactNoise, airRolloff,
} from './mallets/core.mjs';

// Scale degrees in cents above degree 1, after measured Central Javanese sets; every gamelan has
// its own tuning (embat), these are one typical example.
export const SCALES = {
  pelog: { 1: 0, 2: 120, 3: 270, 4: 540, 5: 670, 6: 785, 7: 950 },
  slendro: { 1: 0, 2: 231, 3: 474, 5: 717, 6: 955 },
};
// Which degree each key plays (C, C#, D, ..., B). Pelog lies on the white keys, slendro on
// C D E G A, matching the Javanese numbers 1 2 3 5 6. Every other key repeats the degree below.
const KEYS = {
  pelog: [1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6, 7],
  slendro: [1, 1, 2, 2, 3, 3, 3, 5, 5, 6, 6, 6],
};
// Degree 1 of the octave starting at MIDI 60 sits on C4; gamelan octaves are slightly wide.
export const DEGREE1_HZ = 261.626;
export const OCTAVE_CENTS = 1212;

export const meta = {
  name: 'Gamelan', range: [43, 91], presets: ['gender', 'saron', 'bonang'], tuning: ['pelog', 'slendro'],
  ranges: { gender: [48, 84], saron: [43, 91], bonang: [48, 84] },
};

/** Scale degree and frequency (Hz) of a MIDI key in the given tuning. */
export function scaleTone(midi, tuning = 'pelog') {
  const m = Math.round(midi), pc = ((m % 12) + 12) % 12, oct = Math.floor(m / 12) - 5;
  const degree = KEYS[tuning][pc];
  return { degree, octave: oct, hz: DEGREE1_HZ * 2 ** ((SCALES[tuning][degree] + oct * OCTAVE_CENTS) / 1200) };
}

// Modes as [ratio, weight], strike point on the key, mallet contact (s) and Hertz exponent, T60 of
// the fundamental at 300 Hz and its slope, quality factor of the upper modes at 1 kHz.
const KINDS = {
  // Thin key with a thickened centre, hung over a bamboo tube; padded disc mallet slightly off centre.
  gender: { ratios: [1, 2.66, 5.12, 8.3], weights: [1, 1.05, 0.75, 0.45], x: 0.40, t0: 1.2e-3, p: 2.3, t60: 4.2, slope: -0.55, q: 1700, tube: 26, tick: 0.025 },
  // Thick key resting on the trough, hard wooden mallet off the centre.
  saron: { ratios: [1, 2.6, 4.92, 7.6], weights: [1, 0.75, 0.55, 0.35], x: 0.36, t0: 0.38e-3, p: 1.6, t60: 2.8, slope: -0.45, q: 900, box: true, tick: 0.1 },
  // Kettle gong: the boss moves on the elastic top as one mode; the shoulder and wall add weak,
  // split pairs of shell modes. Struck on the boss with a string-wrapped stick.
  bonang: { ratios: [1, 1.47, 2.38, 2.76, 3.9, 4.62], weights: [1, 0.14, 0.34, 0.28, 0.14, 0.09], t0: 1.5e-3, p: 2.3, t60: 2.6, slope: -0.4, q: 500, pot: true, tick: 0.03 },
};
const GAIN = { gender: 0.44, saron: 0.48, bonang: 0.46 };
const DAMPED_TAU = 0.07;

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`gamelan: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

function voice(K, f1, vel, dampAt, rand) {
  const modes = [];
  const upperVel = 0.28 + 1.55 * vel ** 1.4;
  const rollHz = 3200 + 8200 * vel;
  K.ratios.forEach((r, n) => {
    const f = f1 * r * (n ? 1 + 0.006 * (rand() - 0.5) : 1);
    if (f > 0.42 * SR) return;
    const tau = n ? K.q * (f / 1000) ** -0.25 / (Math.PI * f) : (K.t60 * (f1 / 300) ** K.slope) / 6.91;
    const shape = K.pot ? 1 : freeFreeShape(n, K.x + 0.03 * (rand() - 0.5)) / 2;
    const amp = shape * K.weights[n] * (n ? upperVel : 1) * (1 + 0.1 * (rand() - 0.5)) * airRolloff(f, rollHz, 2);
    if (K.pot && n) {
      const split = 0.002 + 0.004 * rand(), th = 2 * Math.PI * rand();
      modes.push({ f, tau, amp: amp * Math.cos(th) }, { f: f * (1 + split), tau, amp: amp * Math.sin(th) });
    } else modes.push({ f, tau, amp });
  });
  const speed = 0.08 + 0.92 * vel ** 1.12;
  const contact = Math.max(0.11e-3, contactTime(K.t0 * (1.4 - 0.72 * vel) * (300 / f1) ** 0.2, K.p, speed));
  const force = hertzPulse(contact, K.p, speed);
  const natural = decayLength(modes.map((m) => m.tau), 60, 9);
  const len = Math.ceil(Math.min(natural, dampAt / SR + 0.6) * SR);
  const out = new Float64Array(len), fund = new Float64Array(len);
  addMode(fund, force, { ...modes[0], tauDamped: DAMPED_TAU, dampAt });
  for (const m of modes.slice(1)) addMode(out, force, { ...m, tauDamped: DAMPED_TAU, dampAt });
  if (K.tube) {
    const tube = resonate(fund, f1 * 1.003, K.tube, 1);
    for (let i = 0; i < len; i++) out[i] = out[i] * 1.85 + 0.55 * fund[i] + 0.78 * tube[i];
  } else for (let i = 0; i < len; i++) out[i] += fund[i];
  if (K.box) {
    // The wooden trough is a long box with a broad air resonance and a few wall modes.
    const a = resonate(out, 240, 3, 0.5), b = resonate(out, 610, 5, 0.25);
    for (let i = 0; i < len; i++) out[i] += a[i] + b[i];
  }
  const tick = contactNoise(len, contact, K.tick * 1.4 * speed * (0.35 + 0.85 * vel), rand);
  for (let i = 0; i < tick.length; i++) out[i] += tick[i];
  return out;
}

/**
 * One stroke on a gamelan instrument. `preset`: 'gender', 'saron' or 'bonang'. `tuning`: 'pelog'
 * or 'slendro'; see scaleTone() for how keys map to scale degrees. `ombak` (Hz, 0..10): the two
 * instruments of a pair are tuned that far apart around the scale tone and both play the note, so
 * it beats at this rate; 0 plays a single instrument. `duration` is when the player damps the key.
 */
export function render({ midi, velocity = 0.8, duration = 3, seed = 1, preset = 'gender', tuning = 'pelog', ombak = 5 } = {}) {
  if (preset == null) preset = 'gender';
  if (tuning == null) tuning = 'pelog';
  if (typeof preset !== 'string' || !Object.hasOwn(KINDS, preset)) throw new Error(`gamelan: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  if (typeof tuning !== 'string' || !Object.hasOwn(SCALES, tuning)) throw new Error(`gamelan: unknown tuning ${tuning}, use one of ${meta.tuning.join(', ')}`);
  midi = Math.round(num('midi', midi, 60, ...meta.ranges[preset]));
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const dur = num('duration', duration, 3, 0.03, 30);
  const beat = num('ombak', ombak, 5, 0, 10);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [midi], `gamelan-${preset}-${tuning}`));
  const K = KINDS[preset];
  const f = scaleTone(midi, tuning).hz;
  const dampAt = Math.round(dur * SR);

  let out;
  if (beat > 0) {
    // Pengumbang (low) and pengisep (high); the two players never hit exactly together.
    const lag = Math.round((0.002 + 0.006 * rand()) * SR);
    const a = voice(K, f - beat / 2, vel * (0.95 + 0.05 * rand()), dampAt, rand);
    const b = voice(K, f + beat / 2, vel * (0.9 + 0.1 * rand()), dampAt - lag, rand);
    out = new Float64Array(Math.max(a.length, b.length + lag));
    for (let i = 0; i < a.length; i++) out[i] += 0.62 * a[i];
    for (let i = 0; i < b.length; i++) out[i + lag] += 0.62 * b[i];
  } else out = voice(K, f, vel, dampAt, rand);
  const g = GAIN[preset] * (f / 300) ** 0.3;
  for (let i = 0; i < out.length; i++) {
    const s = out[i] * g;
    out[i] = Math.abs(s) > 0.84 ? Math.sign(s) * (0.84 + 0.1 * Math.tanh((Math.abs(s) - 0.84) / 0.1)) : s;
  }
  return fadeTail(out, 0.04);
}
