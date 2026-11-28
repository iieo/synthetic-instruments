import { midiToHz } from '../lib/audio.mjs';
import { seedInt } from './synth/dsp.mjs';
import { fingering } from './trumpet/bore.mjs';
import { lipVoice, checker, tableLookup } from './french-horn/lips.mjs';
import { TABLE, VS } from './flugelhorn/tuning.mjs';

// Flugelhorn in B-flat, same tube length and fingering as the trumpet (pedal B-flat 2), but the
// bore widens almost from the mouthpiece on and ends in a wide bell. Sounding E3 to B-flat 5.
const BASE = {
  boreR: 0.0058, lipW: 0.0095, stiff: 2.4e6, lam: 0.88, qLip: 7, qHi: 2,
  // Little cylindrical tubing: the waves hardly steepen before the cone widens.
  nlLen: 0.35, gR: 0.92, bellFc: 1100, bellQ: 0.55, lowRad: 0.35,
  p0: 700, p1: 4800, pSlope: 0.015, fRef: 233,
  kick: 1.3, over: 0.3, attack: 0.014,
  noise: 0.035, noiseLo: 250, noiseHi: 3000,
  vib: 0.35, vibRate: 5.2,
  wanderP: 0.024, wanderL: 0.0024, boreDrift: 0.0005, breathMod: 0.024,
  // The deep, funnel-shaped cup and the wide bell round off the high partials.
  rad: [['lp', 2300, 0.6], ['peak', 550, 0.8, 3]],
  dynLp: [480, 2400], dynLpTrack: 2.0,
  roomWet: 0.2, roomDamp: 1600,
  outLp: 7000,
  gain: 1, tilt: 0.3,
};

const PRESETS = {
  warm: BASE,
  // Softer embouchure, darker bell sound: the ballad flugelhorn.
  dark: { ...BASE, rad: [['lp', 1500, 0.6], ['peak', 450, 0.8, 4]], dynLp: [360, 1650], p1: 4500, tongueSoft: true },
  // Pushed harder: more pressure, more steepening, more of the high partials get through.
  bright: { ...BASE, nlLen: 0.9, p0: 1000, p1: 5200, rad: [['lp', 3600, 0.6], ['peak', 1300, 1, 3]], dynLp: [700, 3800], outLp: 9000 },
};

export const meta = { name: 'Flugelhorn', range: [52, 82], presets: Object.keys(PRESETS) };

// Output scale outside the feedback loop (does not change tuning), per preset, so the loudest note
// of each preset peaks near -3 dBFS.
const OUT_GAIN = { warm: 0.56, dark: 0.68, bright: 0.44 };
const lookup = tableLookup(TABLE, VS);
// Model switches for calibration: `correct` applies the tuning table, `cents` forces a fixed
// correction, `over` overrides preset fields.
export const tune = { correct: true, cents: null, over: null };
const { num, velocity: vel, tongue: tng, choice } = checker('flugelhorn');

/**
 * preset: 'warm' | 'dark' | 'bright'. velocity: 0..1 or [start, end].
 * vibrato: undefined = automatic on notes longer than 0.8 s, 0 = none, 0..2 = depth.
 * tongue: true, false or 0..1 (the dark preset defaults to a soft 0.4).
 */
export function render({ midi = 65, velocity = 0.7, duration = 1, seed = 1, preset = 'warm', vibrato, tongue } = {}) {
  preset = choice('preset', preset, meta.presets, 'warm');
  midi = num('midi', midi, 65, ...meta.range);
  duration = num('duration', duration, 1, 0.02, 30);
  const [v0, v1] = vel(velocity);
  const vib = vibrato === undefined || vibrato === null ? undefined : num('vibrato', vibrato, 0, 0, 2);
  const P = tune.over ? { ...PRESETS[preset], ...tune.over } : PRESETS[preset];
  const tg = tongue === undefined || tongue === null ? (P.tongueSoft ? 0.4 : 1) : tng(tongue);
  const s = seedInt(num('seed', seed, 1, -Infinity, Infinity));

  const { n } = fingering(Math.round(midi));
  const corr = tune.cents !== null ? () => tune.cents : tune.correct ? (v) => lookup(preset, midi, v) : () => 0;
  const y = lipVoice({
    P, f: midiToHz(midi), partial: n, v0, v1, duration, vibrato: vib, tongue: tg, corr,
    seed: Math.imul(s, 104729) + Math.round(midi * 13) + preset.length * 7919, fTop: midiToHz(meta.range[1]),
  });
  const g = OUT_GAIN[preset];
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return y;
}
