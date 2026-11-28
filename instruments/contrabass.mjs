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
  { f: 61, q: 9, g: 0.95 },   // A0
  { f: 94, q: 11, g: 1.05 },  // B1-
  { f: 122, q: 12, g: 1.10 },
  { f: 152, q: 12, g: 0.95 }, // B1+
  { f: 195, q: 13, g: 0.65 },
  { f: 245, q: 14, g: 0.55 },
  { f: 310, q: 14, g: 0.40 },
  { f: 390, q: 15, g: 0.30 },
];

const body = {
  modes,
  direct: 0.14,
  dense: {
    from: 340, to: 2200, count: 20, q: 14,
    envelope: (f) => 0.06 + 0.36 * Math.exp(-0.5 * (Math.log2(f / 580) / 0.52) ** 2),
  },
  lowpassHz: 1850, lowpassOrder: 1,
  seed: 41,
};

export const config = {
  beta: 0.14,
  vMin: 0.03, vMax: 0.34, velExp: 1.55,
  pressure: 0.64,
  attack: 0.22, catchTime: 0.015, catchRatio: 0.36,
  muS: 0.8, muD: 0.3, v0: 0.25,
  hfLoss: 0.46, velHfLoss: 0.34,
  velLpMin: 260, velLpMax: 1950,
  t60: 3.2, t60Release: 0.6,
  bowNoise: 0.032,
  bowMod: 0.22, rosinAir: 0.012, rosinCatch: 0.028, roomMix: 0.14,
  torsion: 0.45, torsionSpeed: 5, torsionLoss: 0.6,
  vibrato: { rate: 4.8, cents: 15, delay: 0.18, ramp: 0.32 },
  body,
  highpassHz: 34, highpassStages: 1,
  gain: 0.20,
  tail: 0.7,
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
