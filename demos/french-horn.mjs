import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/french-horn.mjs';
import { room } from '../instruments/trumpet/room.mjs';
import { outPath } from './lib/out.mjs';

// A horn call in F major at 72 bpm: the open horn sounds the call, a stopped horn echoes its end
// from afar, the call returns forced and brassy (cuivré) and the open horn closes softly.
const BPM = 72, beat = 60 / BPM, START = 0.3;
// [beat, midi, beats, velocity, preset, extra]
const line = [
  // Call: rising fourth and fifth over the natural tones of the F side.
  [0, 60, 0.75, 0.55, 'open'], [0.75, 65, 0.25, 0.55, 'open'], [1, 65, 1.5, 0.62, 'open'],
  [2.5, 69, 0.5, 0.6, 'open'], [3, 72, 2, [0.6, 0.75], 'open'],
  [5, 70, 0.5, 0.58, 'open'], [5.5, 69, 0.5, 0.56, 'open'], [6, 67, 0.5, 0.55, 'open'], [6.5, 65, 1.5, [0.6, 0.4], 'open'],
  // Echo with the hand in the bell.
  [8.5, 69, 0.5, 0.6, 'stopped'], [9, 67, 0.5, 0.6, 'stopped'], [9.5, 65, 1.5, 0.62, 'stopped'],
  // The call again, forced.
  [11.5, 60, 0.75, 0.85, 'cuivre'], [12.25, 65, 0.25, 0.85, 'cuivre'], [12.5, 65, 1.5, 0.9, 'cuivre'],
  [14, 69, 0.5, 0.88, 'cuivre'], [14.5, 72, 1, 0.92, 'cuivre'], [15.5, 74, 0.5, 0.9, 'cuivre'], [16, 77, 2, [0.95, 0.8], 'cuivre'],
  // Soft close down to the low F.
  [18.5, 72, 1, 0.45, 'open', { tongue: 0.4 }], [19.5, 69, 0.5, 0.42, 'open', { tongue: 0.3 }], [20, 65, 1, 0.42, 'open', { tongue: 0.3 }],
  [21, 60, 1, 0.4, 'open', { tongue: 0.3 }], [22, 53, 3, [0.45, 0.15], 'open', { tongue: 0.3 }],
];
// A second horn holds the low F under the last bars.
const bass = [[18.5, 41, 3.5, 0.4, 'open', { tongue: 0.3 }], [22, 41, 3, [0.4, 0.12], 'open', { tongue: 0.3 }]];

const total = START + 25 * beat + 2.5;
const [dry] = buffer(total);
const t = performance.now();
let count = 0;
const place = (part, gain) => part.forEach(([b, midi, len, velocity, preset, extra = {}], i) => {
  const duration = Math.max(0.1, len * beat - 0.04);
  mixInto(dry, render({ midi, velocity, duration, preset, seed: 11 + i + count, ...extra }), Math.round((START + b * beat) * SR), gain);
  count++;
});
place(line, 1);
place(bass, 0.6);
const [L, R] = room(dry, { wet: 0.32, rt60: 2.2 });
console.log(`rendered ${count} notes in ${((performance.now() - t) / 1000).toFixed(1)} s`);
normalizePeak([L, R], -3);
console.log(stats([L, R]));
writeWav(outPath('french-horn.wav'), [L, R]);
