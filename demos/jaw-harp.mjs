import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/jaw-harp.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1716);
let [out] = buffer(32);
let seed = 1;

function pluck(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.9 + 0.2 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR + (r() - 0.5) * 0.008 * SR), gain);
}

// One harp in A2 (110 Hz). The pitch of the harp never changes; the mouth moves the resonance.
const H = 45;
const b = 60 / 96;
let t = 0.1;

// Part 1: slow single plucks, each with its own mouth movement.
for (const preset of ['drone', 'wow', 'yoi', 'wow']) {
  pluck(t, H, { preset, duration: 2 * b * 0.95, velocity: 0.8 });
  t += 2 * b;
}

// Part 2: a rhythm in eighths and sixteenths. Accented plucks open to "wow", the soft ones stay on
// "o"; every bar ends on a quick "yoi".
const s16 = b / 4;
const groove = [[0, 'wow', 0.9, 2], [2, 'drone', 0.6, 2], [3, 'drone', 0.5, 1], [4, 'wow', 0.8, 2], [6, 'drone', 0.6, 1],
  [7, 'drone', 0.5, 1], [8, 'wow', 0.9, 3], [11, 'drone', 0.55, 1], [12, 'yoi', 0.8, 4]];
for (let bar = 0; bar < 4; bar++) {
  for (const [s, preset, v, len] of groove) pluck(t + (bar * 16 + s) * s16, H, { preset, velocity: v, duration: len * s16 });
}
t += 64 * s16;

// Part 3: a melody from the harmonics of A2. The mouth holds one harmonic per pluck.
const tune = [[6, 2], [8, 1], [9, 1], [10, 2], [9, 1], [8, 1], [6, 2], [5, 2], [6, 1], [8, 1], [10, 1], [12, 1], [10, 2], [8, 2], [6, 4]];
for (const [h, len] of tune) {
  pluck(t, H, { harmonic: h, duration: len * b * 0.5 * 0.95, velocity: 0.75 });
  t += len * b * 0.5;
}
pluck(t, H, { preset: 'twang', duration: 2.2, velocity: 0.9 });
t += 2.6;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.08 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('jaw-harp.wav'), [out]);
console.log('jaw-harp.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
