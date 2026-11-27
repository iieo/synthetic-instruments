import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/balalaika.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1880);
let [out] = buffer(36);
let seed = 1;

function note(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.92 + 0.16 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// A minor, a slow song melody in tremolo, 72 bpm. Every long note is held with the finger flicking
// down and up across the string.
const q = 60 / 72;
let t = 0.1;
const song = [
  [69, 1], [72, 1], [71, 0.5], [69, 0.5], [76, 2],
  [74, 1], [72, 0.5], [71, 0.5], [69, 1], [71, 1], [72, 3],
  [76, 1], [77, 0.5], [76, 0.5], [74, 1], [72, 1], [71, 1.5], [68, 0.5], [69, 2.5],
];
for (const [m, len] of song) {
  note(t, m, { preset: len >= 1 ? 'tremolo' : 'strike', duration: len * q * 0.98, velocity: 0.7 });
  t += len * q;
}
t += 0.3;

// Then quick and dancing in A major, 132 bpm: struck notes with an accent on the beat and a
// pizzicato bass on the E strings.
const e8 = 60 / 132 / 2;
const dance = [
  73, 76, 73, 69, 73, 76, 81, 76, 74, 78, 74, 71, 74, 78, 83, 78,
  76, 80, 76, 73, 76, 80, 81, 80, 78, 76, 74, 73, 71, 69, 68, 69,
];
dance.forEach((m, i) => note(t + i * e8, m, { preset: 'strike', duration: e8 * 1.2, velocity: i % 4 === 0 ? 0.9 : 0.65 }));
const bass = [64, 64, 66, 66, 64, 64, 66, 64];
bass.forEach((m, i) => note(t + i * 4 * e8, m, { preset: 'pizzicato', duration: e8 * 2.5, velocity: 0.75, gain: 0.8 }));
t += dance.length * e8;

// Last chord-like ending: a long tremolo on high A over the open E strings.
note(t, 81, { preset: 'tremolo', duration: 2.6, velocity: 0.75, rate: 12 });
note(t, 64, { preset: 'tremolo', duration: 2.6, velocity: 0.55, gain: 0.7, rate: 12 });
t += 3.1;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.08 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('balalaika.wav'), [out]);
console.log('balalaika.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
