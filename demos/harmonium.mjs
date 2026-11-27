import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/harmonium.mjs';
import { outPath } from './lib/out.mjs';

// A four-part chorale in F major, mostly two beats per chord at 80 BPM: once on the diapason, once on the
// beating celeste with the tremulant, and the last line on the full organ with the 16-foot bass.
const beat = 60 / 80;
const [L, R] = buffer(38, 2);
let seed = 1;
function chord(b, notes, beats, preset, velocity, tremolo = 'off') {
  notes.forEach((midi, k) => {
    const y = render({ midi, preset, velocity, tremolo, duration: beats * beat - 0.06, seed: seed++ });
    const p = (k - 1.5) / 3, th = ((p * 0.5 + 1) * Math.PI) / 4, s = Math.round((0.1 + b * beat) * SR);
    mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
  });
}

const line = [
  [[53, 60, 65, 69], 2], [[50, 62, 65, 70], 2], [[48, 60, 64, 72], 2], [[53, 60, 65, 69], 2],
  [[46, 62, 65, 70], 2], [[48, 60, 67, 72], 1], [[48, 58, 64, 70], 1], [[41, 57, 65, 69], 4],
];
let b = 0;
for (const [c, d] of line) { chord(b, c, d, 'diapason', 0.55); b += d; }
b += 0.5;
for (const [c, d] of line) { chord(b, c, d, 'celeste', 0.5, 'on'); b += d; }
b += 0.5;
// Last line: swelling pressure on the treadles towards the final chord.
line.forEach(([c, d], k) => { chord(b, c, d, 'full', 0.55 + 0.05 * k); b += d; });

const ch = normalizePeak([L, R], -3);
writeWav(outPath('harmonium.wav'), ch);
const st = stats(ch);
console.log(`harmonium.wav: ${(L.length / SR).toFixed(1)} s (${(b * beat).toFixed(1)} s music), peak ${st.peakDb.toFixed(2)} dBFS, rms ${st.rmsDb.toFixed(1)} dBFS, max jump ${st.maxJump.toFixed(4)}`);
