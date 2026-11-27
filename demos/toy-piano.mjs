import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/toy-piano.mjs';
import { outPath } from './lib/out.mjs';

// A music-box tune in C major at 112 BPM on the wooden upright toy piano, repeated on the small
// grand with its rods out of tune, then on the rattling plastic one, and a last phrase in octaves.
const beat = 60 / 112;
const [L, R] = buffer(37, 2);
let seed = 1;
function note(b, midi, preset, velocity = 0.7, tuning = 'exact') {
  const y = render({ midi, preset, velocity, tuning, seed: seed++ });
  const p = (midi - 78) / 24, th = ((p * 0.7 + 1) * Math.PI) / 4, s = Math.round((0.1 + b * beat) * SR);
  mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
}

const tune = [
  [0, 79], [1, 76], [1.5, 77], [2, 79], [3, 84], [4, 83], [5, 81], [5.5, 79], [6, 77],
  [8, 77], [9, 74], [9.5, 76], [10, 77], [11, 81], [12, 79], [13, 77], [13.5, 76], [14, 72],
];
const bass = [[0, 60], [2, 67], [4, 64], [6, 67], [8, 62], [10, 67], [12, 65], [14, 60]];
function verse(b0, preset, tuning) {
  for (const [b, m] of tune) note(b0 + b, m, preset, 0.75, tuning);
  for (const [b, m] of bass) note(b0 + b, m, preset, 0.5, tuning);
}
verse(0, 'upright', 'exact');
verse(16, 'grand', 'toy');
verse(32, 'plastic', 'exact');
for (const [b, m] of tune.slice(9)) { note(48 + b - 8, m, 'upright', 0.7); note(48 + b - 8, m + 12, 'upright', 0.5); }
for (const m of [60, 64, 67, 72]) note(56, m, 'grand', 0.6);

const ch = normalizePeak([L, R], -3);
writeWav(outPath('toy-piano.wav'), ch);
const st = stats(ch);
console.log(`toy-piano.wav: ${(L.length / SR).toFixed(1)} s, peak ${st.peakDb.toFixed(2)} dBFS, rms ${st.rmsDb.toFixed(1)} dBFS, max jump ${st.maxJump.toFixed(4)}`);
