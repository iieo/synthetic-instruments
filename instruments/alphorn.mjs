import { midiToHz } from '../lib/audio.mjs';
import { seedInt } from './synth/dsp.mjs';
import { lipVoice, checker, tableLookup } from './french-horn/lips.mjs';
import { TABLE, VS } from './alphorn/tuning.mjs';

// A wooden alphorn without valves or holes. It only has the natural tones of its tube: partial n
// sounds at exactly n times the pedal frequency. `key` names the pedal (fundamental) of the horn,
// F-sharp 1 for the common 3.4 m alphorn. Partials 2 to 16 are playable.
export const KEYS = { 'f#': 30, f: 29, g: 31, e: 28 };
const PARTIALS = { lo: 2, hi: 16 };

const BASE = {
  // Narrow at the mouthpiece, widening over the whole length to a 15 cm bell: a long cone with
  // a large bell, so the waves hardly steepen and the bell reflects up to a low cutoff.
  boreR: 0.0085, lipW: 0.014, stiff: 2.4e6, lam: 0.88, lamN: 0.8, qLip: 5, qHi: 7,
  nlLen: 0.4, gR: 0.94, bellFc: 650, bellQ: 0.6, lowRad: 0.3,
  p0: 600, p1: 4200, pSlope: 0.015, fRef: 185,
  kick: 1.3, over: 0.3, attack: 0.02,
  noise: 0.03, noiseLo: 200, noiseHi: 2400,
  vib: 0.4, vibRate: 4.6,
  wanderP: 0.055, wanderL: 0.0055, boreDrift: 0.0014, breathMod: 0.055,
  // Wood walls damp the upper partials more than brass does.
  rad: [['lp', 1800, 0.6], ['peak', 350, 0.8, 3]],
  dynLp: [380, 2300], dynLpTrack: 1.9,
  roomWet: 0.28, roomDamp: 1500,
  outLp: 6000,
  gain: 1, tilt: 0.25,
};

const PRESETS = {
  soft: BASE,
  // A call across the valley: stronger breath, the bell lets more of the upper partials out.
  call: { ...BASE, p0: 900, p1: 5200, pSlope: 0.004, nlLen: 0.9, rad: [['lp', 2800, 0.6], ['peak', 900, 1, 3]], dynLp: [650, 3400], outLp: 8000 },
};

export const meta = { name: 'Alphorn', range: [40, 80], presets: Object.keys(PRESETS), key: Object.keys(KEYS) };

// Output scale outside the feedback loop (does not change tuning), per preset, so the loudest note
// of each preset peaks near -3 dBFS.
const OUT_GAIN = { soft: 0.56, call: 0.42 };
const lookup = tableLookup(TABLE, VS);
// Model switches for calibration: `correct` applies the tuning table, `cents` forces a fixed
// correction, `over` overrides preset fields.
export const tune = { correct: true, cents: null, over: null };
const { num, velocity: vel, tongue: tng, choice } = checker('alphorn');

// The natural tone closest to `midi` (in cents) for a horn whose pedal is `key`.
export function naturalTone(midi, key = 'f#') {
  const pedal = KEYS[key];
  let n = Math.round(2 ** ((midi - pedal) / 12));
  n = Math.max(PARTIALS.lo, Math.min(PARTIALS.hi, n));
  for (const c of [n - 1, n + 1]) {
    if (c < PARTIALS.lo || c > PARTIALS.hi) continue;
    if (Math.abs(pedal + 12 * Math.log2(c) - midi) < Math.abs(pedal + 12 * Math.log2(n) - midi)) n = c;
  }
  return { n, midi: pedal + 12 * Math.log2(n) };
}

// Pitch (fractional midi) the alphorn actually plays for these arguments.
export function targetMidi({ midi = 66, key = 'f#' } = {}) {
  return naturalTone(Math.max(meta.range[0], Math.min(meta.range[1], midi)), key).midi;
}

/**
 * midi is moved to the nearest natural tone of the horn (partials 2 to 16 of the pedal in `key`).
 * preset: 'soft' | 'call'. key: 'f#' (default), 'f', 'g', 'e'.
 * velocity: 0..1 or [start, end]. vibrato: undefined = none, else 0..2. tongue: true, false or 0..1.
 */
export function render({ midi = 66, velocity = 0.7, duration = 1.5, seed = 1, preset = 'soft', key = 'f#', vibrato, tongue = 0.6 } = {}) {
  preset = choice('preset', preset, meta.presets, 'soft');
  key = choice('key', key, meta.key, 'f#');
  midi = num('midi', midi, 66, ...meta.range);
  duration = num('duration', duration, 1.5, 0.02, 30);
  const [v0, v1] = vel(velocity);
  const vib = vibrato === undefined || vibrato === null ? undefined : num('vibrato', vibrato, 0, 0, 2);
  const tg = tng(tongue);
  const s = seedInt(num('seed', seed, 1, -Infinity, Infinity));

  const { n, midi: m } = naturalTone(midi, key);
  const P = tune.over ? { ...PRESETS[preset], ...tune.over } : PRESETS[preset];
  const corr = tune.cents !== null ? () => tune.cents : tune.correct ? (v) => lookup(`${preset}:${key}`, n, v) : () => 0;
  const y = lipVoice({
    P, f: midiToHz(m), partial: n, v0, v1, duration, vibrato: vib, tongue: tg, corr,
    seed: Math.imul(s, 104729) + n * 131 + KEYS[key] * 17 + preset.length * 7919, fTop: midiToHz(KEYS['f#'] + 48),
  });
  const g = OUT_GAIN[preset];
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return y;
}
