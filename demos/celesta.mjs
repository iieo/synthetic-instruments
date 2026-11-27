import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/celesta.mjs';
import { outPath } from './lib/out.mjs';

// A slow waltz in E minor at 120 BPM: dry staccato melody over broken chords, then the same tune
// with the pedal down, a run on the hard hammers and a soft final chord that rings out.
const beat = 60 / 120;
const [L, R] = buffer(31, 2);
let seed = 1;
function note(b, midi, len, preset = 'standard', velocity = 0.7) {
  const y = render({ midi, preset, velocity, duration: len * beat, seed: seed++ });
  const p = (midi - 84) / 30, th = ((p + 1) * Math.PI) / 4, s = Math.round((0.1 + b * beat) * SR);
  mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
}

const tune = [
  [0, 83, 0.5], [1, 84, 0.5], [2, 83, 0.5], [3, 79, 1], [5, 76, 0.5],
  [6, 78, 0.5], [7, 79, 0.5], [8, 78, 0.5], [9, 74, 1.5], [11, 71, 0.5],
  [12, 72, 0.5], [13, 76, 0.5], [14, 79, 0.5], [15, 84, 1], [17, 83, 0.5],
  [18, 81, 0.5], [19, 78, 0.5], [20, 75, 0.5], [21, 76, 2.5],
];
const chords = [[64, 67, 71], [62, 66, 69], [60, 64, 67], [59, 63, 66], [64, 67, 71]];
function section(b0, preset, vel) {
  for (const [b, m, d] of tune) note(b0 + b, m, d, preset, vel);
  chords.forEach((c, k) => c.forEach((m, j) => note(b0 + k * 3 + 1 + j * 0.5, m, 0.4, preset, vel * 0.7)));
}
section(0, 'standard', 0.75);
section(24, 'pedal', 0.6);
// Glittering run up two octaves on the hard hammers.
[76, 78, 79, 81, 83, 84, 86, 88, 90, 91, 93, 95, 96, 100].forEach((m, k) => note(48 + k * 0.25, m, 0.3, 'hard', 0.55 + 0.03 * k));
for (const m of [64, 71, 76, 79, 83, 88]) note(52, m, 6, 'soft', 0.6);

const ch = normalizePeak([L, R], -3);
writeWav(outPath('celesta.wav'), ch);
const st = stats(ch);
console.log(`celesta.wav: ${(L.length / SR).toFixed(1)} s, peak ${st.peakDb.toFixed(2)} dBFS, rms ${st.rmsDb.toFixed(1)} dBFS, max jump ${st.maxJump.toFixed(4)}`);
