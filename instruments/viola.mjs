import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { makeInstrument } from './strings-bowed/expression.mjs';
import { renderTwoPolarisations, pluckExcitation, dampCurve, fadeEdges } from './strings-plucked/string.mjs';
import { applyBody } from './strings-plucked/body.mjs';
import { highpass, lowpass, dcBlock } from './strings-plucked/filters.mjs';

export const meta = {
  name: 'Viola (bowed waveguide)', range: [48, 88],
  presets: ['arco', 'sul-ponticello', 'pizzicato'], vibrato: ['on', 'off'],
};

// The viola is about 15 % longer than the violin but tuned a fifth lower, so its body modes sit
// high relative to the strings: the air mode A0 near 230 Hz lies above the C string, which gives
// the weak, veiled low register and the nasal middle.
const modes = [
  { f: 228, q: 13, g: 0.95 },  // A0
  { f: 335, q: 15, g: 0.35 },  // CBR
  { f: 392, q: 16, g: 1.30 },  // B1-
  { f: 468, q: 17, g: 1.25 },  // B1+
  { f: 560, q: 18, g: 0.70 },
  { f: 650, q: 20, g: 0.65 },
  { f: 760, q: 20, g: 0.60 },
  { f: 880, q: 22, g: 0.48 },
];

const body = {
  modes,
  dense: {
    from: 950, to: 8000, count: 26, q: 16,
    envelope: (f) => 0.13 + 0.72 * Math.exp(-0.5 * (Math.log2(f / 2150) / 0.54) ** 2),
  },
  lowpassHz: 7500, lowpassOrder: 1,
  seed: 31,
};

export const config = {
  beta: 0.15,
  vMin: 0.022, vMax: 0.34, velExp: 1.58,
  pressure: 0.7,
  attack: 0.22, catchTime: 0.014, catchRatio: 0.28,
  muS: 0.8, muD: 0.3, v0: 0.25,
  hfLoss: 0.36, velHfLoss: 0.44,
  velLpMin: 900, velLpMax: 7800,
  t60: 2.0, t60Release: 0.4,
  bowNoise: 0.035,
  bowMod: 0.19, rosinAir: 0.012, rosinCatch: 0.030, roomMix: 0.17,
  torsion: 0.4, torsionSpeed: 5, torsionLoss: 0.6,
  vibrato: { rate: 5.4, cents: 17, delay: 0.22, ramp: 0.36 },
  body,
  highpassHz: 150, highpassStages: 2,
  gain: 0.38,
  tail: 0.55,
};

// Sul ponticello: the bow plays close to the bridge (beta 0.04) with a light force, the bridge
// reflection loses less treble and the radiation is less damped above 3 kHz. The upper partials
// dominate and the fundamental steps back, which gives the glassy, whistling colour.
export const ponticelloConfig = {
  ...config,
  beta: 0.04, pressure: 0.4, hfLoss: 0.1, velHfLoss: 0.25, bowNoise: 0.1,
  velLpMin: 2200, velLpMax: 12000,
  body: {
    ...body,
    lowpassHz: 12000, lowpassOrder: 1,
    dense: { ...body.dense, envelope: (f) => 0.15 + 0.8 * Math.exp(-0.5 * (Math.log2(f / 3500) / 0.7) ** 2) },
  },
  highpassHz: 380,
  gain: 0.13,
};

const arco = makeInstrument(config);
const ponticello = makeInstrument(ponticelloConfig);

const OPEN = [48, 55, 62, 69];
const PIZZ_MODES = [...modes.map((m) => [m.f, m.q, m.g]), [1250, 18, 0.25], [1900, 20, 0.2], [2600, 22, 0.15]];

function pizzicato({ midi, vel, dur, rand }) {
  const f0 = midiToHz(midi);
  let s = 0;
  for (let i = 0; i < OPEN.length; i++) if (OPEN[i] <= midi) s = i;
  const L = 2 ** (-(midi - OPEN[s]) / 12);
  // plucked over the end of the fingerboard, about a quarter of the open length from the bridge
  const beta = Math.min(0.45, (0.24 + 0.04 * rand()) / L);
  const ring = 0.6 + 1.0 * clamp(110 / f0, 0, 1);
  const length = Math.round((Math.min(dur, ring) + 0.35) * SR);
  const excite = pluckExcitation({ f0, beta, widthSec: (0.05 + 0.03 * (1 - vel)) / (2 * L * f0), noise: 0.02 * vel, rand });
  const amp = vel ** 1.3;
  for (let i = 0; i < excite.length; i++) excite[i] *= amp;
  const { out } = renderTwoPolarisations({
    f0, B: 2e-5, nDisp: 0, t60lo: ring, t60hi: 0.12, fh: 1800,
    excite, length, damp: dampCurve(length, Math.min(dur, ring), 0.06),
    angle: Math.PI * (0.18 + 0.08 * rand()), detuneCents: 0.4 + 0.4 * rand(), decayRatio: 0.65, weakGain: 0.5,
  });
  const y = applyBody(out, PIZZ_MODES, 0.25);
  highpass(140, 0.7).run(y);
  lowpass(5000, 0.7).run(y);
  dcBlock(y, 10);
  for (let i = 0; i < y.length; i++) y[i] *= 0.55;
  return fadeEdges(y, 0.0005, 0.03);
}

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`viola: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function onOff(name, v, def) {
  if (v === undefined || v === null) return def;
  if (v === true || v === 'on') return true;
  if (v === false || v === 'off') return false;
  throw new Error(`viola: ${name} must be 'on' or 'off', got ${String(v)}`);
}

/**
 * One note. `preset` 'arco' | 'sul-ponticello' | 'pizzicato', `vibrato` 'on' | 'off'.
 */
export function render({ midi = 60, velocity = 0.8, duration = 1, seed = 1, preset = 'arco', vibrato = 'on' } = {}) {
  if (preset == null) preset = 'arco';
  if (!meta.presets.includes(preset)) throw new Error(`viola: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  midi = Math.round(num('midi', midi, 60, ...meta.range));
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const dur = num('duration', duration, 1, 0.05, 20);
  seed = num('seed', seed, 1, -Infinity, Infinity);
  const vib = onOff('vibrato', vibrato, true);
  const s = noteSeed(seed, [midi], `viola-${preset}`) % 1000003;
  const y = preset === 'pizzicato'
    ? pizzicato({ midi, vel, dur, rand: rng(s) })
    : (preset === 'arco' ? arco : ponticello).render({ midi, velocity: vel, duration: dur, seed: s, vibrato: vib });
  // short strings radiate less force into the body; lift the top octave a little (up to +4 dB)
  const g = 10 ** (clamp(midi - 72, 0, 16) * 0.25 / 20);
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return y;
}

// Phrase rendering on one string with legato and bow changes, see docs/viola.md.
export function renderPhrase(opts) {
  return (opts && opts.preset === 'sul-ponticello' ? ponticello : arco).renderPhrase(opts);
}
