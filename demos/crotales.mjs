import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/crotales.mjs';
import { fadeOut } from '../instruments/synth/dsp.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const [L, R] = buffer(28, 2);
let seed = 1;
// Low discs left, high discs right, as they lie on the stand.
function play(t, midi, velocity, opts = {}) {
  const y = render({ midi, velocity, seed: seed++, ...opts });
  const pan = (midi - 96) / 16, th = ((pan + 1) * Math.PI) / 4, s = Math.round(t * SR);
  mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
}

// 1. A slow line struck with the mallet, every disc left to ring into the next.
const line = [[0, 84, 0.7], [0.8, 91, 0.6], [1.6, 88, 0.65], [2.4, 96, 0.8], [3.6, 93, 0.55], [4.2, 91, 0.5], [4.8, 86, 0.7]];
for (const [t, m, v] of line) play(0.2 + t, m, v, { duration: 10 });

// 2. Soft and hard on the same disc, damped by hand after a moment.
play(7.4, 96, 0.15, { duration: 1.2 });
play(8.8, 96, 1, { duration: 1.2 });

// 3. A fast figure in the top octave, then a chord.
[100, 103, 108, 103, 100, 96, 100, 103].forEach((m, i) => play(10.4 + i * 0.14, m, 0.5 + 0.05 * (i % 3), { duration: 4 }));
for (const m of [84, 91, 96, 100]) play(11.8, m, 0.8, { duration: 10 });

// 4. Bowed: the bow sets one disc singing at a time, the earlier ones keep ringing.
play(15.2, 84, 0.7, { preset: 'bow', duration: 3 });
play(17.2, 91, 0.6, { preset: 'bow', duration: 3 });
play(19.2, 96, 0.75, { preset: 'bow', duration: 3.5 });
play(21.8, 88, 0.5, { preset: 'bow', duration: 2.5 });

fadeOut([L, R], 2);
const ch = normalizePeak([L, R], -3);
writeWav(outPath('crotales.wav'), ch);
const s = stats(ch);
console.log(`crotales.wav: ${(L.length / SR).toFixed(1)} s, peak ${s.peakDb.toFixed(2)} dBFS, rms ${s.rmsDb.toFixed(1)} dB, max jump ${s.maxJump.toFixed(4)}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
