import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/flugelhorn.mjs';
import { room } from '../instruments/trumpet/room.mjs';
import { outPath } from './lib/out.mjs';

// A ballad line in B-flat major at 64 bpm with lightly swung eighths. The dark preset plays the
// first phrase, the warm one the middle, the bright one the climax.
const BPM = 64, beat = 60 / BPM, SWING = 0.6, START = 0.3;
const at = (b) => {
  const whole = Math.floor(b), frac = b - whole;
  return (whole + (Math.abs(frac - 0.5) < 1e-9 ? SWING : frac)) * beat + START;
};
// [beat, midi, beats, velocity, preset, extra]
const line = [
  [0, 65, 0.5, 0.4, 'dark'], [0.5, 67, 0.5, 0.42, 'dark'], [1, 70, 2, [0.45, 0.5], 'dark'],
  [3, 69, 0.5, 0.42, 'dark'], [3.5, 67, 0.5, 0.42, 'dark'], [4, 65, 1, 0.42, 'dark'], [5, 62, 2.5, [0.45, 0.3], 'dark'],
  [8, 62, 0.5, 0.5, 'warm', { tongue: 0.5 }], [8.5, 63, 0.5, 0.52, 'warm', { tongue: 0.4 }], [9, 65, 0.5, 0.55, 'warm', { tongue: 0.4 }],
  [9.5, 67, 0.5, 0.56, 'warm', { tongue: 0.4 }], [10, 70, 1.5, 0.58, 'warm', { tongue: 0.4 }], [11.5, 72, 0.5, 0.58, 'warm', { tongue: 0.4 }],
  [12, 74, 2, [0.55, 0.65], 'warm', { tongue: 0.4 }],
  [14, 75, 0.5, 0.72, 'bright', { tongue: 0.6 }], [14.5, 77, 0.5, 0.75, 'bright', { tongue: 0.5 }],
  [15, 79, 2, [0.78, 0.9], 'bright', { tongue: 0.5 }], [17, 77, 0.5, 0.75, 'bright', { tongue: 0.5 }],
  [17.5, 74, 0.5, 0.7, 'bright', { tongue: 0.5 }], [18, 72, 1, 0.65, 'warm', { tongue: 0.4 }],
  [19, 70, 0.5, 0.5, 'warm', { tongue: 0.3 }], [19.5, 67, 0.5, 0.45, 'dark'], [20, 65, 1, 0.42, 'dark'],
  [21, 70, 3.5, [0.45, 0.12], 'dark'],
];

const total = START + 25 * beat + 2.5;
const [dry] = buffer(total);
const t = performance.now();
line.forEach(([b, midi, len, velocity, preset, extra = {}], i) => {
  const duration = Math.max(0.1, len * beat - 0.03);
  mixInto(dry, render({ midi, velocity, duration, preset, seed: 31 + i, ...extra }), Math.round(at(b) * SR));
});
const [L, R] = room(dry, { wet: 0.28, rt60: 1.8 });
console.log(`rendered ${line.length} notes in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([L, R], -3);
console.log(stats([L, R]));
writeWav(outPath('flugelhorn.wav'), [L, R]);
