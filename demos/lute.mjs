import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/lute.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1585);
let [out] = buffer(38);
let seed = 1;
const human = (sec) => sec + (r() - 0.5) * 0.012;

function note(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.7, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.9 + 0.2 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// Part 1: a pavan in G minor, 76 bpm. The thumb plays a bass every half note on the low courses,
// the fingers the tune above it; the bass lands a moment before the treble, as lutenists do.
const q = 60 / 76;
const tune = [[70, 2], [69, 1], [67, 1], [66, 2], [67, 2], [69, 1], [70, 1], [72, 1], [70, 1], [69, 4],
  [74, 2], [72, 1], [70, 1], [69, 2], [67, 1], [69, 1], [70, 1], [69, 1], [67, 1], [66, 1], [67, 4]];
const bass = [43, 50, 50, 51, 48, 46, 50, 50, 46, 45, 50, 48, 51, 50, 43, 43];
let t = 0.15;
bass.forEach((m, k) => note(t + k * 2 * q - 0.015, m, { duration: 2 * q, velocity: 0.62, gain: 0.85 }));
for (const [m, len] of tune) {
  note(human(t), m, { duration: len * q, velocity: len >= 2 ? 0.75 : 0.62 });
  t += len * q;
}

// Part 2: a running division close to the bridge, then the closing chord rolled up with the thumb.
const e8 = q / 2;
const run = [67, 69, 70, 72, 74, 72, 70, 69, 67, 66, 67, 69, 70, 69, 67, 66];
note(t - 0.015, 43, { duration: 8 * e8, velocity: 0.6, gain: 0.8 });
note(t + 8 * e8 - 0.015, 50, { duration: 8 * e8, velocity: 0.6, gain: 0.8 });
run.forEach((m, k) => note(human(t + k * e8), m, { preset: 'ponticello', duration: e8 * 1.1, velocity: k % 4 === 0 ? 0.75 : 0.6 }));
t += run.length * e8;
// G minor across all six courses: G2 D3 G3 Bb3 D4 G4.
[43, 50, 55, 58, 62, 67].forEach((m, k) => note(t + k * 0.035, m, { course: k, duration: 3, velocity: 0.7 - 0.03 * k, gain: 0.8 }));
t += 3.6;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.05 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('lute.wav'), [out]);
console.log('lute.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
