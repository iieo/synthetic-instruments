import { SR, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/xylophone.mjs';
import { outPath } from './lib/out.mjs';

const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const m = (name) => {
  const [, l, acc, oct] = name.match(/^([A-G])(#|b)?(\d)$/);
  return 12 * (+oct + 1) + N[l] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
};

const t0 = performance.now();
const ev = [];
let seed = 1;
const hit = (t, note, velocity, opts = {}) => ev.push({ t, midi: m(note), velocity, ...opts });

// 1. A quick figure in the middle register with hard mallets, sixteenths at 132 BPM.
const s = 60 / 132 / 4;
const run = ['C5', 'E5', 'G5', 'C6', 'B5', 'G5', 'E5', 'G5', 'A5', 'F5', 'D5', 'F5', 'A5', 'C6', 'B5', 'A5',
  'G5', 'E5', 'C5', 'E5', 'G5', 'B5', 'D6', 'G6', 'F6', 'D6', 'B5', 'G5', 'C6', 'G5', 'E5', 'C5'];
run.forEach((n, i) => hit(i * s, n, i % 4 === 0 ? 0.9 : 0.62 + 0.1 * ((i * 7) % 3) / 2));
let t = run.length * s;
hit(t, 'C6', 1); hit(t, 'C5', 0.8);

// 2. The same bars with rubber, then yarn mallets: the attack gets rounder, the twelfth fades.
t += 0.9;
for (const [preset, v] of [['rubber', 0.8], ['yarn', 0.85]]) {
  ['E5', 'G5', 'C6', 'G5', 'E6'].forEach((n, i) => hit(t + i * 0.26, n, v, { preset }));
  t += 1.75;
}

// 3. A roll on one bar, two mallets about 18 strokes per second, swelling and dying away.
for (let k = 0; k < 36; k++) {
  const u = k / 35;
  hit(t + k / 18, k % 2 ? 'A5' : 'E5', 0.3 + 0.6 * Math.sin(Math.PI * u), { position: 0.36 + (k % 2) * 0.05 });
}
t += 36 / 18 + 0.3;

// 4. A slow tune in the low register with hard mallets: the short bars ring only briefly, so the
// melody is struck again and again (tremolo on the long notes).
const tune = [['E4', 1], ['G4', 1], ['C5', 2], ['B4', 1], ['A4', 1], ['G4', 2], ['F4', 1], ['A4', 1], ['D5', 2], ['C5', 3]];
for (const [n, beats] of tune) {
  const dur = beats * 0.42, k = beats > 1 ? Math.round(dur * 12) : 1;
  for (let j = 0; j < k; j++) hit(t + j / 12, n, j ? 0.45 : 0.75, { position: 0.4 + (j % 2) * 0.04 });
  if (beats > 1) hit(t, n === 'G4' ? 'G4' : 'C4', 0.4, { preset: 'rubber' });
  t += dur;
}
t += 0.4;

// 5. Glissando over the top octave and a closing chord struck near the end of the bars.
['C6', 'D6', 'E6', 'F6', 'G6', 'A6', 'B6', 'C7', 'D7', 'E7', 'F7', 'G7', 'A7', 'B7', 'C8'].forEach((n, i) => hit(t + i * 0.035, n, 0.55 + i * 0.02));
t += 0.9;
for (const n of ['C5', 'G5', 'E6', 'C7']) hit(t, n, 0.95, { position: 0.25 });

const out = new Float64Array(Math.round((t + 2) * SR));
for (const e of ev) mixInto(out, render({ ...e, seed: seed++ }), Math.round(e.t * SR));
normalizePeak([out], -3);
writeWav(outPath('xylophone.wav'), [out]);
const st = stats([out]);
console.log(`xylophone.wav: ${(out.length / SR).toFixed(1)} s, peak ${st.peakDb.toFixed(2)} dBFS, rms ${st.rmsDb.toFixed(1)} dB, max jump ${st.maxJump.toFixed(4)}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
