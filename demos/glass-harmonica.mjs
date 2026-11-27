import { SR, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/glass-harmonica.mjs';
import { fadeOut } from '../instruments/synth/dsp.mjs';
import { outPath } from './lib/out.mjs';

const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const m = (name) => {
  const [, l, acc, oct] = name.match(/^([A-G])(#|b)?(\d)$/);
  return 12 * (+oct + 1) + N[l] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
};

const t0 = performance.now();
const out = new Float64Array(Math.round(34 * SR));
let seed = 1;
const rub = (t, note, duration, velocity = 0.6) =>
  mixInto(out, render({ midi: m(note), duration, velocity, seed: seed++ }), Math.round(t * SR));

// 1. A slow chorale in C minor: each chord is three bowls rubbed at once, the next chord starts
// while the last one still rings.
const chords = [
  [['C4', 'Eb4', 'G4'], 2.6], [['Ab3', 'C4', 'F4'], 2.6], [['G3', 'D4', 'F4'], 2.6], [['G3', 'C4', 'Eb4'], 3.2],
];
let t = 0.2;
for (const [notes, d] of chords) {
  notes.forEach((n, i) => rub(t + i * 0.08, n, d - 0.2, 0.45 + 0.1 * i));
  t += d;
}

// 2. A melody on top, with the fingers sliding from bowl to bowl.
const melody = [['G5', 1.2], ['Ab5', 0.6], ['G5', 0.6], ['F5', 1.2], ['Eb5', 1.2], ['D5', 0.9], ['Eb5', 0.6], ['C5', 2.4]];
const bass = [['C4', 2.4], ['F4', 2.4], ['G4', 1.5], ['C4', 2.4]];
let tb = t;
for (const [n, d] of bass) { rub(tb, n, d - 0.15, 0.4); tb += d; }
for (const [n, d] of melody) { rub(t, n, d + 0.1, 0.75); t += d; }

// 3. Soft and firm on the same bowl: the firm finger speaks faster and louder.
t += 1.2;
rub(t, 'E5', 2, 0.15);
rub(t + 2.6, 'E5', 2, 1);
t += 5.2;
for (const n of ['C4', 'G4', 'C5', 'E5', 'G5', 'C6']) rub(t, n, 3.5, 0.55);

fadeOut([out], 2);
normalizePeak([out], -3);
writeWav(outPath('glass-harmonica.wav'), [out]);
const s = stats([out]);
console.log(`glass-harmonica.wav: ${(out.length / SR).toFixed(1)} s, peak ${s.peakDb.toFixed(2)} dBFS, rms ${s.rmsDb.toFixed(1)} dB, max jump ${s.maxJump.toFixed(4)}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
