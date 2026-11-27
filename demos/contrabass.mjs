import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import * as bass from '../instruments/contrabass.mjs';
import { renderScore, noteToMidi } from '../instruments/strings-bowed/score.mjs';
import { outPath } from './lib/out.mjs';

const t = Date.now();
const S = true; // slurred to the previous note (same bow stroke)
const tasto = { renderPhrase: (o) => bass.renderPhrase({ ...o, preset: 'sul-tasto' }) };

// slow cantabile down to the low E, then a phrase in the upper register
const arco = renderScore(bass, [
  { at: 0.2, notes: [
    ['A2', 1.8, 0.35, 0.8], ['E2', 1.2, 0.8, 0.7, S],
    ['F2', 0.8, 0.65], ['D2', 0.8, 0.6, 0.6, S], ['E1', 3.0, 0.6, 0.25],
  ] },
  { at: 17.4, notes: [
    ['D3', 1.4, 0.35, 0.75], ['A3', 1.0, 0.75, 0.7, S], ['G3', 0.6, 0.65],
    ['F3', 0.6, 0.6, 0.55, S], ['E3', 0.6, 0.55, 0.5, S], ['A2', 3.0, 0.55, 0.12],
  ] },
], { seed: 4 }).out;

// sul tasto, quiet and round
const soft = renderScore(tasto, [{ at: 0, notes: [['C2', 2.4, 0.25, 0.55], ['B1', 2.0, 0.55, 0.2, S]] }], { seed: 8 }).out;

const [out] = buffer(26);
mixInto(out, arco, 0);
mixInto(out, soft, Math.round(8.4 * SR), 0.9);
// marcato strokes, a short figure on the beat
const marc = ['E1', 'E1', 'G1', 'A1', 'B1', 'A1', 'G1', 'E1'];
marc.forEach((name, i) => {
  const y = bass.render({ midi: noteToMidi(name), preset: 'marcato', velocity: i % 4 === 0 ? 0.95 : 0.75, duration: 0.3, seed: 30 + i });
  mixInto(out, y, Math.round((13.2 + i * 0.5) * SR), 0.9);
});
normalizePeak([out], -3);
writeWav(outPath('contrabass.wav'), [out]);
console.log(`out/contrabass.wav  ${(out.length / SR).toFixed(1)} s, ${Date.now() - t} ms`, stats([out]));
