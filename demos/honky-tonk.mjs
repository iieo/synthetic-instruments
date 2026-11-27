import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/honky-tonk.mjs';
import { outPath } from './lib/out.mjs';

// A twelve-bar boogie in C at 116 BPM with shuffled eighths: walking left hand, right-hand chords
// and a tremolo lick. First chorus on the saloon piano, second on the barrelhouse wreck, then a
// tag on the tack piano and the straight upright for comparison.
const BPM = 116, beat = 60 / BPM;
const [L, R] = buffer(38, 2);
let seed = 1;
const swing = (e) => Math.floor(e / 2) + (e % 2 ? 2 / 3 : 0);
function note(b, midi, len, preset, velocity) {
  const y = render({ midi, preset, velocity, duration: len * beat, seed: seed++ });
  const p = (midi - 60) / 40, th = ((-p * 0.6 + 1) * Math.PI) / 4, s = Math.round((0.1 + b * beat) * SR);
  mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
}

const bars = [36, 36, 36, 36, 41, 41, 36, 36, 43, 41, 36, 43];
const walk = [0, 4, 7, 9, 10, 9, 7, 4];
function chorus(b0, preset, nBars = 12) {
  for (let k = 0; k < nBars; k++) {
    const r = bars[k], bb = b0 + k * 4;
    walk.forEach((iv, e) => note(bb + swing(e), r + iv, 0.55, preset, e % 2 ? 0.55 : 0.75));
    const top = r + 24;
    for (const e of [1, 3, 5]) for (const m of [top + 4, top + 7, top + 10]) note(bb + swing(e), m, 0.3, preset, 0.6);
    if (k % 4 === 3) for (let e = 0; e < 8; e++) note(bb + swing(e), e % 2 ? top + 19 : top + 12, 0.3, preset, 0.55);
  }
}
chorus(0, 'saloon', 6);
chorus(24, 'barrelhouse', 6);
chorus(48, 'tack', 4);
for (const m of [36, 48, 64, 70, 76, 79]) note(64, m, 4, 'upright', 0.8);
for (const m of [36, 48, 64, 70, 76, 79]) note(66, m, 5, 'saloon', 0.85);

const ch = normalizePeak([L, R], -3);
writeWav(outPath('honky-tonk.wav'), ch);
const st = stats(ch);
console.log(`honky-tonk.wav: ${(L.length / SR).toFixed(1)} s, peak ${st.peakDb.toFixed(2)} dBFS, rms ${st.rmsDb.toFixed(1)} dBFS, max jump ${st.maxJump.toFixed(4)}`);
