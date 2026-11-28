import { makeInstrument } from './strings-bowed/expression.mjs';

export const meta = { name: 'Violin (bowed waveguide)', range: [55, 96] };

// Low body modes after published violin measurements (signature modes A0, CBR, B1-, B1+);
// see docs/bowed-strings.md for sources.
const modes = [
  { f: 275, q: 12, g: 0.42 },  // A0, Helmholtz air mode of the f-holes
  { f: 405, q: 14, g: 0.40 },  // CBR, centre bout rotation
  { f: 475, q: 14, g: 1.35 },  // B1-, first corpus bending mode
  { f: 545, q: 15, g: 1.45 },  // B1+
  { f: 675, q: 16, g: 0.95 },
  { f: 800, q: 16, g: 1.10 },
  { f: 960, q: 18, g: 1.05 },
  { f: 1120, q: 18, g: 0.90 },
];

export const config = {
  beta: 0.14,
  vMin: 0.025, vMax: 0.34, velExp: 1.55,
  pressure: 0.7,
  attack: 0.28, catchTime: 0.012, catchRatio: 0.28,
  muS: 0.8, muD: 0.3, v0: 0.25,
  hfLoss: 0.24, velHfLoss: 0.44,
  velLpMin: 1100, velLpMax: 10500,
  t60: 1.6, t60Release: 0.35,
  bowNoise: 0.035,
  bowMod: 0.21, rosinAir: 0.014, rosinCatch: 0.035, roomMix: 0.18,
  torsion: 0.4, torsionSpeed: 5, torsionLoss: 0.6,
  vibrato: { rate: 5.7, cents: 18, delay: 0.16, ramp: 0.30 },
  body: {
    modes,
    // "bridge hill": broad hump of many overlapping modes around 2 to 3.5 kHz
    dense: {
      from: 1250, to: 8800, count: 28, q: 14,
      envelope: (f) => 0.16 + 1.05 * Math.exp(-0.5 * (Math.log2(f / 2850) / 0.58) ** 2),
    },
    lowpassHz: 9500, lowpassOrder: 1,
    seed: 11,
  },
  highpassHz: 255, highpassStages: 2,
  gain: 0.17,
  tail: 0.5,
};

const inst = makeInstrument(config);

export const render = inst.render;
export const renderPhrase = inst.renderPhrase;
