import { buffer, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/recorder.mjs';
import { playLine } from '../instruments/recorder/score.mjs';
import { room } from '../instruments/winds/room.mjs';
import { outPath } from './lib/out.mjs';

// A minuet in F major for two recorders: the soprano has the tune, the alto the lower voice.
// Each bar has three beats. [midi | null, beats, velocity, options]
const L = { articulation: 'legato' };
const soprano = [
  [84, 1, 0.7], [81, 0.5, 0.65], [82, 0.5, 0.65, L], [84, 1, 0.7],
  [77, 1, 0.6], [79, 1, 0.65], [81, 1, 0.7],
  [82, 1, 0.7], [79, 0.5, 0.65], [81, 0.5, 0.65, L], [82, 1, 0.7],
  [76, 1, 0.6], [77, 1, 0.65], [79, 1, 0.7],
  [81, 0.5, 0.7], [82, 0.5, 0.7, L], [84, 1, 0.75], [86, 1, 0.8],
  [84, 1, 0.75], [82, 0.5, 0.7], [81, 0.5, 0.7, L], [79, 1, 0.65],
  [81, 1, 0.7], [82, 0.5, 0.65], [81, 0.5, 0.65, L], [79, 1, 0.65],
  [77, 3, 0.6],
  [86, 1, 0.75], [84, 0.5, 0.7], [86, 0.5, 0.7, L], [88, 1, 0.8],
  [89, 1.5, 0.85], [88, 0.5, 0.8, L], [86, 1, 0.75],
  [84, 1, 0.7], [86, 0.5, 0.7], [84, 0.5, 0.7, L], [82, 1, 0.7],
  [81, 3, 0.65],
  [82, 1, 0.7], [84, 1, 0.75], [86, 1, 0.8],
  [84, 1, 0.75], [81, 1, 0.7], [77, 1, 0.65],
  [79, 1, 0.7], [81, 0.5, 0.65], [82, 0.5, 0.65, L], [79, 1, 0.65],
  [77, 3, 0.6, { vibrato: 'on' }],
];
const alto = [
  [69, 2, 0.55], [65, 1, 0.5],
  [69, 1, 0.5], [70, 1, 0.5], [72, 1, 0.55],
  [74, 2, 0.55], [70, 1, 0.5],
  [72, 1, 0.55], [69, 1, 0.5], [70, 1, 0.5],
  [72, 2, 0.55], [69, 1, 0.5],
  [76, 1, 0.55], [74, 1, 0.55], [70, 1, 0.5],
  [72, 2, 0.55], [70, 1, 0.5],
  [69, 3, 0.5],
  [70, 2, 0.55], [72, 1, 0.55],
  [69, 2, 0.55], [70, 1, 0.55],
  [69, 1, 0.5], [65, 1, 0.5], [67, 1, 0.5],
  [65, 3, 0.5],
  [67, 1, 0.5], [69, 1, 0.55], [70, 1, 0.55],
  [69, 2, 0.55], [72, 1, 0.55],
  [70, 1, 0.55], [72, 1, 0.55], [76, 1, 0.55],
  [69, 3, 0.5, { vibrato: 'on' }],
];

const bpm = 132;
const [dry] = buffer(25.5);
const t = performance.now();
playLine(dry, render, soprano, { bpm, seed: 1, preset: 'soprano' });
playLine(dry, render, alto, { bpm, seed: 101, preset: 'alto' });
const y = room(dry, { rt60: 1.4, wet: 0.2 });
console.log(`rendered in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([y], -3);
writeWav(outPath('recorder.wav'), [y]);
console.log('out/recorder.wav', stats([y]));
