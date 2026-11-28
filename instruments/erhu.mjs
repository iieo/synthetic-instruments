import { clamp, noteSeed } from './synth/dsp.mjs';
import { makeErhu } from './erhu/phrase.mjs';

export const meta = {
  name: 'Erhu (bowed waveguide, skin resonator)', range: [62, 93],
  presets: ['arco', 'slide', 'deep-vibrato'], vibrato: ['on', 'off'],
};

// The python skin on the front of the resonator is a stretched membrane. Its modes follow the
// zeros of the Bessel functions (ratios 1, 1.59, 2.14, 2.30, 2.65, 2.92, 3.16, 3.50); the bridge
// sits off centre, so the asymmetric modes are driven too. The skin is lossy (low Q).
const SKIN_F1 = 520;
const BESSEL = [[1, 1.0], [1.594, 0.8], [2.136, 0.7], [2.296, 0.55], [2.653, 0.6], [2.918, 0.45], [3.156, 0.4], [3.501, 0.35]];
const modes = [
  ...BESSEL.map(([ratio, g], i) => ({ f: SKIN_F1 * ratio, q: 10 + 2 * i, g })),
  // air column of the resonator tube, closed by the skin and open at the back window
  { f: 690, q: 7, g: 0.5 },
  { f: 2050, q: 9, g: 0.35 },
];

const body = {
  modes,
  dense: {
    from: 1900, to: 8000, count: 22, q: 14,
    envelope: (f) => 0.08 + 0.45 * Math.exp(-0.5 * (Math.log2(f / 2600) / 0.55) ** 2),
  },
  lowpassHz: 6500, lowpassOrder: 2,
  seed: 53,
};

export const config = {
  beta: 0.09,
  vMin: 0.025, vMax: 0.35, velExp: 1.55,
  pressure: 0.62,
  attack: 0.12, catchTime: 0.012, catchRatio: 0.30,
  muS: 0.85, muD: 0.3, v0: 0.22,
  hfLoss: 0.36, velHfLoss: 0.42,
  velLpMin: 1200, velLpMax: 8500,
  t60: 1.4, t60Release: 0.3,
  bowNoise: 0.06,
  bowMod: 0.16, rosinAir: 0.012, rosinCatch: 0.028, roomMix: 0.14,
  torsion: 0.4, torsionSpeed: 5, torsionLoss: 0.6,
  body,
  highpassHz: 300,
  gain: 0.26,
  tail: 0.45,
  // the player's ear: close to the skin the friction flattens the pitch by a few cents
  ear: () => 2.5,
  // shorter string lengths need relatively less bow force to stay in the Helmholtz regime
  relief: (f) => 1 - 0.5 * clamp(Math.log2(f / 300) / 2.5, 0, 1),
};

const erhu = makeErhu(config);

const VIB = {
  arco: { cents: 24, rate: 6.0, delay: 0.25 },
  slide: { cents: 26, rate: 6.0, delay: 0.15 },
  'deep-vibrato': { cents: 48, rate: 6.6, delay: 0.08 },
};

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`erhu: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function onOff(name, v, def) {
  if (v === undefined || v === null) return def;
  if (v === true || v === 'on') return true;
  if (v === false || v === 'off') return false;
  throw new Error(`erhu: ${name} must be 'on' or 'off', got ${String(v)}`);
}

/**
 * One note. `preset` 'arco' | 'slide' (glides up a minor third into the note) | 'deep-vibrato',
 * `vibrato` 'on' | 'off'.
 */
export function render({ midi = 69, velocity = 0.8, duration = 1, seed = 1, preset = 'arco', vibrato = 'on' } = {}) {
  if (preset == null) preset = 'arco';
  if (typeof preset !== 'string' || !Object.hasOwn(VIB, preset)) {
    throw new Error(`erhu: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  }
  midi = Math.round(num('midi', midi, 69, ...meta.range));
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const dur = num('duration', duration, 1, 0.05, 20);
  seed = num('seed', seed, 1, -Infinity, Infinity);
  const vib = onOff('vibrato', vibrato, true);
  const s = noteSeed(seed, [midi], `erhu-${preset}`) % 1000003;
  const slide = preset === 'slide' ? Math.min(0.22, 0.4 * dur) : undefined;
  // the slide starts a minor third below, but never below the open D string
  const from = preset === 'slide' ? Math.min(3, midi - 62) : 0;
  return erhu.renderPhrase({
    seed: s,
    notes: [{ midi, dur, vel, slide, from, vib: vib ? VIB[preset] : { cents: 0, rate: 6, delay: 0 } }],
  });
}

/**
 * A phrase on one string. notes: [{ midi|null, dur, vel, velEnd?, slur?, slide?, from?, vib? }],
 * see docs/erhu.md.
 */
export function renderPhrase({ notes, seed = 1, tail } = {}) {
  if (!Array.isArray(notes) || !notes.length) throw new Error('erhu: renderPhrase needs a non-empty notes array');
  const checked = notes.map((nt) => ({
    ...nt,
    midi: nt.midi == null ? null : Math.round(num('midi', nt.midi, 69, ...meta.range)),
    dur: num('dur', nt.dur, 0.5, 0.02, 20),
  }));
  return erhu.renderPhrase({ notes: checked, seed: num('seed', seed, 1, -Infinity, Infinity), tail });
}
