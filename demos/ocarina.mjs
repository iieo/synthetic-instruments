import { buffer, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/ocarina.mjs';
import { playLine } from '../instruments/recorder/score.mjs';
import { room } from '../instruments/winds/room.mjs';
import { outPath } from './lib/out.mjs';

// A small folk tune in C major on the alto ocarina, with a bass ocarina below and the soprano
// taking the last phrase an octave up. [midi | null, beats, velocity, options]
const L = { articulation: 'legato' };
const alto = [
  [79, 1, 0.6], [84, 1.5, 0.7], [83, 0.5, 0.65, L], [81, 1, 0.65], [79, 1, 0.6],
  [76, 1.5, 0.6], [77, 0.5, 0.6, L], [79, 2, 0.65], [null, 0.5], [72, 0.5, 0.55],
  [74, 1, 0.6], [76, 1, 0.6], [77, 1, 0.65], [81, 1, 0.7],
  [79, 1.5, 0.65], [77, 0.5, 0.6, L], [76, 1, 0.6], [74, 1, 0.55],
  [76, 1, 0.6], [79, 1.5, 0.7], [84, 0.5, 0.7, L], [83, 1, 0.65], [86, 1, 0.75],
  [84, 4, 0.7],
];
const soprano = [
  [91, 1, 0.6], [96, 1.5, 0.7], [95, 0.5, 0.65, L], [93, 1, 0.65], [91, 1, 0.6],
  [88, 1, 0.6], [86, 1, 0.6, L], [84, 4, 0.6],
];
const bass = [
  [60, 4, 0.45], [65, 4, 0.45], [60, 4, 0.45], [67, 4, 0.45],
  [65, 4, 0.45], [67, 4, 0.45], [60, 4, 0.45],
  [64, 4, 0.4], [65, 2, 0.4], [67, 2, 0.4], [60, 4, 0.4],
];

const bpm = 84;
const [dry] = buffer(36);
const t = performance.now();
const end = playLine(dry, render, alto, { bpm, seed: 1, preset: 'alto' });
playLine(dry, render, soprano, { bpm, at: end, seed: 50, preset: 'soprano' });
playLine(dry, render, bass, { bpm, seed: 90, preset: 'bass', vibrato: 'off' });
const y = room(dry, { rt60: 1.8, wet: 0.2 });
console.log(`rendered in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([y], -3);
writeWav(outPath('ocarina.wav'), [y]);
console.log('out/ocarina.wav', stats([y]));
