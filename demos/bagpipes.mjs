import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render, renderDrones } from '../instruments/bagpipes.mjs';
import { room } from '../instruments/trumpet/room.mjs';
import { outPath } from './lib/out.mjs';

// A slow march on the Highland pipes at 76 bpm. The drones sound throughout; the chanter plays
// without a gap between notes and separates them with grace notes, as pipers do.
const BPM = 76, beat = 60 / BPM, START = 1.6;
const N = { G: 67, A: 69, B: 71, C: 73, D: 74, E: 76, F: 78, g: 79, a: 81 };
// [beat, note, beats, grace]
const tune = [
  [0, 'A', 1.5, 'high-g'], [1.5, 'B', 0.5, 'off'], [2, 'C', 1, 'high-g'], [3, 'E', 1, 'high-g'],
  [4, 'F', 1.5, 'high-g'], [5.5, 'E', 0.5, 'off'], [6, 'C', 1, 'high-g'], [7, 'A', 1, 'd'],
  [8, 'B', 1.5, 'high-g'], [9.5, 'C', 0.5, 'off'], [10, 'B', 1, 'high-g'], [11, 'G', 1, 'd'],
  [12, 'A', 3, 'high-g'],
  [15, 'E', 0.5, 'high-g'], [15.5, 'F', 0.5, 'off'],
  [16, 'a', 1.5, 'off'], [17.5, 'g', 0.5, 'off'], [18, 'F', 1, 'high-g'], [19, 'E', 1, 'high-g'],
  [20, 'F', 1.5, 'high-g'], [21.5, 'E', 0.5, 'off'], [22, 'C', 1, 'high-g'], [23, 'B', 1, 'e'],
  [24, 'C', 1.5, 'high-g'], [25.5, 'B', 0.5, 'off'], [26, 'A', 1, 'high-g'], [27, 'G', 1, 'd'],
  [28, 'A', 3.5, 'high-g'],
];

const end = START + 31.5 * beat;
const total = end + 1.5;
const [dry] = buffer(total);
const t = performance.now();
// The drones come in first, while the bag fills, and stop a moment after the chanter.
mixInto(dry, renderDrones({ duration: end + 0.4, seed: 3 }), 0, 1.6);
tune.forEach(([b, note, len, grace], i) => {
  // Notes overlap by a few milliseconds: the chanter never stops sounding inside a tune.
  const duration = len * beat + 0.035;
  mixInto(dry, render({ preset: 'chanter', midi: N[note], velocity: 0.8, duration, grace, seed: 60 + i }), Math.round((START + b * beat - 0.02) * SR));
});
const [L, R] = room(dry, { wet: 0.22, rt60: 1.6 });
console.log(`rendered ${tune.length} notes and the drones in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([L, R], -3);
console.log(stats([L, R]));
writeWav(outPath('bagpipes.wav'), [L, R]);
