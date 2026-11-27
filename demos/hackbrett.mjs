import { SR, buffer, mixInto, normalizePeak, stats, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/hackbrett.mjs';
import { noteToMidi } from '../instruments/strings-bowed/score.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(77);
const [out] = buffer(30);
let seed = 1;

function hit(time, name, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi: noteToMidi(name), seed: seed++, velocity: Math.min(1, velocity * (0.92 + 0.16 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// A slow Ländler in G, 3/4. The melody in thirds with both hammers, bass on beat one with the
// leather side. There are no dampers, so every course rings on under the next ones.
const beat = 0.42;
const bars = [
  // [melody notes as [beat, upper, lower], bass]
  [[[0, 'B4', 'G4'], [1, 'D5', 'B4'], [2, 'B4', 'G4']], 'G2'],
  [[[0, 'A4', 'F#4'], [1, 'C5', 'A4'], [2, 'A4', 'F#4']], 'D3'],
  [[[0, 'B4', 'G4'], [1, 'G5', 'E5'], [2, 'F#5', 'D5']], 'G2'],
  [[[0, 'E5', 'C5'], [1.5, 'D5', 'B4'], [2, 'C5', 'A4']], 'C3'],
  [[[0, 'B4', 'G4'], [1, 'A4', 'F#4'], [2, 'B4', 'G4']], 'G2'],
  [[[0, 'C5', 'A4'], [1, 'E5', 'C5'], [2, 'A4', 'F#4']], 'D3'],
  [[[0, 'G4', 'D4']], 'G2'],
];
let t = 0.2;
for (const [mel, bass] of bars) {
  hit(t, bass, { preset: 'leather', velocity: 0.7, gain: 0.8 });
  for (const b of [1, 2]) hit(t + b * beat, bass === 'G2' ? 'D4' : bass === 'D3' ? 'A3' : 'G3', { preset: 'leather', velocity: 0.45, gain: 0.5 });
  for (const [b, hi, lo] of mel) {
    hit(t + b * beat, hi, { preset: 'wood', velocity: 0.8 });
    hit(t + b * beat + 0.012, lo, { preset: 'wood', velocity: 0.6, gain: 0.8 });
  }
  t += 3 * beat;
}
// the final third as a tremolo roll, then the free ring
hit(t, 'B4', { preset: 'tremolo', duration: 2.4, velocity: 0.6 });
hit(t + 0.03, 'G4', { preset: 'tremolo', duration: 2.4, velocity: 0.5, gain: 0.8 });
hit(t, 'G2', { preset: 'leather', velocity: 0.7, gain: 0.8 });
t += 6;

// a fast arpeggio across the courses, ringing freely
['G3', 'B3', 'D4', 'G4', 'B4', 'D5', 'G5', 'B5', 'D6', 'G6'].forEach((n, i) => hit(t + i * 0.09, n, { preset: 'wood', velocity: 0.55 + 0.03 * i, gain: 0.7 }));
['F#6', 'D6', 'A5', 'F#5', 'D5', 'A4', 'F#4', 'D4'].forEach((n, i) => hit(t + 1.3 + i * 0.09, n, { preset: 'wood', velocity: 0.75 - 0.03 * i, gain: 0.7 }));
hit(t + 2.3, 'G4', { preset: 'leather', velocity: 0.6 });
hit(t + 2.3, 'G2', { preset: 'leather', velocity: 0.7, gain: 0.8 });

normalizePeak([out], -3);
writeWav(outPath('hackbrett.wav'), [out]);
console.log(`out/hackbrett.wav  ${(out.length / SR).toFixed(1)} s, ${(performance.now() - t0).toFixed(0)} ms`, stats([out]));
