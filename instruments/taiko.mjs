import { SR, rng } from '../lib/audio.mjs';
import { noteSeed, ceilPeak } from './synth/dsp.mjs';
import { checkKeys, num, pick, strike, finish, layer, shellClick } from './congas/handdrum.mjs';

export const meta = {
  name: 'Taiko',
  voices: ['nagado-don', 'nagado-ka', 'nagado-roll', 'shime-don', 'shime-ka', 'shime-roll'],
  options: {
    tuning: { min: -4, max: 4, default: 0, unit: 'semitones' },
    roll: { min: 0.5, max: 6, default: 2, unit: 's' },
  },
};

/*
 Nagado-daiko: a hollowed keyaki trunk, 50 cm long, with two thick cowhide heads tacked on.
 Shime-daiko: a short body with two thinner heads laced very tight with rope.
 Both bodies are closed, so the air inside is a spring between the two heads, and the barrel adds
 standing waves along its length.
*/
const SHELL = {
  nagado: { R: 0.255, h: 0.04, E: 1.2e10, rho: 680 },
  shime: { R: 0.145, h: 0.028, E: 1.2e10, rho: 680 },
};
const DRUMS = {
  nagado: {
    head: { a: 0.24, sigma: 3.0, E: 3e8, h: 0.0025, nu: 0.4, f01: 96, sides: 2, eta: [0.004, 0.006], jMax: 50, fMax: 3000 },
    back: { a: 0.24, sigma: 3.0, E: 3e8, h: 0.0025, nu: 0.4, f01: 100, sides: 2, eta: [0.004, 0.006], jMax: 14, fMax: 1200 },
    cavity: { type: 'closed', V: 0.1, L: 0.5, Q: 30, count: 2 },
    sides: 1, backGain: 0.4, fCouple: 1200, glide: 3.2, maxLen: 4, split: 0.003,
  },
  shime: {
    head: { a: 0.135, sigma: 1.3, E: 3e8, h: 0.001, nu: 0.4, f01: 330, sides: 2, eta: [0.006, 0.008], jMax: 44, fMax: 7000 },
    back: { a: 0.135, sigma: 1.3, E: 3e8, h: 0.001, nu: 0.4, f01: 338, sides: 2, eta: [0.006, 0.008], jMax: 14, fMax: 3000 },
    cavity: { type: 'closed', V: 0.0074, L: 0.14, Q: 25, count: 1 },
    sides: 1, backGain: 0.4, fCouple: 2500, glide: 1.6, maxLen: 1.6, split: 0.003,
  },
};

// Bachi: wooden sticks. The big drum gets thick sticks and a full arm swing, the shime thin sticks.
const STICK = {
  nagado: { rs: 0.18, patch: 0.012, mass: 0.12, T0: 0.0006, e: 0.5, vmax: 12, lift: 0.006, noise: [0.25, 900, 0.7, 0.002] },
  shime: { rs: 0.2, patch: 0.008, mass: 0.04, T0: 0.00035, e: 0.55, vmax: 9, lift: 0.004, noise: [0.4, 2200, 0.8, 0.0012] },
};
const ROLL_RATE = { nagado: 13, shime: 17 };

// Per-pad gains: the loudest of several seeds over all tunings at velocity 1 peaks near -3 dBFS,
// the rim clicks near -5 dBFS.
const GAIN = {
  'nagado-don': 0.00172, 'nagado-ka': 0.0031, 'nagado-roll': 0.00075, 'shime-don': 0.00215,
  'shime-ka': 0.0034, 'shime-roll': 0.00135,
};

function don(drum, vel, r, tune, rsOff = 0, ring = null) {
  const s = STICK[drum];
  const jit = (x, d) => x * (1 + d * (2 * r() - 1));
  const st = { ...s, rs: Math.max(0, s.rs + rsOff + 0.04 * (2 * r() - 1)), th: TAU_R(r), T0: jit(s.T0, 0.08) };
  return strike(ring ? { ...DRUMS[drum], maxLen: ring } : DRUMS[drum], st, { vel, r, tune }).y;
}
const TAU_R = (r) => 2 * Math.PI * r();

// Ka (fuchi): the stick hits the wooden edge of the body; the head only gets a glancing touch.
// CLICK converts the shell model to the scale of the head model: at velocity 1 the click peaks
// about four times higher than the touched head.
const CLICK = { nagado: 59, shime: 67 };
function ka(drum, vel, r, tune) {
  const click = shellClick({ ...SHELL[drum], eta: 0.03, T: 0.00022 * vel ** -0.2, vel, r });
  const s = STICK[drum];
  const skin = strike({ ...DRUMS[drum], maxLen: 1.2 }, { ...s, rs: 0.975, mass: s.mass * 0.25, th: TAU_R(r), noise: null }, { vel: vel * 0.3, r, tune }).y;
  return layer([{ y: skin, at: 0 }, { y: click, at: 0, g: CLICK[drum] }]);
}

function roll(drum, vel, r, tune, len) {
  const variants = [0, 1, 2, 3].map((k) => don(drum, 0.7, r, tune, k & 1 ? 0.06 : -0.04, 2.5));
  const rate = ROLL_RATE[drum];
  const parts = [];
  let t = 0, k = 0;
  while (t < len) {
    // The roll swells in during the first half second; the two hands differ a little.
    const swell = 0.6 + 0.4 * Math.min(1, t / 0.5);
    parts.push({ y: variants[(k & 1) * 2 + (r() < 0.5 ? 0 : 1)], at: Math.round(t * SR), g: swell * (k & 1 ? 0.92 : 1) * (0.88 + 0.12 * r()) });
    t += (1 / rate) * (0.94 + 0.12 * r());
    k++;
  }
  const y = layer(parts);
  const vScale = (0.04 + 0.96 * vel ** 1.38) / 0.7;
  for (let i = 0; i < y.length; i++) y[i] *= vScale;
  return y;
}

export function render(args = {}) {
  checkKeys('taiko', args, ['voice', 'velocity', 'seed', 'tuning', 'roll']);
  let { voice = 'nagado-don', velocity = 0.8, seed = 1, tuning = 0, roll: rollLen = 2 } = args;
  voice = pick('taiko', 'voice', voice, meta.voices, 'nagado-don');
  const vel = num('taiko', 'velocity', velocity, 0.8, 0.02, 1);
  const sd = num('taiko', 'seed', seed, 1, -Infinity, Infinity);
  const semis = num('taiko', 'tuning', tuning, 0, -4, 4);
  const len = num('taiko', 'roll', rollLen, 2, 0.5, 6);
  const [drum, kind] = voice.split('-');
  const tune = 2 ** (semis / 12);
  const r = rng(noteSeed(sd, [vel, semis, kind === 'roll' ? len : 0], `taiko-${voice}`));
  let y;
  if (kind === 'don') y = don(drum, vel * (0.97 + 0.06 * r()), r, tune);
  else if (kind === 'ka') y = ka(drum, vel, r, tune);
  else y = roll(drum, vel, r, tune, len);
  return ceilPeak([finish(y, GAIN[voice], 8, vel)], -0.9)[0];
}
