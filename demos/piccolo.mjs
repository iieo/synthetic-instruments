import { buffer, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/piccolo.mjs';
import { playLine } from '../instruments/recorder/score.mjs';
import { room } from '../instruments/winds/room.mjs';
import { outPath } from './lib/out.mjs';

// A short march in G major: the concert piccolo plays the tune, a fife answers with the second
// strain, and the piccolo closes it with a run up to G7.
// [midi | null, beats, velocity, options]
const L = { articulation: 'legato' }, S = { stacc: true };
const tune = [
  [86, 0.5, 0.7], [91, 0.5, 0.75], [95, 1, 0.8], [93, 0.5, 0.7, S], [91, 0.5, 0.7, S], [90, 1, 0.7],
  [88, 0.5, 0.65], [90, 0.5, 0.7, L], [91, 0.5, 0.7, L], [93, 0.5, 0.75, L], [95, 2, 0.8],
  [96, 0.5, 0.8], [95, 0.5, 0.75, S], [93, 0.5, 0.7, S], [91, 0.5, 0.7, S], [90, 1, 0.7], [86, 1, 0.65],
  [88, 0.5, 0.7], [90, 0.5, 0.7], [91, 0.5, 0.75], [88, 0.5, 0.7], [86, 2, 0.65], [null, 1],
];
const fife = [
  [83, 0.5, 0.8], [86, 0.5, 0.8], [91, 1, 0.85], [86, 0.5, 0.8, S], [83, 0.5, 0.8, S], [86, 1, 0.8],
  [84, 0.5, 0.8], [88, 0.5, 0.8], [93, 1, 0.85], [88, 0.5, 0.8, S], [84, 0.5, 0.8, S], [88, 1, 0.8],
  [86, 0.5, 0.85], [90, 0.5, 0.85], [93, 0.5, 0.85], [98, 0.5, 0.9], [96, 1, 0.85], [93, 1, 0.8],
  [91, 3, 0.8], [null, 1],
];
const close = [
  [79, 0.25, 0.7], [81, 0.25, 0.7], [83, 0.25, 0.72], [84, 0.25, 0.74], [86, 0.25, 0.76], [88, 0.25, 0.78], [90, 0.25, 0.8], [91, 0.25, 0.82],
  [93, 0.25, 0.84], [95, 0.25, 0.86], [96, 0.25, 0.88], [98, 0.25, 0.9], [100, 0.25, 0.92], [102, 0.25, 0.94], [103, 1, 0.95],
  [null, 0.5], [98, 0.5, 0.8, S], [103, 2.5, 0.9],
];

const bpm = 112;
const [dry] = buffer(25.5);
const t = performance.now();
let at = playLine(dry, render, tune, { bpm, seed: 1, preset: 'concert' });
at = playLine(dry, render, fife, { bpm, at, seed: 40, preset: 'fife' });
playLine(dry, render, close, { bpm, at, seed: 80, preset: 'concert' });
const y = room(dry, { rt60: 1.6, wet: 0.18 });
console.log(`rendered in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([y], -3);
writeWav(outPath('piccolo.wav'), [y]);
console.log('out/piccolo.wav', stats([y]));
