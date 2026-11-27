import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/bassoon.mjs';
import { room } from '../instruments/winds/room.mjs';
import { outPath } from './lib/out.mjs';

// A light march in G minor at 112 bpm: the bassoon plays the tune staccato over a contrabassoon
// walking bass, then sings a legato answer and ends low.
const BPM = 112, beat = 60 / BPM, START = 0.3;
const S = 'staccato', L = 'legato', T = 'tongue';
// [beat, midi, beats, velocity, articulation]
const tune = [
  [0, 55, 0.5, 0.6, S], [0.5, 58, 0.5, 0.6, S], [1, 62, 0.5, 0.65, S], [1.5, 58, 0.5, 0.6, S],
  [2, 60, 0.5, 0.62, S], [2.5, 63, 0.5, 0.64, S], [3, 62, 1, 0.66, T],
  [4, 62, 0.5, 0.62, S], [4.5, 60, 0.5, 0.6, S], [5, 58, 0.5, 0.6, S], [5.5, 57, 0.5, 0.6, S],
  [6, 55, 0.5, 0.62, S], [6.5, 54, 0.5, 0.62, S], [7, 55, 1, 0.65, T],
  [8, 50, 0.5, 0.62, S], [8.5, 55, 0.5, 0.64, S], [9, 58, 0.5, 0.66, S], [9.5, 62, 0.5, 0.68, S],
  [10, 67, 1, 0.72, T], [11, 66, 0.5, 0.66, S], [11.5, 63, 0.5, 0.64, S],
  [12, 62, 0.5, 0.64, S], [12.5, 60, 0.5, 0.62, S], [13, 57, 0.5, 0.62, S], [13.5, 54, 0.5, 0.62, S], [14, 55, 2, 0.66, T],
  // Legato answer, with vibrato.
  [16, 62, 1.5, 0.55, T], [17.5, 63, 0.5, 0.55, L], [18, 65, 1, 0.58, L], [19, 63, 1, 0.55, L],
  [20, 62, 1, 0.55, L], [21, 60, 1, 0.52, L], [22, 58, 2, 0.5, L],
  [24, 57, 1, 0.52, T], [25, 54, 1, 0.5, L], [26, 50, 1, 0.5, L], [27, 43, 3, [0.6, 0.3], T],
];
const bass = [
  [0, 31, 1], [1, 38, 1], [2, 36, 1], [3, 38, 1], [4, 34, 1], [5, 33, 1], [6, 31, 1], [7, 26, 1],
  [8, 31, 1], [9, 34, 1], [10, 36, 1], [11, 39, 1], [12, 38, 1], [13, 26, 1], [14, 31, 2],
  [16, 34, 2], [18, 29, 2], [20, 31, 2], [22, 27, 2], [24, 26, 2], [26, 26, 1], [27, 31, 3],
];

const total = START + 30 * beat + 2;
const [dry] = buffer(total);
const t = performance.now();
let k = 0;
tune.forEach(([b, midi, len, velocity, articulation], i) => {
  const next = tune[i + 1];
  const slur = next && next[4] === L && Math.abs(next[0] - (b + len)) < 1e-9;
  const duration = slur ? len * beat + 0.03 : len * beat * 0.9;
  const t0 = START + b * beat - (articulation === L ? 0.03 : 0);
  mixInto(dry, render({ preset: 'bassoon', midi, velocity, duration, articulation, seed: 40 + k++ }), Math.round(t0 * SR));
});
bass.forEach(([b, midi, len]) => {
  const duration = len * beat * (len > 1 ? 0.92 : 0.55);
  mixInto(dry, render({ preset: 'contrabassoon', midi, velocity: 0.55, duration, vibrato: 0, seed: 40 + k++ }), Math.round((START + b * beat) * SR), 0.8);
});
const wet = room(dry, { rt60: 1.5, wet: 0.2 });
console.log(`rendered ${k} notes in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([wet], -3);
console.log(stats([wet]));
writeWav(outPath('bassoon.wav'), [wet]);
