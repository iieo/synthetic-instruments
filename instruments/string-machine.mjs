import { SR, rng } from '../lib/audio.mjs';
import { clamp, pulseBL, SVF, decimate, dcBlock, fadeIn, fadeOut, ceilPeak, noteSeed } from './synth/dsp.mjs';
import { monoBelow } from './reese/osc.mjs';
import { ensemble } from './string-machine/bbd.mjs';

const OS = 4, FS = SR * OS;

// Top-octave generator: one 2.00024 MHz clock divided by twelve integers gives C8 to B8, every lower
// octave is a flip-flop. The integer divisors put each note up to two cents off equal temperament.
const CLOCK = 2000240;
const DIVISORS = [478, 451, 426, 402, 379, 358, 338, 319, 301, 284, 268, 253];
export const dividerHz = (midi) => {
  const pc = ((midi % 12) + 12) % 12, oct = (108 + pc - midi) / 12;
  return CLOCK / DIVISORS[pc] / 2 ** oct;
};

// feet: level of 16', 8' and 4' (octave -1, 0, +1). formants: [Hz, Q, gain] band-passes added to a
// low-passed through path. attack/release: RC keying time constants in seconds.
const PRESETS = {
  strings: {
    feet: [0, 1, 0.55], attack: 0.16, release: 0.45, hp: 180, lp: 5200, through: 0.55,
    formants: [[420, 1.8, 0.5], [1250, 2.2, 0.9], [2900, 2.5, 0.45]], ensemble: 1, gain: 0.36,
  },
  cello: {
    feet: [0.85, 1, 0], attack: 0.12, release: 0.35, hp: 55, lp: 2600, through: 0.7,
    formants: [[240, 2, 0.8], [620, 2.4, 0.6], [1500, 2.5, 0.3]], ensemble: 0.85, gain: 0.5,
  },
  brass: {
    feet: [0.4, 1, 0.3], attack: 0.045, release: 0.22, hp: 90, lp: 7000, through: 0.9,
    formants: [[1050, 1.6, 0.7]], sweep: { from: 500, to: 3800, tau: 0.09, sustain: 0.45, q: 1.6 }, ensemble: 0.45, gain: 0.27,
  },
  vox: {
    feet: [0, 1, 0.25], attack: 0.3, release: 0.6, hp: 140, lp: 4200, through: 0.12,
    formants: [[680, 7, 1], [1080, 8, 0.6], [2600, 10, 0.35], [3300, 10, 0.2]], ensemble: 1, deep: true, gain: 1.15,
  },
};

export const meta = {
  name: 'String Machine', range: [24, 96], presets: Object.keys(PRESETS),
  ranges: { strings: [36, 96], cello: [24, 72], brass: [28, 88], vox: [36, 88] },
};

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`string-machine: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

/**
 * One key of a divide-down string ensemble. `ensemble` (0..1) blends from the dry organ signal to
 * the three chorus lines, `attack` and `release` (seconds) override the keying time constants.
 * Returns [left, right].
 */
export function render({
  midi = 60, velocity = 0.8, duration = 1, seed = 1, preset = 'strings', ensemble: ens, attack, release,
} = {}) {
  if (preset == null) preset = 'strings';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`string-machine: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  midi = Math.round(num('midi', midi, 60, ...meta.range));
  const vel = num('velocity', velocity, 0.8, 0, 1);
  const dur = num('duration', duration, 1, 0.02, 30);
  num('seed', seed, 1, -Infinity, Infinity);
  const mix = num('ensemble', ens, P.ensemble, 0, 1);
  const atk = num('attack', attack, P.attack, 0.003, 3);
  const rel = num('release', release, P.release, 0.02, 4);

  const rand = rng(noteSeed(seed, [midi], `string-machine-${preset}`));
  const f8 = dividerHz(midi);
  const lowest = P.feet[0] > 0 ? -1 : 0;
  const fLow = f8 * 2 ** lowest;
  // Release ends after 6 time constants (-52 dB), then a short fade pins it to zero.
  const tail = 6 * rel, chorusPad = 0.02;
  const nOut = Math.round((dur + tail + chorusPad) * SR);
  const n = nOut * OS;

  // Octave squares j = 0.. at fLow * 2^j, all derived from one phase as in a flip-flop chain.
  // A foot at octave o sums squares o, o+1, ... with weights 1, 1/2, 1/4, ...: a falling staircase saw.
  const top = [];
  for (let j = 0; fLow * 2 ** j < 0.22 * FS && j < 9; j++) top.push(j);
  const w = new Float64Array(top.length);
  P.feet.forEach((lvl, fi) => {
    if (!lvl) return;
    const o = fi - 1 - lowest;
    for (let k = 0; k < 6 && o + k < w.length; k++) w[o + k] += lvl * 0.5 * 2 ** -k;
  });
  const x = new Float64Array(n), dt = fLow / FS;
  let p = rand();
  for (let i = 0; i < n; i++) {
    p += dt; if (p >= 1) p -= 1;
    let s = 0, m = 1;
    for (let j = 0; j < w.length; j++, m *= 2) {
      if (w[j]) { const q = p * m; s += w[j] * pulseBL(q - Math.floor(q), dt * m, 0.5); }
    }
    x[i] = s;
  }
  const y = decimate(x, OS);

  // Keying: capacitor charge and discharge, velocity only scales the level.
  const ga = 1 - Math.exp(-1 / (atk * SR)), gr = 1 - Math.exp(-1 / (rel * SR));
  const hp = new SVF(), lp = new SVF(), lp2 = new SVF(), sw = P.sweep ? new SVF() : null;
  const lpHz = P.lp * (0.35 + 0.75 * vel);
  hp.set(P.hp, 0.6); lp.set(lpHz, 0.7); lp2.set(lpHz * 1.3, 0.6);
  const bands = P.formants.map(([f, q, g]) => { const b = new SVF(); b.set(f, q); return { b, g: g / q }; });
  const gate = Math.round(dur * SR);
  let env = 0;
  for (let i = 0; i < y.length; i++) {
    env += (i < gate ? 1 - env : -env) * (i < gate ? ga : gr);
    let v = y[i];
    hp.tick(v); v = hp.hp;
    if (sw) {
      const t = i / SR, S = P.sweep;
      const e = S.sustain + (1 - S.sustain) * Math.exp(-t / S.tau);
      sw.set(S.from + (S.to - S.from) * e * (0.5 + 0.5 * vel) * Math.min(1, t / 0.03 + 0.2), S.q);
      v = sw.tick(v);
    }
    let o = P.through * lp2.tick(lp.tick(v));
    for (const { b, g } of bands) { b.tick(v); o += g * b.bp; }
    y[i] = o * env;
  }

  const lines = ensemble(y, P.deep
    ? { slowDepth: 0.0024, fastDepth: 0.00026, base: 0.0075, phase: 2 * Math.PI * rand() }
    : { phase: 2 * Math.PI * rand() });
  const L = new Float64Array(y.length), R = new Float64Array(y.length), g = P.gain * 1.35 * (0.05 + 0.95 * vel ** 1.25);
  const dry = 1 - mix;
  for (let i = 0; i < y.length; i++) {
    const [a, b, c] = [lines[0][i], lines[1][i], lines[2][i]];
    L[i] = g * (dry * y[i] + mix * (0.62 * a + 0.38 * c + 0.2 * b));
    R[i] = g * (dry * y[i] + mix * (0.62 * b + 0.38 * c + 0.2 * a));
  }
  monoBelow(L, R, 110);
  dcBlock(L, 10); dcBlock(R, 10);
  fadeIn([L, R], 0.002);
  fadeOut([L, R], Math.min(0.05, rel));
  ceilPeak([L, R], -1);
  return [L, R];
}
