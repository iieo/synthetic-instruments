import { rng } from '../lib/audio.mjs';
import { noteSeed, ceilPeak } from './synth/dsp.mjs';
import { checkKeys, num, pick, strike, finish } from './congas/handdrum.mjs';

const DRUMS = ['quinto', 'conga', 'tumba'];
const STROKES = ['open', 'slap', 'muted', 'bass'];
const EXTRA = ['conga-heel', 'conga-tip'];

export const meta = {
  name: 'Congas',
  voices: [...DRUMS.flatMap((d) => STROKES.map((s) => `${d}-${s}`)), ...EXTRA],
  options: { tuning: { min: -4, max: 4, default: 0, unit: 'semitones' } },
};

// Rawhide heads on long staves shells, open at the bottom. Head radius, tuning of the (0,1) mode with
// air load, shell length, bottom radius and air volume.
const SIZE = {
  quinto: { a: 0.1397, f01: 245, L: 0.74, rb: 0.105, V: 0.034 },
  conga: { a: 0.149, f01: 205, L: 0.75, rb: 0.112, V: 0.039 },
  tumba: { a: 0.159, f01: 172, L: 0.76, rb: 0.12, V: 0.045 },
};

const drums = {};
for (const [id, s] of Object.entries(SIZE)) {
  drums[id] = {
    head: { a: s.a, sigma: 1.4, E: 3e8, h: 0.0011, nu: 0.4, f01: s.f01, sides: 2, eta: [0.006, 0.008], jMax: 48, fMax: 5500 },
    cavity: { type: 'tube', L: s.L, rb: s.rb, V: s.V, Q: 25, count: 2 },
    sides: 1, fCouple: 1500, glide: 0.6, maxLen: 2, split: 0.004,
  };
}

/*
 Hand strokes. rs: contact radius as fraction of the head radius, patch: Gaussian contact size (m),
 mass: moving mass of fingers or palm (kg), T0: contact time against a rigid surface at 1 m/s,
 vmax: hand speed at velocity 1 (m/s), lift: time the arm needs to pull the hand back,
 rest: resting hand as point dashpots (N s/m), from the start of the stroke or after the impact.
*/
const STROKE = {
  open: { rs: 0.74, patch: 0.022, mass: 0.045, T0: 0.0009, e: 0.5, vmax: 6, lift: 0.004, noise: [0.12, 1800, 0.8, 0.0015] },
  slap: {
    rs: 0.42, patch: 0.01, mass: 0.008, T0: 0.0003, e: 0.45, vmax: 10, lift: 0.0015, noise: [3, 2200, 0.8, 0.003],
    rest: [{ r: 0.72, c: 160, patch: 0.035, when: 'start' }, { r: 0.42, c: 30, patch: 0.015, when: 'after' }],
  },
  muted: {
    rs: 0.74, patch: 0.022, mass: 0.045, T0: 0.0009, e: 0.3, vmax: 6, lift: 0.004, noise: [0.12, 1700, 0.8, 0.0015],
    rest: [{ r: 0.72, c: 45, patch: 0.03, when: 'after' }],
  },
  bass: { rs: 0.06, patch: 0.045, mass: 0.3, T0: 0.003, e: 0.4, vmax: 4, lift: 0.008, noise: [0.04, 500, 0.7, 0.003] },
  heel: {
    rs: 0.42, patch: 0.03, mass: 0.22, T0: 0.0025, e: 0.2, vmax: 2.6, lift: 0.01, noise: [0.04, 600, 0.7, 0.002],
    rest: [{ r: 0.42, c: 60, patch: 0.03, when: 'after' }],
  },
  tip: {
    rs: 0.3, patch: 0.012, mass: 0.015, T0: 0.0006, e: 0.3, vmax: 3, lift: 0.004, noise: [0.2, 2200, 0.8, 0.001],
    rest: [{ r: 0.3, c: 22, patch: 0.015, when: 'after' }],
  },
};

// Per-pad gains: the loudest of several seeds at velocity 1 peaks near -3 dBFS for the main strokes,
// heel and tip sit lower as on a real conga.
const GAIN = {
  'quinto-open': 0.002237, 'quinto-slap': 0.001423, 'quinto-muted': 0.002289, 'quinto-bass': 0.001849,
  'conga-open': 0.002168, 'conga-slap': 0.001542, 'conga-muted': 0.002309, 'conga-bass': 0.001753,
  'tumba-open': 0.002275, 'tumba-slap': 0.001354, 'tumba-muted': 0.00238, 'tumba-bass': 0.001599,
  'conga-heel': 0.002203, 'conga-tip': 0.003444,
};

export function render(args = {}) {
  checkKeys('congas', args, ['voice', 'velocity', 'seed', 'tuning']);
  let { voice = 'conga-open', velocity = 0.8, seed = 1, tuning = 0 } = args;
  voice = pick('congas', 'voice', voice, meta.voices, 'conga-open');
  const vel = num('congas', 'velocity', velocity, 0.8, 0.02, 1);
  const sd = num('congas', 'seed', seed, 1, -Infinity, Infinity);
  const tune = num('congas', 'tuning', tuning, 0, -4, 4);
  const [drum, kind] = voice.split('-');
  const r = rng(noteSeed(sd, [vel, tune], `congas-${voice}`));
  const s = STROKE[kind];
  const jit = (x, d) => x * (1 + d * (2 * r() - 1));
  const st = {
    ...s, rs: Math.min(0.96, Math.max(0, s.rs + 0.03 * (2 * r() - 1))), th: 0.3 * (2 * r() - 1),
    T0: jit(s.T0, 0.08), mass: jit(s.mass, 0.08),
  };
  const { y } = strike(drums[drum], st, { vel: jit(vel, 0.03), r, tune: 2 ** (tune / 12) });
  return ceilPeak([finish(y, GAIN[voice], 6, vel)], -0.9)[0];
}
