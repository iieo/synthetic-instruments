import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/clavinet.mjs';
import { outPath } from './lib/out.mjs';

// A funk vamp in E minor at 98 BPM: the same sixteenth riff on all five pickup settings, the left
// hand doubling the root an octave down, short stabs on the off-beats.
const BPM = 98, s16 = 60 / BPM / 4;
const [L, R] = buffer(27, 2);
let seed = 1;
function note(step, midi, len, preset, velocity, pan = 0) {
  const y = render({ midi, preset, velocity, duration: len * s16, seed: seed++ });
  const th = ((pan + 1) * Math.PI) / 4, s = Math.round((0.1 + step * s16) * SR);
  mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
}

// [sixteenth, midi, length in sixteenths, velocity]: ghost notes soft, accents hard.
const riff = [
  [0, 52, 0.6, 1], [2, 52, 0.4, 0.45], [3, 55, 0.6, 0.85], [4, 57, 0.4, 0.5], [6, 59, 0.6, 0.95],
  [7, 52, 0.4, 0.4], [8, 62, 0.8, 1], [10, 59, 0.4, 0.5], [11, 57, 0.6, 0.8], [12, 55, 0.4, 0.45],
  [13, 52, 0.6, 0.9], [14, 50, 0.4, 0.5], [15, 52, 0.4, 0.7],
];
const presets = ['full', 'bright', 'phase', 'mellow', 'muted'];
presets.forEach((preset, k) => {
  for (let rep = 0; rep < 2; rep++) {
    const b0 = (k * 2 + rep) * 16;
    for (const [s, m, d, v] of riff) note(b0 + s, m, d, preset, v, -0.25);
    note(b0, 40, 1.5, preset, 0.9, 0.2);
    note(b0 + 8, 40, 1, preset, 0.8, 0.2);
    // Off-beat stabs: E minor 7 voicing.
    if (preset !== 'muted') for (const m of [64, 67, 71, 74]) { note(b0 + 6, m, 0.5, preset, 0.7, 0.35); note(b0 + 14, m, 0.5, preset, 0.65, 0.35); }
  }
});
// Final chord on the full setting, held.
for (const m of [40, 52, 59, 62, 67, 71]) note(160, m, 10, 'full', 0.85, 0);

const ch = normalizePeak([L, R], -3);
writeWav(outPath('clavinet.wav'), ch);
const st = stats(ch);
console.log(`clavinet.wav: ${(L.length / SR).toFixed(1)} s, peak ${st.peakDb.toFixed(2)} dBFS, rms ${st.rmsDb.toFixed(1)} dBFS, max jump ${st.maxJump.toFixed(4)}`);
