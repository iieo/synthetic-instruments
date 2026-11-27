import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/kora.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1957);
let [out] = buffer(36);
let seed = 1;

function note(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.9 + 0.2 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR + (r() - 0.5) * 0.006 * SR), gain);
}

// Sauta-like tuning on F: diatonic with a raised fourth.
const S = [41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76];
const at = (i) => S[i];

// Kumbengo: a repeating twelve-pulse ostinato, 6/8 at 112 bpm per dotted quarter. Thumbs play the
// bass and middle strings, the index fingers the treble answer.
const p = 60 / 112 / 3;
const cycle = [
  [0, 0, 'thumb'], [1, 11, 'index'], [2, 7, 'thumb'], [3, 13, 'index'], [4, 4, 'thumb'], [5, 11, 'index'],
  [6, 2, 'thumb'], [7, 12, 'index'], [8, 7, 'thumb'], [9, 14, 'index'], [10, 4, 'thumb'], [11, 12, 'index'],
];
const chords = [0, 0, 3, 4];
let t = 0.1;
for (let c = 0; c < 8; c++) {
  const shift = chords[c % 4];
  for (const [k, i, pr] of cycle) {
    const idx = Math.min(S.length - 1, i + (pr === 'thumb' ? shift : 0));
    note(t + k * p, at(idx), { preset: c >= 4 && pr === 'index' ? 'nyenyemo' : pr, duration: p * 3, velocity: pr === 'thumb' ? 0.75 : 0.65, gain: pr === 'thumb' ? 0.9 : 0.8 });
  }
  // Birimintingo: in the second half a quick descending run fills the end of every other cycle.
  if (c >= 4 && c % 2 === 1) {
    for (let j = 0; j < 6; j++) note(t + (6 + j) * p, at(20 - j), { preset: 'index', duration: p * 2, velocity: 0.7, gain: 0.75 });
  }
  t += 12 * p;
}

// Ending: a slow arpeggio down the strings and the low F.
for (let j = 0; j < 8; j++) note(t + j * 0.16, at(18 - 2 * j), { preset: j < 4 ? 'index' : 'thumb', duration: 2.5, velocity: 0.7 });
note(t + 1.4, at(0), { preset: 'thumb', duration: 3, velocity: 0.85 });
t += 4.6;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.08 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('kora.wav'), [out]);
console.log('kora.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
