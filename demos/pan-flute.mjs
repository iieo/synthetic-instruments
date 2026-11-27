import { buffer, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/pan-flute.mjs';
import { playLine } from '../instruments/recorder/score.mjs';
import { room } from '../instruments/winds/room.mjs';
import { outPath } from './lib/out.mjs';

// A slow tune in A minor on the nai, with scoops into the long notes and falls at the phrase ends,
// over quiet low pipes blown softly. [midi | null, beats, velocity, options]
const L = { articulation: 'legato' }, up = { bend: 'scoop' }, down = { bend: 'fall' };
const melody = [
  [76, 1, 0.6, up], [81, 2, 0.75], [80, 0.5, 0.65], [81, 0.5, 0.65, L], [83, 1, 0.7],
  [84, 2, 0.8, up], [83, 0.5, 0.7], [81, 0.5, 0.65, L], [80, 1, 0.65], [81, 3, 0.7, down],
  [null, 1],
  [69, 0.5, 0.6], [72, 0.5, 0.65], [76, 1, 0.7], [74, 0.5, 0.65], [72, 0.5, 0.6, L], [71, 1, 0.6],
  [72, 0.5, 0.6], [74, 0.5, 0.65], [76, 2, 0.7, up], [null, 0.5],
  [88, 1.5, 0.85, up], [86, 0.5, 0.75], [84, 0.5, 0.75, L], [83, 0.5, 0.7, L], [81, 0.5, 0.7, L], [80, 1, 0.7],
  [83, 1, 0.7], [81, 4, 0.65, down],
];
const low = [
  [57, 8, 0.35], [57, 6, 0.3], [64, 6, 0.3], [null, 0.5], [57, 4, 0.35], [57, 8, 0.3],
];

const bpm = 66;
const [dry] = buffer(36.5);
const t = performance.now();
playLine(dry, render, melody, { bpm, seed: 1, preset: 'nai' });
playLine(dry, render, low, { bpm, seed: 201, preset: 'soft', vibrato: 'off' });
const y = room(dry, { rt60: 2.2, wet: 0.24 });
console.log(`rendered in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([y], -3);
writeWav(outPath('pan-flute.wav'), [y]);
console.log('out/pan-flute.wav', stats([y]));
