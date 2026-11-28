import { makeInstrument } from './strings-bowed/expression.mjs';

export const meta = { name: 'Cello (bowed waveguide)', range: [36, 84] };

// Low body modes in the ranges reported for cellos (air mode near 100 Hz, main corpus modes
// around 150 to 230 Hz); see docs/bowed-strings.md for sources.
const modes = [
  { f: 100, q: 10, g: 0.50 },  // A0 air mode
  { f: 148, q: 11, g: 0.52 },  // CBR
  { f: 178, q: 12, g: 0.95 },  // B1-
  { f: 220, q: 12, g: 0.85 },  // B1+
  { f: 280, q: 13, g: 0.82 },
  { f: 335, q: 13, g: 0.92 },  // supports E4/F4 fundamental & E3 H2
  { f: 430, q: 14, g: 0.85 },
  { f: 540, q: 14, g: 0.95 },
  { f: 660, q: 15, g: 0.95 },
  { f: 800, q: 15, g: 0.85 },
];

export const config = {
  beta: 0.145,
  vMin: 0.035, vMax: 0.32, velExp: 1.45,
  pressure: 0.64,
  attack: 0.20, catchTime: 0.012, catchRatio: 0.42,
  muS: 0.8, muD: 0.3, v0: 0.25,
  hfLoss: 0.24, velHfLoss: 0.40,
  velLpMin: 480, velLpMax: 3800,
  t60: 2.5, t60Release: 0.5,
  bowNoise: 0.035,
  bowMod: 0.28, rosinAir: 0.018, rosinCatch: 0.032, roomMix: 0.16,
  torsion: 0.45, torsionSpeed: 5, torsionLoss: 0.6,
  vibrato: { rate: 5.2, cents: 19, delay: 0.14, ramp: 0.26 },
  body: {
    modes,
    direct: 0.05,
    // bridge and plate region of the cello lies roughly an octave lower than the violin's
    dense: {
      from: 700, to: 3800, count: 22, q: 14,
      envelope: (f) => 0.12 + 0.95 * Math.exp(-0.5 * (Math.log2(f / 1020) / 0.55) ** 2),
    },
    lowpassHz: 3600, lowpassOrder: 1,
    seed: 23,
  },
  highpassHz: 62, highpassStages: 1,
  gain: 0.19,
  tail: 0.55,
};

const inst = makeInstrument(config);

export const render = inst.render;
export const renderPhrase = inst.renderPhrase;
