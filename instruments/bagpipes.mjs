import { midiToHz } from '../lib/audio.mjs';
import { seedInt } from './synth/dsp.mjs';
import { reedVoice, droneVoice } from './bassoon/reed.mjs';
import { checker, tableLookup } from './french-horn/lips.mjs';
import { TABLE, VS } from './bagpipes/tuning.mjs';

// Great Highland Bagpipe. The chanter has nine notes from low G to high A, tuned in just ratios
// to its low A, which sounds as A4 (midi 69, 440 Hz) here. Two tenor drones sound A3, the bass
// drone A2. In scale 'chanter' every midi note goes to the nearest chanter note; in 'equal' the
// chanter plays any semitone of its range in equal temperament.
export const CHANTER = [
  ['low-g', 8 / 9], ['low-a', 1], ['b', 9 / 8], ['c#', 5 / 4], ['d', 4 / 3], ['e', 3 / 2], ['f#', 5 / 3], ['high-g', 7 / 4], ['high-a', 2],
].map(([name, r]) => ({ name, midi: 69 + 12 * Math.log2(r) }));
const GRACE = { 'high-g': 'high-g', d: 'd', e: 'e' };

const CHANTER_P = {
  nominal: [67, 81],
  x0: 0.03,
  latticeFc: 2400, latticeSlope: 30, endHp: 20,
  wallLoss: 0.97,
  // A hard cane reed under high bag pressure: it closes for part of every cycle.
  zeta: 1.1, gamma: [0.62, 0.78],
  reedRatio: 1.3, reedQ: 4,
  holePos: 0.92, holeK: 0, apexMax: 0.25, apexFc: 9000, apexLoss: 0.997, leak: 2,
  kick: 1, kickT: 0.04, tongueAt: 0, tongueN: 0.003, legatoAttack: 0.015,
  turb: [700, 6000],
  formant: [[1300, 1.5, 6], [3100, 2, 6]],
  radHp: 500, lp: 7500,
  dynLp: [2600, 7200], breathMod: 0.024, roomWet: 0.16, roomDamp: 2000,
  vib: 0, vibRate: 5,
  ring: 0.12, slide: 0.003,
};

// The two tenor drones are tuned a fraction of a cent apart, as by ear, so they beat very slowly.
const DRONES = [
  { name: 'tenor1', midi: 57, gain: 11, detune: 0.4 },
  { name: 'tenor2', midi: 57, gain: 11, detune: -0.4 },
  { name: 'bass', midi: 45, gain: 14, detune: 0 },
];
export const DRONE_P = { gamma: 0.55, zeta: 0.45, reedFc: 2500, endFc: 3200, loss: 0.95 };

export const meta = {
  name: 'Bagpipes',
  range: [67, 81],
  presets: ['highland', 'chanter'],
  grace: ['high-g', 'off', 'd', 'e'],
  scale: ['chanter', 'equal'],
};

// Output scale per preset, so the loudest note of each preset peaks near -3 dBFS.
const OUT_GAIN = { highland: 1.33, chanter: 1.6 };
const lookup = tableLookup(TABLE, VS);
// Model switches for calibration: `correct` applies the tuning table, `cents` forces a fixed
// correction for the chanter, `over` overrides chanter fields.
export const tune = { correct: true, cents: null, over: null };
const { num, velocity: vel, choice } = checker('bagpipes');

function nearestChanter(midi) {
  let best = CHANTER[0];
  for (const c of CHANTER) if (Math.abs(c.midi - midi) < Math.abs(best.midi - midi)) best = c;
  return best;
}

// Pitch (fractional midi) the chanter plays for these arguments.
export function targetMidi({ midi = 69, scale = 'chanter' } = {}) {
  const m = Math.max(meta.range[0], Math.min(meta.range[1], midi));
  return scale === 'equal' ? Math.round(m) : nearestChanter(m).midi;
}

const chanterCorr = (midi, v) => {
  if (tune.cents !== null) return tune.cents;
  if (!tune.correct) return 0;
  const lo = Math.floor(midi), fr = midi - lo;
  const a = lookup('chanter', lo, v);
  return fr > 0 ? a + fr * (lookup('chanter', lo + 1, v) - a) : a;
};

/**
 * The drones alone: two tenor drones on A3 and the bass drone on A2, with the slow swell of the
 * bag filling at the start. Used by render() and by the demo, which holds them under a tune.
 */
export function renderDrones({ duration = 4, seed = 1 } = {}) {
  duration = num('duration', duration, 4, 0.05, 120);
  const s = seedInt(num('seed', seed, 1, -Infinity, Infinity));
  let out = null;
  DRONES.forEach((d, i) => {
    const corr = tune.correct ? lookup(`drone-${d.midi}`, d.midi, 0.5) : 0;
    const y = droneVoice({ ...DRONE_P, f: midiToHz(d.midi + d.detune / 100), duration, seed: (Math.imul(s, 7919) + i * 104729) >>> 0, cents: corr, attack: 0.25 + 0.05 * i });
    if (!out) out = new Float64Array(y.length);
    for (let k = 0; k < y.length; k++) out[k] += d.gain * y[k];
  });
  return out;
}

/**
 * preset: 'highland' (chanter and drones) | 'chanter' (chanter alone).
 * grace: grace note before the melody note, 'high-g' (default), 'd', 'e' or 'off'. A grace note
 * that is not above the melody note is replaced by high A, on high A itself it is left out.
 * scale: 'chanter' (nearest chanter note, just intonation) | 'equal'.
 * velocity 0..1: bag pressure, which changes the sound only a little, as on real pipes.
 */
export function render({ midi = 69, velocity = 0.8, duration = 1, seed = 1, preset = 'highland', grace = 'high-g', scale = 'chanter' } = {}) {
  preset = choice('preset', preset, meta.presets, 'highland');
  grace = choice('grace', grace, meta.grace, 'high-g');
  scale = choice('scale', scale, meta.scale, 'chanter');
  midi = num('midi', midi, 69, ...meta.range);
  const [v0, v1] = vel(velocity);
  duration = num('duration', duration, 1, 0.02, 30);
  const s = seedInt(num('seed', seed, 1, -Infinity, Infinity));

  const m = targetMidi({ midi, scale });
  const vm = (v0 + v1) / 2;
  const segments = [];
  const GRACE_LEN = 0.032;
  if (grace !== 'off' && duration > GRACE_LEN * 2) {
    let g = CHANTER.find((c) => c.name === GRACE[grace]);
    if (g.midi <= m + 0.5) g = m < 80.5 ? CHANTER[CHANTER.length - 1] : null;
    if (g) segments.push({ t: 0, f: midiToHz(g.midi), mode: 1, midi: g.midi, cents: chanterCorr(g.midi, vm) });
  }
  segments.push({ t: segments.length ? GRACE_LEN : 0, f: midiToHz(m), mode: 1, midi: m, cents: chanterCorr(m, vm) });
  const P = tune.over ? { ...CHANTER_P, ...tune.over } : CHANTER_P;
  const y = reedVoice({
    P, segments, v0, v1, duration, vibrato: 0, breath: 1, articulation: 'legato',
    seed: (Math.imul(s, 104729) + Math.round(m * 31) + 5) >>> 0,
  });
  const vScale = 0.23 + 0.77 * Math.max(v0, v1) ** 1.3;
  const gain = OUT_GAIN[preset] * (440 / midiToHz(m)) ** 0.6 * vScale;
  for (let i = 0; i < y.length; i++) y[i] *= gain;
  let out = y;
  if (preset === 'highland') {
    const d = renderDrones({ duration, seed: s });
    out = new Float64Array(Math.max(y.length, d.length));
    for (let i = 0; i < y.length; i++) out[i] = y[i];
    const dg = OUT_GAIN[preset] * vScale;
    for (let i = 0; i < d.length; i++) out[i] += dg * d[i];
  }
  const fi = 48, fo = Math.round(0.02 * 48000);
  for (let i = 0; i < fi; i++) out[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / fi);
  for (let i = 0; i < fo; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / fo);
  out[0] = 0; out[out.length - 1] = 0;
  return out;
}
