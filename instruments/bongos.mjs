import { rng } from '../lib/audio.mjs';
import { noteSeed, ceilPeak } from './synth/dsp.mjs';
import { checkKeys, num, pick, strike, finish } from './congas/handdrum.mjs';

const STROKES = ['open', 'slap', 'tip', 'muffled'];

export const meta = {
  name: 'Bongos',
  voices: ['macho', 'hembra'].flatMap((d) => STROKES.map((s) => `${d}-${s}`)),
  options: { tuning: { min: -4, max: 4, default: 0, unit: 'semitones' } },
};

// Two small rawhide heads on short shells that are open at the bottom. The macho (7 inch) is tuned
// high and tight, the hembra (8.5 inch) about a fourth lower.
const SIZE = {
  macho: { a: 0.089, f01: 470, L: 0.14, rb: 0.07, V: 0.0029 },
  hembra: { a: 0.108, f01: 350, L: 0.145, rb: 0.085, V: 0.0045 },
};

const drums = {};
for (const [id, s] of Object.entries(SIZE)) {
  drums[id] = {
    head: { a: s.a, sigma: 0.85, E: 3e8, h: 0.0007, nu: 0.4, f01: s.f01, sides: 2, eta: [0.007, 0.009], jMax: 44, fMax: 9000 },
    cavity: { type: 'tube', L: s.L, rb: s.rb, V: s.V, Q: 20, count: 2 },
    sides: 1, fCouple: 2500, glide: 0.6, maxLen: 1.5, split: 0.005,
  };
}

/*
 Martillo strokes. open: index and middle finger bounce off near the rim, the head rings.
 slap: cupped fingertips snap onto the head while the thumb side of the hand rests near the rim.
 tip: one fingertip taps the middle of the head and stays. muffled: the thumb lies on the head
 and the fingers strike next to it.
*/
const STROKE = {
  open: { rs: 0.8, patch: 0.009, mass: 0.012, T0: 0.0005, e: 0.55, vmax: 7, lift: 0.0025, noise: [0.3, 2600, 0.8, 0.0012] },
  slap: {
    rs: 0.5, patch: 0.008, mass: 0.006, T0: 0.00025, e: 0.45, vmax: 9, lift: 0.0015, noise: [2.2, 3200, 0.8, 0.0025],
    rest: [{ r: 0.75, c: 60, patch: 0.025, th: Math.PI, when: 'start' }, { r: 0.5, c: 12, patch: 0.01, when: 'after' }],
  },
  tip: {
    rs: 0.15, patch: 0.007, mass: 0.006, T0: 0.0004, e: 0.3, vmax: 4, lift: 0.004, noise: [0.4, 2800, 0.8, 0.001],
    rest: [{ r: 0.15, c: 10, patch: 0.008, when: 'after' }],
  },
  muffled: {
    rs: 0.75, patch: 0.009, mass: 0.012, T0: 0.0005, e: 0.4, vmax: 6, lift: 0.0025, noise: [0.3, 2400, 0.8, 0.0012],
    rest: [{ r: 0.55, c: 28, patch: 0.02, th: 0.9, when: 'start' }],
  },
};

// Per-pad gains: the loudest of several seeds at velocity 1 peaks near -3 dBFS for open and slap,
// muffled and tip strokes sit lower.
const GAIN = {
  'macho-open': 0.001652, 'macho-slap': 0.001421, 'macho-tip': 0.001258, 'macho-muffled': 0.002443,
  'hembra-open': 0.001922, 'hembra-slap': 0.001398, 'hembra-tip': 0.001472, 'hembra-muffled': 0.002695,
};

export function render(args = {}) {
  checkKeys('bongos', args, ['voice', 'velocity', 'seed', 'tuning']);
  let { voice = 'macho-open', velocity = 0.8, seed = 1, tuning = 0 } = args;
  voice = pick('bongos', 'voice', voice, meta.voices, 'macho-open');
  const vel = num('bongos', 'velocity', velocity, 0.8, 0.02, 1);
  const sd = num('bongos', 'seed', seed, 1, -Infinity, Infinity);
  const tune = num('bongos', 'tuning', tuning, 0, -4, 4);
  const [drum, kind] = voice.split('-');
  const r = rng(noteSeed(sd, [vel, tune], `bongos-${voice}`));
  const s = STROKE[kind];
  const jit = (x, d) => x * (1 + d * (2 * r() - 1));
  const st = {
    ...s, rs: Math.min(0.96, Math.max(0, s.rs + 0.03 * (2 * r() - 1))), th: 0.3 * (2 * r() - 1),
    T0: jit(s.T0, 0.08), mass: jit(s.mass, 0.08),
  };
  const { y } = strike(drums[drum], st, { vel: jit(vel, 0.03), r, tune: 2 ** (tune / 12) });
  return ceilPeak([finish(y, GAIN[voice])], -0.5)[0];
}
