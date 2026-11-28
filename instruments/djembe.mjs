import { rng } from '../lib/audio.mjs';
import { noteSeed, ceilPeak } from './synth/dsp.mjs';
import { checkKeys, num, pick, strike, finish, layer } from './congas/handdrum.mjs';
import { SR } from '../lib/audio.mjs';

export const meta = {
  name: 'Djembe',
  voices: ['bass', 'tone', 'slap', 'muted-slap', 'flam'],
  options: { tuning: { min: -4, max: 4, default: 0, unit: 'semitones' } },
};

/*
 A goatskin, thin and light (0.45 kg/m^2) at very high tension, on a carved goblet. The bowl
 (14 litres) opens through a narrow stem: air in the bowl acts as a spring, the air plug in the
 stem as a mass, a Helmholtz resonator near 80 Hz that carries the bass.
*/
const DRUM = {
  head: { a: 0.165, sigma: 0.45, E: 2.5e8, h: 0.00035, nu: 0.4, f01: 232, sides: 2, eta: [0.005, 0.009], jMax: 46, fMax: 7000 },
  cavity: { type: 'helmholtz', V: 0.014, rn: 0.06, Ln: 0.3, Q: 14, stem: 0.15 },
  sides: 1, fCouple: 1600, glide: 1, maxLen: 2, split: 0.004,
};

/*
 bass: flat palm in the middle, lifted at once. tone: the flat fingers land on the head with the
 knuckle line at the rim and bounce off. slap: the fingers whip onto the head, relaxed and slightly
 spread, while the palm rests near the rim; the fingertips leave at once. muted-slap: the fingers
 stay on the head. flam: two tones from both hands, a few milliseconds apart.
*/
const STROKE = {
  bass: { rs: 0.05, patch: 0.055, mass: 0.45, T0: 0.005, e: 0.3, vmax: 4.5, lift: 0.012, noise: [0.05, 450, 0.7, 0.003] },
  tone: { rs: 0.76, patch: 0.02, mass: 0.04, T0: 0.0008, e: 0.5, vmax: 6.5, lift: 0.0035, noise: [0.2, 1900, 0.8, 0.0012] },
  slap: {
    rs: 0.5, patch: 0.009, mass: 0.007, T0: 0.00028, e: 0.5, vmax: 10, lift: 0.0013, noise: [3.2, 2600, 0.8, 0.0025],
    rest: [{ r: 0.76, c: 110, patch: 0.04, when: 'start' }],
  },
  'muted-slap': {
    rs: 0.5, patch: 0.009, mass: 0.007, T0: 0.00028, e: 0.4, vmax: 10, lift: 0.0013, noise: [3.2, 2500, 0.8, 0.002],
    rest: [{ r: 0.76, c: 160, patch: 0.04, when: 'start' }, { r: 0.5, c: 40, patch: 0.025, when: 'after' }],
  },
};

// Per-pad gains: the loudest of several seeds over all tunings at velocity 1 peaks near -3 dBFS.
const GAIN = {
  bass: 0.00205, tone: 0.00315, slap: 0.00195, 'muted-slap': 0.0014,
  flam: 0.00225,
};

function one(kind, vel, r, tune) {
  const s = STROKE[kind];
  const jit = (x, d) => x * (1 + d * (2 * r() - 1));
  const st = {
    ...s, rs: Math.min(0.96, Math.max(0, s.rs + 0.03 * (2 * r() - 1))), th: 0.3 * (2 * r() - 1),
    T0: jit(s.T0, 0.08), mass: jit(s.mass, 0.08),
  };
  return strike(DRUM, st, { vel: jit(vel, 0.03), r, tune }).y;
}

export function render(args = {}) {
  checkKeys('djembe', args, ['voice', 'velocity', 'seed', 'tuning']);
  let { voice = 'tone', velocity = 0.8, seed = 1, tuning = 0 } = args;
  voice = pick('djembe', 'voice', voice, meta.voices, 'tone');
  const vel = num('djembe', 'velocity', velocity, 0.8, 0.02, 1);
  const sd = num('djembe', 'seed', seed, 1, -Infinity, Infinity);
  const tune = 2 ** (num('djembe', 'tuning', tuning, 0, -4, 4) / 12);
  const r = rng(noteSeed(sd, [vel, tune], `djembe-${voice}`));
  let y;
  if (voice === 'flam') {
    // Grace note from the weaker hand on the other side of the head, then the main tone.
    const gap = Math.round((0.018 + 0.012 * r()) * SR);
    y = layer([{ y: one('tone', vel * 0.55, r, tune), at: 0 }, { y: one('tone', vel, r, tune), at: gap }]);
  } else y = one(voice, vel, r, tune);
  return ceilPeak([finish(y, GAIN[voice], 6, vel)], -0.9)[0];
}
