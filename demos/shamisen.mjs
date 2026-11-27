import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/shamisen.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const r = rng(1868);
let [out] = buffer(34);
let seed = 1;

// Honchoshi on D: open strings D3, G3, D4. The melody uses the miyako-bushi scale D Eb G A Bb.

function note(time, midi, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi, seed: seed++, velocity: Math.min(1, velocity * (0.92 + 0.16 * r())), ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// Part 1: slow and spacious, nagauta style. Some notes slide up into place (suri), the left hand
// adds plucked grace notes (hajiki), the open first string rings on the sawari in between.
let t = 0.1;
const slow = [
  [50, 2.0, {}], [62, 1.0, {}], [63, 0.6, { suri: -1, suriTime: 0.1 }], [62, 0.4, { preset: 'hajiki', velocity: 0.6 }],
  [57, 1.2, {}], [58, 0.6, {}], [57, 0.5, { preset: 'hajiki', velocity: 0.6 }], [55, 1.6, { suri: -2, suriTime: 0.18 }],
  [50, 2.2, { velocity: 0.85 }],
];
for (const [m, len, o] of slow) {
  note(t, m, { preset: 'nagauta', duration: len, ...o });
  t += len;
}
t += 0.2;

// Part 2: tsugaru, 152 bpm. The bachi hits the skin on every stroke; the open first string is struck
// as a drone between the melody notes, upstrokes (sukui) fill the off beats.
const e8 = 60 / 152 / 2;
const bars = [
  [50, 62, 50, 63, 50, 62, 57, 58],
  [50, 62, 50, 63, 67, 63, 62, 57],
  [50, 69, 50, 70, 69, 67, 63, 62],
  [50, 57, 58, 57, 55, 51, 50, 50],
];
let k = 0;
for (let rep = 0; rep < 2; rep++) {
  for (const bar of bars) {
    bar.forEach((m, i) => {
      const off = i % 2 === 1;
      const drone = m === 50;
      note(t + k * e8 + (r() - 0.5) * 0.008, m + (rep && !drone && i === 7 ? 12 : 0), {
        preset: off && !drone ? 'sukui' : 'tsugaru', duration: e8 * (drone ? 1.6 : 1.1),
        velocity: drone ? 0.85 : off ? 0.65 : 0.8, gain: drone ? 0.8 : 1,
      });
      k++;
    });
  }
}
t += k * e8;

// Part 3: a high phrase that slides down, and a last hard strike on the open string.
note(t, 74, { preset: 'tsugaru', duration: 0.8, velocity: 0.9 });
note(t + 0.8, 70, { preset: 'tsugaru', duration: 0.5, suri: 2, suriTime: 0.15 });
note(t + 1.3, 69, { preset: 'tsugaru', duration: 0.5 });
note(t + 1.8, 63, { preset: 'tsugaru', duration: 0.5 });
note(t + 2.3, 62, { preset: 'tsugaru', duration: 0.9, velocity: 0.85 });
note(t + 3.3, 50, { preset: 'tsugaru', duration: 3.2, velocity: 1, sawari: 0.8 });
t += 6.8;

const end = Math.min(out.length, Math.round(t * SR));
out = out.subarray(0, end);
for (let i = 0, nf = Math.round(0.08 * SR); i < nf; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / nf);
normalizePeak([out], -3);
writeWav(outPath('shamisen.wav'), [out]);
console.log('shamisen.wav', (out.length / SR).toFixed(1), 's', stats([out]), `${((performance.now() - t0) / 1000).toFixed(1)} s render`);
