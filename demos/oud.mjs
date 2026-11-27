import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/oud.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1931);
let [out] = buffer(36);
let seed = 1;

// Maqam bayati on D: D, E half-flat, F, G, A, Bb, C, D. The key for E sounds a quarter tone low.
const B = [50, 52, 53, 55, 57, 58, 60, 62, 64, 65, 67, 69, 70, 72, 74];
const deg = (d) => B[d + 7];

function note(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, maqam: 'bayati', velocity: Math.min(1, velocity * (0.92 + 0.16 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// Part 1: taqsim, free time. Long notes get vibrato, some are reached by sliding along the bare neck,
// the low strings answer now and then.
let t = 0.1;
note(t, 50, { duration: 2.4, velocity: 0.8, gain: 0.8 });
const taqsim = [
  [0, 0.9, {}], [1, 0.45, {}], [2, 0.45, {}], [3, 1.6, { vibrato: 20 }],
  [2, 0.35, {}], [1, 0.35, {}], [2, 0.35, {}], [4, 1.8, { slide: -2, slideTime: 0.2, vibrato: 25 }],
  [3, 0.4, {}], [2, 0.4, {}], [1, 0.9, { vibrato: 15 }], [0, 2.2, { vibrato: 20 }],
];
for (const [d, len, o] of taqsim) {
  note(t, deg(d), { duration: len, ...o });
  t += len;
}
note(t - 2.2, 45, { duration: 2.2, velocity: 0.7, gain: 0.7 });
t += 0.3;

// Part 2: a rhythmic phrase over maqsum (dum tak - tak dum - tak -), 104 bpm.
const s16 = 60 / 104 / 4;
const dum = [0, 6, 10];
const phrase = [
  [0, 4], [2, 3], [3, 4], [4, 5], [6, 4], [8, 3], [10, 2], [12, 1], [14, 2],
  [16, 3], [18, 4], [19, 5], [20, 6], [22, 5], [24, 4], [26, 3], [28, 2], [30, 1],
  [32, 2], [34, 1], [35, 2], [36, 3], [38, 2], [40, 1], [42, 0], [44, -1], [46, 0],
  [48, 1], [50, 2], [52, 1], [54, 0], [56, 0], [60, 0],
];
for (const [s, d] of phrase) note(t + s * s16, deg(d), { duration: s16 * 2.2, velocity: s % 8 === 0 ? 0.85 : 0.7 });
for (let bar = 0; bar < 4; bar++) for (const s of dum) note(t + (bar * 16 + s) * s16, 50, { duration: s16 * 3, velocity: 0.7, gain: 0.6, preset: 'muted' });
t += 64 * s16;

// Part 3: closing cadence on D with a slide and a long open string.
note(t, deg(4), { duration: 0.6, velocity: 0.8 });
note(t + 0.6, deg(3), { duration: 0.6 });
note(t + 1.2, deg(1), { duration: 1.0, slide: 1, slideTime: 0.3, vibrato: 15 });
note(t + 2.2, deg(0), { duration: 3.0, velocity: 0.85, vibrato: 20 });
note(t + 2.2, 50, { duration: 3.0, velocity: 0.75, gain: 0.8 });
t += 5.6;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.08 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('oud.wav'), [out]);
console.log('oud.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
