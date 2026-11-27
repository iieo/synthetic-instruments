import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import * as viola from '../instruments/viola.mjs';
import { renderScore, noteToMidi } from '../instruments/strings-bowed/score.mjs';
import { outPath } from './lib/out.mjs';

const t = Date.now();
const S = true; // slurred to the previous note (same bow stroke)
const ponticello = { renderPhrase: (o) => viola.renderPhrase({ ...o, preset: 'sul-ponticello' }) };

// cantabile on the C and G strings, then a détaché line in the middle register
const arco = renderScore(viola, [
  { at: 0.2, notes: [
    ['C3', 1.8, 0.35, 0.8], ['G3', 1.2, 0.8, 0.7, S],
    ['F3', 0.6, 0.65], ['Eb3', 0.6, 0.6, 0.6, S], ['D3', 0.6, 0.6, 0.55, S], ['C3', 2.4, 0.55, 0.2],
  ] },
  { at: 7.8, notes: [
    ['G3', 0.25, 0.6], ['A3', 0.25, 0.6], ['Bb3', 0.25, 0.65], ['C4', 0.25, 0.7],
    ['D4', 0.25, 0.7], ['C4', 0.25, 0.65], ['Bb3', 0.25, 0.6], ['A3', 0.25, 0.55],
    ['G3', 1.6, 0.55, 0.3],
  ] },
  { at: 18.2, notes: [
    ['D4', 1.4, 0.3, 0.75], ['G4', 1.0, 0.75, 0.7, S], ['F4', 0.6, 0.65],
    ['Eb4', 0.6, 0.6, 0.55, S], ['D4', 2.8, 0.55, 0.12],
  ] },
], { seed: 5 }).out;

// the same motif close to the bridge: glassy and thin
const pont = renderScore(ponticello, [
  { at: 0, notes: [['G4', 1.2, 0.4, 0.6], ['A4', 0.8, 0.6, 0.6, S], ['Bb4', 2.2, 0.6, 0.2, S]] },
], { seed: 9 }).out;

const [out] = buffer(26);
mixInto(out, arco, 0);
mixInto(out, pont, Math.round(12.2 * SR), 0.7);
// pizzicato bass line under the ponticello phrase and the last phrase
const pizz = [['C3', 0], ['D3', 0.75], ['G3', 1.5], ['D3', 2.25], ['C3', 6], ['G3', 6.75], ['Bb3', 7.5], ['G3', 8.25]];
pizz.forEach(([name, at], i) => {
  const y = viola.render({ midi: noteToMidi(name), preset: 'pizzicato', velocity: 0.7, duration: 0.7, seed: 20 + i });
  mixInto(out, y, Math.round((12.2 + at) * SR), 0.8);
});
normalizePeak([out], -3);
writeWav(outPath('viola.wav'), [out]);
console.log(`out/viola.wav  ${(out.length / SR).toFixed(1)} s, ${Date.now() - t} ms`, stats([out]));
