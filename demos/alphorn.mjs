import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render, KEYS } from '../instruments/alphorn.mjs';
import { room } from '../instruments/trumpet/room.mjs';
import { OnePoleLP } from '../instruments/trumpet/dsp.mjs';
import { outPath } from './lib/out.mjs';

// A slow call on an alphorn in F-sharp, written in natural tones (partial numbers). Partial 11,
// the alphorn fa, sounds between B and C. The valley answers each phrase with a dark echo.
const beat = 60 / 63, START = 0.3, KEY = 'f#';
const tone = (n) => KEYS[KEY] + 12 * Math.log2(n);
// [beat, partial, beats, velocity, preset]
const line = [
  [0, 6, 1, 0.5, 'soft'], [1, 8, 2, [0.55, 0.65], 'soft'], [3, 9, 0.5, 0.55, 'soft'], [3.5, 10, 0.5, 0.55, 'soft'],
  [4, 8, 1, 0.55, 'soft'], [5, 6, 3, [0.6, 0.3], 'soft'],
  [9.5, 8, 0.5, 0.55, 'soft'], [10, 10, 0.5, 0.58, 'soft'], [10.5, 12, 2, [0.6, 0.7], 'soft'], [12.5, 11, 1, 0.62, 'soft'],
  [13.5, 10, 1, 0.58, 'soft'], [14.5, 9, 0.5, 0.55, 'soft'], [15, 8, 2.5, [0.6, 0.3], 'soft'],
  [19, 12, 0.5, 0.75, 'call'], [19.5, 13, 0.5, 0.78, 'call'], [20, 12, 1, 0.8, 'call'], [21, 10, 1, 0.75, 'call'],
  [22, 12, 2.5, [0.85, 0.5], 'call'],
  [26, 8, 1, 0.55, 'soft'], [27, 6, 1, 0.5, 'soft'], [28, 5, 1, 0.5, 'soft'], [29, 4, 4, [0.55, 0.12], 'soft'],
];

const total = START + 33 * beat + 4.5;
const [dry] = buffer(total);
const t = performance.now();
line.forEach(([b, n, len, velocity, preset], i) => {
  const duration = Math.max(0.15, len * beat - 0.05);
  mixInto(dry, render({ midi: tone(n), key: KEY, velocity, duration, preset, seed: 5 + i, tongue: 0.5 }), Math.round((START + b * beat) * SR));
});
// Valley echo: two late reflections from the slopes opposite, darker and quieter each time.
const wet = new Float64Array(dry.length);
for (const [delay, gain, fc] of [[0.95, 0.32, 1800], [1.9, 0.16, 1200]]) {
  const lp = new OnePoleLP(fc, SR), d = Math.round(delay * SR);
  for (let i = d; i < dry.length; i++) wet[i] += gain * lp.tick(dry[i - d]);
}
for (let i = 0; i < dry.length; i++) dry[i] += wet[i];
const [L, R] = room(dry, { wet: 0.25, rt60: 2.6, damp: 5000 });
console.log(`rendered ${line.length} notes in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([L, R], -3);
console.log(stats([L, R]));
writeWav(outPath('alphorn.wav'), [L, R]);
