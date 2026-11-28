import { SR, rng } from '../lib/audio.mjs';
import { noteSeed, ceilPeak } from './synth/dsp.mjs';
import { checkKeys, num, pick, strike, finish, layer, shellClick } from './congas/handdrum.mjs';
import { jingles } from './frame-drum/jingles.mjs';

export const meta = {
  name: 'Frame Drum',
  voices: ['bodhran-down', 'bodhran-up', 'bodhran-triplet', 'bodhran-rim', 'tar-dum', 'tar-tek', 'tar-slap', 'riq-dum', 'riq-tek', 'riq-shake'],
  options: {
    press: { min: 0, max: 1, default: 0 },
    bend: { min: -1, max: 1, default: 0 },
    jingles: { min: 0, max: 1, default: 0.7 },
  },
};

/*
 Goatskin glued or tacked on a shallow wooden hoop, open at the back. With no body the two faces of
 the skin radiate against each other, a dipole: the low modes come out weaker than on a closed drum.
 bodhran: 18 inch, low tension, played with a double-ended stick (tipper) while the other hand
 presses on the skin from behind. tar: 16 inch, played with the fingers. riq: 8.5 inch, a thin and
 tight skin, five pairs of brass jingles in the frame.
*/
const SKIN = { sigma: 0.5, E: 2e8, h: 0.0004, nu: 0.4, sides: 2, eta: [0.008, 0.01], fMax: 4500 };
const DRUMS = {
  bodhran: { head: { ...SKIN, a: 0.229, f01: 88, jMax: 50 }, dipole: true, sides: 2, glide: 3, maxLen: 1.6, split: 0.006, frame: { R: 0.232, h: 0.008 } },
  tar: { head: { ...SKIN, a: 0.2, f01: 108, jMax: 48 }, dipole: true, sides: 2, glide: 2.5, maxLen: 1.4, split: 0.006, frame: { R: 0.203, h: 0.009 } },
  riq: { head: { ...SKIN, a: 0.108, sigma: 0.3, h: 0.0003, f01: 300, jMax: 40, fMax: 7000 }, dipole: true, sides: 2, glide: 1, maxLen: 0.9, split: 0.005 },
};

// The pressing hand: tension rises with the pressure, and the palm damps where it lies (behind the
// skin, opposite the playing spot).
const PRESS = {
  bodhran: { k: 0.55, rest: { r: 0.6, th: Math.PI, c: 5, patch: 0.045 } },
  tar: { k: 0.45, rest: { r: 0.65, th: Math.PI, c: 4, patch: 0.04 } },
};

const STROKE = {
  tipper: { rs: 0.55, patch: 0.008, mass: 0.02, T0: 0.00035, e: 0.55, vmax: 7, lift: 0.003, noise: [0.3, 1500, 0.8, 0.0015] },
  tipperUp: { rs: 0.6, patch: 0.009, mass: 0.017, T0: 0.0004, e: 0.55, vmax: 6, lift: 0.003, noise: [0.25, 1300, 0.8, 0.0015] },
  dum: { rs: 0.3, patch: 0.03, mass: 0.08, T0: 0.0012, e: 0.4, vmax: 5, lift: 0.006, noise: [0.06, 700, 0.7, 0.002] },
  tek: { rs: 0.92, patch: 0.006, mass: 0.008, T0: 0.0003, e: 0.5, vmax: 7, lift: 0.002, noise: [0.6, 3000, 0.8, 0.0012] },
  slap: {
    rs: 0.6, patch: 0.012, mass: 0.012, T0: 0.0003, e: 0.4, vmax: 9, lift: 0.002, noise: [1.8, 2200, 0.8, 0.0025],
    rest: [{ r: 0.6, c: 30, patch: 0.025, when: 'after' }],
  },
  riqDum: { rs: 0.25, patch: 0.012, mass: 0.02, T0: 0.0006, e: 0.4, vmax: 5, lift: 0.004, noise: [0.1, 1200, 0.7, 0.0015] },
  riqTek: { rs: 0.93, patch: 0.005, mass: 0.006, T0: 0.00025, e: 0.5, vmax: 7, lift: 0.002, noise: [0.5, 3500, 0.8, 0.001] },
};

// Per-pad gains: the loudest of several seeds over the press, bend and jingle settings at velocity 1
// peaks near -3 dBFS, the rim click and the up-stroke a little lower.
const GAIN = {
  'bodhran-down': 0.0115, 'bodhran-up': 0.0135, 'bodhran-triplet': 0.0095, 'bodhran-rim': 0.009,
  'tar-dum': 0.018, 'tar-tek': 0.019, 'tar-slap': 0.0042, 'riq-dum': 0.016,
  'riq-tek': 0.0145, 'riq-shake': 0.025,
};

function hit(drum, kind, vel, r, pressOpts = {}) {
  const s = STROKE[kind];
  const jit = (x, d) => x * (1 + d * (2 * r() - 1));
  const st = { ...s, rs: Math.min(0.96, Math.max(0, s.rs + 0.03 * (2 * r() - 1))), th: 0.3 * (2 * r() - 1), T0: jit(s.T0, 0.08), mass: jit(s.mass, 0.08) };
  return strike(DRUMS[drum], st, { vel: jit(vel, 0.03), r, ...pressOpts }).y;
}

const peakOf = (y) => { let p = 0; for (const v of y) p = Math.max(p, Math.abs(v)); return p; };

export function render(args = {}) {
  checkKeys('frame-drum', args, ['voice', 'velocity', 'seed', 'press', 'bend', 'jingles']);
  let { voice = 'bodhran-down', velocity = 0.8, seed = 1, press = 0, bend = 0, jingles: jAmt = 0.7 } = args;
  voice = pick('frame-drum', 'voice', voice, meta.voices, 'bodhran-down');
  const vel = num('frame-drum', 'velocity', velocity, 0.8, 0.02, 1);
  const sd = num('frame-drum', 'seed', seed, 1, -Infinity, Infinity);
  const p = num('frame-drum', 'press', press, 0, 0, 1);
  const bd = num('frame-drum', 'bend', bend, 0, -1, 1);
  const ja = num('frame-drum', 'jingles', jAmt, 0.7, 0, 1);
  const [drum, kind] = voice.split('-');
  const r = rng(noteSeed(sd, [vel, p, bd, ja], `frame-drum-${voice}`));

  // Pressure of the hand behind the skin over time: bend > 0 presses in after the stroke, bend < 0
  // starts pressed and lets go. The change takes about a third of a second.
  let po = {};
  if (PRESS[drum] && (p > 0 || bd !== 0)) {
    const sm = (t) => { const x = Math.min(1, Math.max(0, (t - 0.03) / 0.35)); return x * x * (3 - 2 * x); };
    const fn = bd >= 0 ? (t) => Math.min(1, p + bd * sm(t)) : (t) => Math.min(1, p - bd * (1 - sm(t)));
    po = { press: fn, pressK: PRESS[drum].k, pressRest: PRESS[drum].rest };
  }

  let y;
  if (voice === 'bodhran-down') y = hit('bodhran', 'tipper', vel, r, po);
  else if (voice === 'bodhran-up') y = hit('bodhran', 'tipperUp', vel * 0.85, r, po);
  else if (voice === 'bodhran-triplet') {
    // Down, up, down within one beat subdivision: the tipper rolls in the wrist.
    const gap = Math.round((0.055 + 0.01 * r()) * SR);
    y = layer([
      { y: hit('bodhran', 'tipper', vel, r, po), at: 0 },
      { y: hit('bodhran', 'tipperUp', vel * 0.7, r, po), at: gap },
      { y: hit('bodhran', 'tipper', vel * 0.8, r, po), at: 2 * gap + Math.round(0.004 * r() * SR) },
    ]);
  } else if (voice === 'bodhran-rim') {
    const click = shellClick({ ...DRUMS.bodhran.frame, E: 1.1e10, rho: 650, eta: 0.025, T: 0.0003 * vel ** -0.2, vel, r });
    const skin = strike({ ...DRUMS.bodhran, maxLen: 0.8 }, { ...STROKE.tipper, rs: 0.97, mass: 0.006, noise: null }, { vel: vel * 0.5, r, ...po }).y;
    // 16 converts the shell model to the scale of the head model, the click peaks about twice as high.
    y = layer([{ y: skin, at: 0 }, { y: click, at: 0, g: 16 }]);
  } else if (drum === 'tar') y = hit('tar', kind, vel, r, po);
  else {
    const throws = kind === 'shake'
      ? [{ t: 0, g: vel }, { t: 0.085 + 0.02 * r(), g: vel * 0.8 }]
      : [{ t: 0.001, g: vel * (kind === 'tek' ? 0.7 : 0.5) }];
    const jy = jingles({ throws, r, len: kind === 'shake' ? 0.8 : 0.6 });
    if (kind === 'shake') y = jy;
    else {
      const skin = hit('riq', kind === 'dum' ? 'riqDum' : 'riqTek', vel, r);
      // Jingles are set against the skin of the same stroke, scaled by the option.
      y = layer([{ y: skin, at: 0 }, { y: jy, at: 0, g: (ja * 1.2 * peakOf(skin)) / (peakOf(jy) || 1) }]);
    }
  }
  const tame = kind === 'shake' || kind === 'rim' ? 0.2 : 1.1;
  return ceilPeak([finish(y, GAIN[voice], 6, vel, { tame })], -0.9)[0];
}
