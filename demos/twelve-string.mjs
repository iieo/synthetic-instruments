import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/twelve-string.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1964);
let [out] = buffer(36);
let seed = 1;
const human = (sec) => sec + (r() - 0.5) * 0.01;

function play(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.9 + 0.2 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// Part 1: strummed with a flat pick, 96 bpm. `midi` is the root; the barre shape follows from it.
const beat = 60 / 96;
const pattern = [[0, 'down', 0.85], [1, 'down', 0.7], [1.5, 'up', 0.5], [2.5, 'up', 0.55], [3, 'down', 0.75], [3.5, 'up', 0.5]];
let t = 0.1;
for (const [root, chord] of [[43, 'major'], [48, 'major'], [50, 'major'], [40, 'minor']]) {
  pattern.forEach(([pos, direction, velocity], p) => {
    const next = p + 1 < pattern.length ? pattern[p + 1][0] : 4;
    play(human(t + pos * beat), root, { preset: 'strum', chord, direction, velocity, duration: (next - pos) * beat });
  });
  t += 4 * beat;
}
play(t, 43, { preset: 'strum', velocity: 0.8, duration: 1.8 });
t += 2.2;

// Part 2: finger-picked arpeggios; on the low courses the octave strings answer every bass note.
const e8 = 60 / 84 / 2;
const CH = {
  Am: [null, 45, 52, 57, 60, 64],
  Fmaj7: [null, null, 53, 57, 60, 64],
  C: [null, 48, 52, 55, 60, 64],
  E: [40, 47, 52, 56, 59, 64],
};
for (const name of ['Am', 'Fmaj7', 'C', 'E']) {
  const v = CH[name];
  const bass = v.findIndex((m) => m !== null);
  [bass, 3, 4, 5, 4, 3, 2, 3].forEach((s, k) => {
    play(human(t + k * e8), v[s], { preset: 'finger', string: s, duration: 3 * e8, velocity: k === 0 ? 0.85 : 0.6, gain: k === 0 ? 1 : 0.85 });
  });
  t += 8 * e8;
}

// Part 3: a picked riff on the low courses, then the last chord.
const riff = [[40, 1], [43, 1], [45, 1], [47, 1], [50, 2], [47, 1], [45, 1], [43, 1], [45, 1], [40, 2], [43, 2], [45, 4]];
const s16 = 60 / 104 / 2;
for (const [m, len] of riff) {
  play(human(t), m, { preset: 'pick', duration: len * s16 * 0.95, velocity: 0.8 });
  t += len * s16;
}
play(t, 40, { preset: 'strum', chord: 'minor', velocity: 0.75, duration: 3 });
t += 3.6;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.05 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('twelve-string.wav'), [out]);
console.log('twelve-string.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
