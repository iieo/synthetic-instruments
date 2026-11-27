import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { renderPhrase } from '../instruments/erhu.mjs';
import { noteToMidi } from '../instruments/strings-bowed/score.mjs';
import { outPath } from './lib/out.mjs';

const t = Date.now();
const V = { cents: 26, rate: 6, delay: 0.22 };   // normal vibrato
const D = { cents: 48, rate: 6.5, delay: 0.1 };  // deep pressing vibrato
const N = { cents: 0, rate: 6, delay: 0 };       // plain

// [note, dur, vel, velEnd, { slur, slide, from, vib }]
const phrases = [
  // slow opening in D pentatonic, slides into the long notes
  { at: 0.2, notes: [
    ['A4', 1.3, 0.35, 0.7, { from: 2, slide: 0.2, vib: V }], ['B4', 0.6, 0.7, 0.65, { slur: true, vib: N }],
    ['A4', 0.6, 0.6, 0.6, { vib: N }], ['F#4', 1.1, 0.6, 0.55, { slur: true, slide: 0.16, vib: V }],
    ['E4', 0.5, 0.55, 0.55, { vib: N }], ['D4', 2.0, 0.55, 0.2, { slur: true, slide: 0.12, vib: D }],
  ] },
  // higher answer, sliding up a fourth
  { at: 6.8, notes: [
    ['A4', 0.5, 0.5, 0.6, { vib: N }], ['D5', 1.2, 0.6, 0.8, { slur: true, slide: 0.24, vib: V }],
    ['E5', 0.5, 0.75, 0.7, { vib: N }], ['F#5', 1.4, 0.7, 0.6, { slur: true, slide: 0.08, vib: D }],
    ['E5', 0.5, 0.6, 0.6, { vib: N }], ['D5', 0.5, 0.6, 0.55, { slur: true, vib: N }],
    ['B4', 0.8, 0.55, 0.55, { slide: 0.18, vib: V }], ['A4', 2.2, 0.55, 0.15, { slur: true, slide: 0.1, vib: D }],
  ] },
  // quick détaché run
  { at: 14.8, notes: [
    ...['A4', 'B4', 'D5', 'E5', 'D5', 'B4', 'A4', 'F#4'].map((n, i) => [n, 0.2, 0.62 + 0.03 * (i % 2), 0.62, { vib: N }]),
    ['E4', 1.6, 0.6, 0.2, { slide: 0.14, vib: V }],
  ] },
  // high line on the A string with a long fall at the end
  { at: 18.8, notes: [
    ['F#5', 0.6, 0.35, 0.6, { vib: N }], ['A5', 1.8, 0.6, 0.85, { slur: true, slide: 0.3, vib: D }],
    ['B5', 0.6, 0.8, 0.7, { vib: N }], ['A5', 0.6, 0.7, 0.65, { slur: true, vib: N }],
    ['D5', 2.6, 0.65, 0.1, { slur: true, slide: 0.45, vib: D }],
  ] },
];

const [out] = buffer(26);
phrases.forEach((ph, i) => {
  const y = renderPhrase({
    seed: 3 + i,
    notes: ph.notes.map(([name, dur, vel, velEnd, o]) => ({ midi: noteToMidi(name), dur, vel, velEnd, ...o })),
  });
  mixInto(out, y, Math.round(ph.at * SR));
});
normalizePeak([out], -3);
writeWav(outPath('erhu.wav'), [out]);
console.log(`out/erhu.wav  ${(out.length / SR).toFixed(1)} s, ${Date.now() - t} ms`, stats([out]));
