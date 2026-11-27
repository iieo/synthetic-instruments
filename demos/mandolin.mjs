import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/mandolin.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1712);
let [out] = buffer(40);
let seed = 1;
const human = (sec) => sec + (r() - 0.5) * 0.008;

function note(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.9 + 0.2 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// Chop chords: three courses struck and muted at once, on the backbeat.
const CHOP = { G: [55, 62, 71], C: [55, 64, 72], D: [57, 66, 74], Em: [55, 64, 71] };
function chop(time, name) {
  CHOP[name].forEach((m, k) => note(human(time) + k * 0.004, m, { preset: 'warm', string: k, duration: 0.09, velocity: 0.7, gain: 0.45 }));
}

// Part 1: a picked tune in G at 132 bpm over chops on 2 and 4.
const e8 = 60 / 132 / 2;
const tune = [[67, 1], [71, 1], [74, 2], [72, 1], [71, 1], [69, 2], [67, 1], [69, 1], [71, 1], [72, 1], [74, 2], [79, 2],
  [78, 1], [76, 1], [74, 2], [72, 1], [71, 1], [69, 2], [71, 1], [69, 1], [67, 1], [66, 1], [67, 4]];
const prog1 = ['G', 'C', 'G', 'D', 'G', 'C', 'D', 'G'];
let t = 0.1;
for (let bar = 0; bar < prog1.length; bar++) for (const b of [2, 6]) chop(t + (bar * 8 + b) * e8, prog1[bar]);
for (const [m, len] of tune) {
  note(human(t), m, { duration: len * e8 * 0.95, velocity: len > 1 ? 0.85 : 0.72 });
  t += len * e8;
}
t = 0.1 + prog1.length * 8 * e8 + 0.3;

// Part 2: a slow tremolo melody, 66 bpm, over single picked bass notes.
const q = 60 / 66;
const slow = [[74, 2], [76, 1], [78, 1], [79, 3], [78, 1], [76, 2], [74, 2], [71, 2], [72, 1], [69, 1], [67, 4]];
const bass = [[55, 0], [59, 4], [60, 8], [62, 12], [55, 16]];
for (const [m, at] of bass) note(t + at * q, m, { preset: 'warm', duration: 3.6 * q, velocity: 0.6, gain: 0.55 });
for (const [m, len] of slow) {
  note(human(t), m, { preset: 'tremolo', duration: len * q * 0.97, velocity: 0.72, tremoloRate: 12 + 2 * r() });
  t += len * q;
}

const end = Math.min(out.length, Math.round((t + 0.6) * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.05 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('mandolin.wav'), [out]);
console.log('mandolin.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
