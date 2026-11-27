import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/dub-siren.mjs';
import { outPath } from './lib/out.mjs';

// Siren calls at 75 BPM, the echo set to a dotted eighth. Each preset gets a call and room for its
// echo tail, the last call pushes the feedback until the repeats nearly hold on their own.
const bpm = 75, beat = 60 / bpm;
const calls = [
  [0, { preset: 'classic', midi: 69, duration: 2 * beat }],
  [4, { preset: 'alarm', midi: 67, duration: 2 * beat }],
  [8, { preset: 'whoop', midi: 57, duration: 1.5 * beat }],
  [11, { preset: 'laser', midi: 76, duration: 0.5 * beat }],
  [11.75, { preset: 'laser', midi: 74, duration: 0.25 * beat }],
  [13, { preset: 'trill', midi: 72, duration: 2 * beat }],
  [17, { preset: 'classic', midi: 64, duration: 1 * beat, lfo: 'saw', depth: 12, rate: 1.2, feedback: 0.9 }],
];

const t0 = performance.now();
const rendered = calls.map(([b, opts], i) => ({ at: Math.round(b * beat * SR), x: render({ ...opts, bpm, velocity: 0.85, seed: i + 1 }) }));
const total = Math.max(...rendered.map((r) => r.at + r.x[0].length)) / SR + 0.2;
const [L, R] = buffer(total, 2);
for (const r of rendered) { mixInto(L, r.x[0], r.at); mixInto(R, r.x[1], r.at); }
normalizePeak([L, R], -1);
writeWav(outPath('dub-siren.wav'), [L, R]);
console.log(`${calls.length} calls, ${total.toFixed(1)} s, rendered in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log('dub-siren.wav', stats([L, R]));
