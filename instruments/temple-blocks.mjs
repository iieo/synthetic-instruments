import { SR, rng } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { hertzPulse, contactTime, addMode } from './mallets/core.mjs';
import { biquad, edges } from './drums/dsp.mjs';
import { blockModes } from './temple-blocks/body.mjs';

export const meta = {
  name: 'Temple Blocks',
  voices: ['block1', 'block2', 'block3', 'block4', 'block5', 'woodblock'],
  tunings: ['pentatonic', 'untuned'],
  mallets: ['hard', 'rubber', 'yarn'],
};

const WOOD = { E: 10e9, rho: 650, eta: 0.011 };
const MAPLE = { E: 12e9, rho: 700, eta: 0.016 };
const C_AIR = 343;
// Five carved blocks from small to large: face radius a, slit area S, wall thickness t at the slit,
// Helmholtz quality qH, target pitch. The carver thins the face until it sounds the target pitch;
// here the face thickness h is solved so that the lowest face mode, loaded by the cavity, lands on
// it. The cavity alone (Helmholtz) sits at a fixed fraction `helm` of that pitch.
const BLOCKS = {
  block1: { a: 0.042, S: 1.6e-4, t: 0.014, qH: 30, helm: 0.55, midi: 84 },
  block2: { a: 0.047, S: 1.9e-4, t: 0.014, qH: 32, helm: 0.55, midi: 81 },
  block3: { a: 0.052, S: 2.2e-4, t: 0.014, qH: 34, helm: 0.55, midi: 79 },
  block4: { a: 0.058, S: 2.6e-4, t: 0.014, qH: 36, helm: 0.55, midi: 76 },
  block5: { a: 0.065, S: 3.0e-4, t: 0.014, qH: 38, helm: 0.55, midi: 72 },
};
// Untuned sets are only graded by size; these offsets (semitones) stand for one such set.
const UNTUNED = { block1: -0.6, block2: 0.9, block3: -1.3, block4: 0.7, block5: -0.4 };
// Slit wood block: a thin maple lip over a long, narrow slot.
const WOODBLOCK = { a: 0.05, S: 4e-4, t: 0.006, qH: 14, helm: 0.8, midi: 86.5 };
const MALLETS = {
  hard: { m: 0.02, Tc: 1.5e-4, e: 0.6 },
  rubber: { m: 0.03, Tc: 5e-4, e: 0.7 },
  yarn: { m: 0.03, Tc: 1.4e-3, e: 0.3 },
};
// Fixed output scale: balanced around -23 dBFS at velocity 0.85 with soft-ceiling headroom at 1.0.
const OUT_GAIN = 4.6e-5;

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`temple-blocks: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function pick(name, v, def, list) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'string' || !list.includes(v)) throw new Error(`temple-blocks: unknown ${name} "${String(v)}" (${list.join(', ')})`);
  return v;
}

// The mode that carries the pitch: the second of the modes that couple to the cavity (the first is
// the Helmholtz mode below it).
const pitchMode = (modes) => modes.filter((m) => m.coupled)[1];

const tuned = new Map();
function tune(id, geo, fTarget) {
  const key = `${id}:${fTarget.toFixed(3)}`;
  if (tuned.has(key)) return tuned.get(key);
  const Le = geo.t + 1.7 * Math.sqrt(geo.S / Math.PI);
  const V = geo.S / (Le * (2 * Math.PI * geo.helm * fTarget / C_AIR) ** 2);
  // A thicker face is stiffer and sounds higher; bisection in log h.
  let lo = Math.log(2e-4), hi = Math.log(5e-2);
  for (let it = 0; it < 60; it++) {
    const mid = (lo + hi) / 2;
    const f = pitchMode(blockModes({ ...geo, V, h: Math.exp(mid), rStrike: 0.3, thStrike: 0 })).f;
    if (f > fTarget) hi = mid; else lo = mid;
  }
  const res = { V, h: Math.exp((lo + hi) / 2) };
  tuned.set(key, res);
  return res;
}

export function render({ voice = 'block3', velocity = 0.8, seed = 1, tuning = 'pentatonic', mallet = 'rubber' } = {}) {
  voice = pick('voice', voice, 'block3', meta.voices);
  tuning = pick('tuning', tuning, 'pentatonic', meta.tunings);
  mallet = pick('mallet', mallet, 'rubber', meta.mallets);
  const vel = num('velocity', velocity, 0.8, 0.01, 1);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [], `temple-blocks-${voice}-${mallet}`));

  const base = voice === 'woodblock' ? { ...WOODBLOCK, ...MAPLE } : { ...BLOCKS[voice], ...WOOD };
  const midi = base.midi + (tuning === 'untuned' && voice !== 'woodblock' ? UNTUNED[voice] : 0);
  const geo = { ...base, ...tune(voice, base, 440 * 2 ** ((midi - 69) / 12)) };
  const modes = blockModes({
    ...geo, rStrike: 0.2 + 0.25 * rand(), thStrike: 2 * Math.PI * rand(),
    eta: geo.eta * (0.9 + 0.2 * rand()), qH: geo.qH * (0.9 + 0.2 * rand()),
  });

  const M = MALLETS[mallet];
  const v = 0.18 + 3.42 * vel ** 1.12;
  const T = contactTime(M.Tc * (1.35 - 0.65 * vel), 1.5, v);
  const J = M.m * v * (1 + M.e);
  const tail = Math.min(1.4, Math.max(...modes.map((m) => m.tau)) * 6.91 + 0.03);
  const n = Math.round((tail + 0.004) * SR);
  const force = new Float64Array(n);
  const pulse = hertzPulse(T, 1.5, J);
  const t0 = Math.round(0.002 * SR);
  for (let i = 0; i < pulse.length && t0 + i < n; i++) force[t0 + i] = pulse[i];
  const fPitch = pitchMode(modes).f;
  const upperVel = 0.16 + 2.4 * vel ** 1.7;
  const out = new Float64Array(n);
  for (const md of modes) {
    if (md.f > 0.42 * SR) continue;
    const isUpper = md.f > fPitch * 1.12;
    const bright = isUpper ? upperVel : 1;
    const tau = isUpper ? md.tau * 2.8 : md.tau;
    addMode(out, force, { f: md.f * (1 + 0.003 * (2 * rand() - 1)), tau, amp: md.amp * bright });
  }
  let y = biquad(out, 'hp', 60, 0.7);
  y = biquad(y, 'lp', 2800 + 10200 * vel ** 1.35, 0.65);
  for (let i = 0; i < n; i++) {
    const s = y[i] * OUT_GAIN;
    y[i] = Math.abs(s) > 0.84 ? Math.sign(s) * (0.84 + 0.1 * Math.tanh((Math.abs(s) - 0.84) / 0.1)) : s;
  }
  return edges(y, 6, Math.min(0.04 * SR, n * 0.25));
}
