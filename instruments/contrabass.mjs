import { makeInstrument } from './strings-bowed/expression.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';

export const meta = {
  name: 'Double Bass (bowed waveguide)', range: [28, 67],
  presets: ['arco', 'marcato', 'sul-tasto'], vibrato: ['on', 'off'],
};

// Body of an orchestral double bass (body length about 110 cm): the air mode lies near 60 Hz,
// the main corpus modes between 95 and 150 Hz, so the lowest octave (E1 at 41 Hz) is carried by
// its harmonics. Values are orders of magnitude from the literature, not one measured instrument.
const modes = [
  { f: 61, q: 10, g: 0.7 },   // A0
  { f: 96, q: 14, g: 0.9 },   // B1-
  { f: 118, q: 16, g: 1.0 },
  { f: 146, q: 18, g: 0.9 },  // B1+
  { f: 190, q: 20, g: 0.55 },
  { f: 240, q: 22, g: 0.5 },
  { f: 300, q: 24, g: 0.4 },
  { f: 380, q: 26, g: 0.35 },
];

const body = {
  modes,
  dense: {
    from: 420, to: 3600, count: 24, q: 18,
    envelope: (f) => 0.1 + 1.0 * Math.exp(-0.5 * (Math.log2(f / 1100) / 0.55) ** 2),
  },
  lowpassHz: 2600, lowpassOrder: 2,
  seed: 41,
};

export const config = {
  beta: 0.13,
  vMin: 0.06, vMax: 0.34,
  pressure: 0.75,
  attack: 0.16,
  muS: 0.8, muD: 0.3, v0: 0.25,
  hfLoss: 0.66,
  t60: 3.2, t60Release: 0.6,
  bowNoise: 0.04,
  torsion: 0.4, torsionSpeed: 5, torsionLoss: 0.6,
  vibrato: { rate: 4.9, cents: 15, delay: 0.4, ramp: 0.55 },
  body,
  highpassHz: 36, highpassStages: 2,
  gain: 0.22,
  tail: 0.8,
};

// Sul tasto: the bow over the end of the fingerboard (beta 0.26) excites fewer upper partials,
// with a softer force; the tone is round and breathy.
export const tastoConfig = {
  ...config,
  beta: 0.26, pressure: 0.55, hfLoss: 0.75, bowNoise: 0.06,
  gain: 0.3,
};

// Marcato: heavier bow, quicker start, the stroke ends short of the written length.
export const marcatoConfig = {
  ...config,
  pressure: 0.95, attack: 0.07,
  gain: 0.2,
};

const INST = {
  arco: makeInstrument(config),
  marcato: makeInstrument(marcatoConfig),
  'sul-tasto': makeInstrument(tastoConfig),
};

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`contrabass: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function onOff(name, v, def) {
  if (v === undefined || v === null) return def;
  if (v === true || v === 'on') return true;
  if (v === false || v === 'off') return false;
  throw new Error(`contrabass: ${name} must be 'on' or 'off', got ${String(v)}`);
}

/**
 * One note. `preset` 'arco' | 'marcato' | 'sul-tasto', `vibrato` 'on' | 'off'.
 */
export function render({ midi = 40, velocity = 0.8, duration = 1.5, seed = 1, preset = 'arco', vibrato = 'on' } = {}) {
  if (preset == null) preset = 'arco';
  if (typeof preset !== 'string' || !Object.hasOwn(INST, preset)) {
    throw new Error(`contrabass: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  }
  midi = Math.round(num('midi', midi, 40, ...meta.range));
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  let dur = num('duration', duration, 1.5, 0.05, 20);
  seed = num('seed', seed, 1, -Infinity, Infinity);
  const vib = onOff('vibrato', vibrato, true);
  if (preset === 'marcato') dur = Math.min(dur, 0.32);
  const s = noteSeed(seed, [midi], `contrabass-${preset}`) % 1000003;
  return INST[preset].render({ midi, velocity: vel, duration: dur, seed: s, vibrato: vib });
}

// Phrase rendering with legato and bow changes, see docs/contrabass.md.
export function renderPhrase(opts) {
  const p = opts && opts.preset;
  return (Object.hasOwn(INST, p ?? '') ? INST[p] : INST.arco).renderPhrase(opts);
}
