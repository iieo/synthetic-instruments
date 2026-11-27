import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/zither.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1838);
let [out] = buffer(36);
let seed = 1;
const human = (sec) => sec + (r() - 0.5) * 0.01;

function play(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.9 + 0.2 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// Part 1: a Ländler in C, 3/4 at 132 bpm. The ring finger takes a bass string on one, index and
// middle finger a chord on the accompaniment strings on two and three; the thumb ring plays the tune.
const q = 60 / 132;
const bars = [
  ['C', [[76, 1], [79, 1], [76, 1]]], ['C', [[84, 2], [79, 1]]], ['G7', [[77, 1], [74, 1], [71, 1]]], ['G7', [[67, 2], [71, 1]]],
  ['G7', [[74, 1], [77, 1], [74, 1]]], ['G7', [[83, 2], [79, 1]]], ['C', [[76, 1], [74, 1], [76, 1]]], ['C', [[72, 3]]],
];
const BASS = { C: [48, 43], G7: [43, 50] };
const CHORD = { C: [60, 'major'], G7: [55, 'seventh'] };
let t = 0.1;
bars.forEach(([name, mel], b) => {
  play(human(t), BASS[name][b % 2], { preset: 'accompaniment', duration: q * 0.95, velocity: 0.72, gain: 0.8 });
  for (const k of [1, 2]) play(human(t + k * q), CHORD[name][0], { preset: 'chord', chord: CHORD[name][1], duration: q * 0.7, velocity: 0.55, gain: 0.6 });
  let u = t;
  for (const [m, len] of mel) {
    play(human(u), m, { duration: len * q * 0.95, velocity: 0.8 });
    u += len * q;
  }
  t += 3 * q;
});
t += 0.4;

// Part 2: a slow tune, 63 bpm, with the free strings left ringing; the open strings that are not
// played sound along through the bridge.
const s = 60 / 63;
const slow = [['C', [[79, 2], [77, 1]]], ['C', [[76, 3]]], ['F', [[77, 1], [81, 1], [79, 1]]], ['G7', [[74, 3]]], ['C', [[72, 3]]]];
const ROOT = { C: [48, 60, 'major'], F: [41, 65, 'major'], G7: [43, 55, 'seventh'] };
for (const [name, mel] of slow) {
  const [bass, root, chord] = ROOT[name];
  play(t - 0.02, bass, { preset: 'accompaniment', duration: 3 * s, velocity: 0.6, gain: 0.75, resonance: 0.9 });
  play(t + s, root, { preset: 'chord', chord, duration: 2 * s, velocity: 0.45, gain: 0.5, resonance: 0.9 });
  let u = t;
  for (const [m, len] of mel) {
    play(human(u), m, { duration: len * s * 0.98, velocity: 0.72, resonance: 0.9 });
    u += len * s;
  }
  t += 3 * s;
}
t += 1.2;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.3 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('zither.wav'), [out]);
console.log('zither.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
