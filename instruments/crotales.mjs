import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, noteSeed, OnePole } from './synth/dsp.mjs';
import { hertzPulse, contactTime, addMode, contactNoise, airRolloff } from './mallets/core.mjs';
import { frictionBank } from './glass-harmonica/friction.mjs';

export const meta = { name: 'Crotales', range: [84, 108], presets: ['mallet', 'bow'] };

// Modes of a thick bronze disc held at a central stem, as [m, n, ratio to (2,0), weight at the rim].
// The (m,0) family follows the free plate with a thickness correction; the stem raises the
// axisymmetric (0,1) and the (1,1) mode, which have motion at the centre.
const MODES = [
  [2, 0, 1, 1], [3, 0, 2.3, 0.85], [0, 1, 2.62, 0.35], [4, 0, 3.86, 0.7], [1, 1, 4.36, 0.3],
  [5, 0, 5.78, 0.5], [2, 1, 6.62, 0.25], [6, 0, 8.4, 0.35], [7, 0, 10.6, 0.2],
];
// Loss factor of bronze (material plus radiation), rising slowly with frequency.
const eta = (f) => 1.6e-4 + 0.8e-4 * Math.sqrt(f / 1000);
const DAMPED_TAU = 0.05;
// Bow: effective modal mass (kg) at C6 and rosin friction.
const BOW = { mass: 0.004, speed: 0.08, friction: { muS: 0.9, muD: 0.32, v0: 0.025 } };
// Measured flattening of the bowed tone against the free disc (cents) at MIDI 84, 90, 96, 102, 108.
const BOW_LOCK = [-11.9, -8.8, -5.7, -3.2, -0.7];
// Fixed output scales: the loudest note at velocity 1 peaks near -3 dBFS.
const GAIN = { mallet: 0.19, bow: 4.4 };

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`crotales: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

function bowLock(midi) {
  const u = clamp((midi - 84) / 6, 0, BOW_LOCK.length - 1.001), i = Math.floor(u);
  return BOW_LOCK[i] + (BOW_LOCK[i + 1] - BOW_LOCK[i]) * (u - i);
}

// Every mode with m > 0 is a pair (cos and sin m theta); casting and turning leave them a little
// apart, which gives the slow beating of the ring.
function modeSet(f1, rand) {
  const list = [];
  for (const [m, n, r, w] of MODES) {
    const f = f1 * r * (r === 1 ? 1 : 1 + 0.004 * (rand() - 0.5));
    if (f > 15000) continue;
    const split = m > 0 ? 0.0002 + 0.0006 * rand() : 0;
    const members = m > 0 ? [0, Math.PI / 2] : [0];
    for (const ang of members) list.push({ m, n, f: f * (1 + (ang ? split : 0)), w, ang });
  }
  return list;
}

/**
 * One crotale. preset 'mallet': struck at the rim with a hard mallet; `duration` is when the hand
 * damps it. preset 'bow': a bass bow drawn across the rim for `duration` seconds, then the disc rings
 * on. `velocity` is the mallet speed, or bow force and speed together.
 */
export function render({ midi, velocity = 0.8, duration = 6, seed = 1, preset = 'mallet' } = {}) {
  if (preset == null) preset = 'mallet';
  if (typeof preset !== 'string' || !meta.presets.includes(preset)) {
    throw new Error(`crotales: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  }
  midi = num('midi', midi, 96, ...meta.range);
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const dur = num('duration', duration, 6, preset === 'bow' ? 0.3 : 0.02, 30);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [midi], `crotales-${preset}`));
  const bow = preset === 'bow';
  const f1 = midiToHz(midi) * 2 ** (((bow ? -bowLock(midi) : 0) + (rand() * 2 - 1) * 0.8) / 1200);
  const modes = modeSet(f1, rand);
  const theta = 2 * Math.PI * rand();
  const t60 = (f) => Math.min(14, 2.2 / (f * eta(f)));

  if (!bow) {
    const speed = 0.04 + 0.96 * vel ** 1.55;
    const contact = Math.max(0.05e-3, contactTime(0.11e-3 * (1.25 - 0.45 * vel) * (1047 / f1) ** 0.15, 1.5, speed));
    const force = hertzPulse(contact, 1.5, speed);
    const longest = t60(f1);
    const len = Math.ceil((Math.min(dur + 0.6, longest + 0.1)) * SR);
    const out = new Float64Array(len);
    const dampAt = Math.round(dur * SR);
    const rollHz = 5500 + 6500 * vel;
    for (const md of modes) {
      const shape = md.m === 0 ? 1 : Math.cos(md.m * theta + md.ang);
      const amp = md.w * shape * airRolloff(md.f, rollHz, 2) * (1 + 0.1 * (rand() - 0.5));
      addMode(out, force, { f: md.f, tau: t60(md.f) / 6.91, amp, tauDamped: DAMPED_TAU, dampAt });
    }
    const tick = contactNoise(len, contact, 0.095 * speed * (0.35 + 0.85 * vel), rand);
    for (let i = 0; i < tick.length; i++) out[i] += tick[i];
    return finish(out, GAIN.mallet * 1.15 * (f1 / 1047) ** 0.5);
  }

  // Bowing: the bow sits on one point of the rim and so picks the orientation of each pair.
  const bank = { f: [], t60: [], mass: [], phi: [], gout: [] };
  const mass = BOW.mass * (1047 / f1) ** 0.5;
  for (const md of modes) {
    bank.f.push(md.f); bank.t60.push(t60(md.f)); bank.mass.push(mass);
    // The bow pulls tangentially, which drives the (m,0) modes with 1/m of their radial amplitude.
    const tang = md.m === 0 ? 0.05 : md.n === 0 ? 1 / md.m : 0.3 / md.m;
    bank.phi.push(tang * md.w * Math.cos(md.ang + 0.04 * (rand() - 0.5)));
    bank.gout.push(md.w * Math.cos(md.ang + 0.5) * airRolloff(md.f, 7000 + 4000 * vel, 2));
  }
  const fN = 0.8 + 1.2 * vel, vb = BOW.speed * (0.4 + 0.6 * vel);
  const nOn = Math.round(dur * SR), nA = Math.round(0.045 * SR), nR = Math.round(0.05 * SR);
  const ring = Math.min(10, t60(f1) * 0.8);
  const n = nOn + nR + Math.round(ring * SR);
  const force = (i) => {
    if (i >= nOn + nR) return 0;
    let e = i < nA ? 0.5 - 0.5 * Math.cos((Math.PI * i) / nA) : 1;
    if (i > nOn) e *= 0.5 + 0.5 * Math.cos((Math.PI * (i - nOn)) / nR);
    return fN * e;
  };
  const noise = new Float64Array(nOn + nR);
  const lp = new OnePole(800);
  for (let i = 0; i < noise.length; i++) noise[i] = lp.lp((rand() * 2 - 1) * 0.12);
  const y = frictionBank(bank, { n, force, speed: () => vb, friction: BOW.friction, noise, initKick: 0.012 * vb });
  return finish(y, GAIN.bow * (0.14 + 0.86 * vel ** 1.4));
}

function finish(y, gain) {
  const n = y.length, out = new Float64Array(n), hp = new OnePole(40);
  for (let i = 0; i < n; i++) {
    const s = hp.hp(y[i]) * gain;
    out[i] = Math.abs(s) > 0.84 ? Math.sign(s) * (0.84 + 0.1 * Math.tanh((Math.abs(s) - 0.84) / 0.1)) : s;
  }
  const fade = Math.min(n, Math.round(0.06 * SR));
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
  for (let i = 0; i < 6 && i < n; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / 6);
  out[0] = 0;
  return out;
}
