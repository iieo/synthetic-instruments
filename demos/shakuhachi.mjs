import { buffer, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/shakuhachi.mjs';
import { playLine } from '../instruments/recorder/score.mjs';
import { room } from '../instruments/winds/room.mjs';
import { outPath } from './lib/out.mjs';

// Free phrases in the style of a honkyoku on the D shakuhachi: long breaths, meri and nayashi on
// the low notes, a muraiki attack, yuri on the high held note. One beat is one second.
// [midi | null, beats, velocity, options]
const L = { articulation: 'legato' };
const phrases = [
  [62, 3.2, 0.5, { bend: 'nayashi' }], [null, 0.6],
  [65, 1.6, 0.55, { bend: 'meri' }], [67, 2.6, 0.6, { vibrato: 'on' }], [null, 0.8],
  [69, 0.9, 0.85, { preset: 'muraiki' }], [72, 2, 0.7, { vibrato: 0.6 }], [69, 1, 0.6, L], [67, 2.6, 0.55, { bend: 'fall' }], [null, 0.8],
  [74, 1.1, 0.7], [77, 2.4, 0.8, { bend: 'nayashi' }], [79, 1, 0.75], [81, 3.2, 0.85, { vibrato: 1.5 }],
  [79, 0.7, 0.7, L], [77, 0.7, 0.65, L], [74, 2.8, 0.6, { bend: 'fall' }], [null, 0.8],
  [62, 4.2, 0.5, { preset: 'muraiki' }],
];

const [dry] = buffer(39);
const t = performance.now();
playLine(dry, render, phrases, { bpm: 60, seed: 1, preset: 'kinko' });
const y = room(dry, { rt60: 2.4, wet: 0.22 });
console.log(`rendered in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([y], -3);
writeWav(outPath('shakuhachi.wav'), [y]);
console.log('out/shakuhachi.wav', stats([y]));
