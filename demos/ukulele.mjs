import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/ukulele.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1879);
let [out] = buffer(34);
let seed = 1;
const human = (sec) => sec + (r() - 0.5) * 0.01;

function play(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.9 + 0.2 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// Part 1: island strum, down, down-up, up-down-up, with a muted chop on the backbeat. 104 bpm, the
// progression C G Am F twice. `midi` is the chord root, the shape comes from first position.
const beat = 60 / 104;
const ROOT = { C: 60, G: 67, Am: 69, F: 65, Dm: 62, G7: 67 };
const QUAL = { Am: 'minor', Dm: 'minor', G7: 'seventh' };
const pattern = [[0, 'down', 0.85], [1, 'chunk', 0.8], [1.5, 'up', 0.55], [2.5, 'up', 0.55], [3, 'chunk', 0.8], [3.5, 'up', 0.6]];
let t = 0.1;
for (const name of ['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F']) {
  pattern.forEach(([pos, kind, vel], p) => {
    const next = p + 1 < pattern.length ? pattern[p + 1][0] : 4;
    const opts = { chord: QUAL[name] || 'major', velocity: vel, duration: (next - pos) * beat };
    if (kind === 'chunk') play(human(t + pos * beat), ROOT[name], { ...opts, preset: 'chunk' });
    else play(human(t + pos * beat), ROOT[name], { ...opts, preset: 'strum', direction: kind });
  });
  t += 4 * beat;
}

// Part 2: finger-picked, the re-entrant g string giving the high drone in the pattern. 88 bpm.
const e8 = 60 / 88 / 2;
const ARP = {
  C: [[1, 60], [0, 67], [2, 64], [3, 72], [2, 64], [0, 67], [3, 76], [0, 67]],
  Am: [[1, 60], [0, 69], [2, 64], [3, 72], [2, 64], [0, 69], [3, 76], [0, 69]],
  F: [[1, 60], [0, 69], [2, 65], [3, 72], [2, 65], [0, 69], [3, 77], [0, 69]],
  G7: [[1, 62], [0, 67], [2, 65], [3, 71], [2, 65], [0, 67], [3, 74], [0, 67]],
};
for (const name of ['C', 'Am', 'F', 'G7']) {
  ARP[name].forEach(([s, m], k) => {
    play(human(t + k * e8), m, { preset: 'finger', string: s, duration: 2.5 * e8, velocity: k === 0 ? 0.85 : k === 6 ? 0.8 : 0.62 });
  });
  t += 8 * e8;
}

// Ending: a slow strum on C, rolled down.
play(t, 60, { preset: 'strum', velocity: 0.55, duration: 2.2 });
t += 2.6;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.05 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('ukulele.wav'), [out]);
console.log('ukulele.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
