import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render, meta } from '../instruments/castanets.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const [L, R] = buffer(21.6, 2);
const r = rng(7);
let seed = 1;
// Right hand (hembra) slightly right, left hand (macho) slightly left.
const PAN = { hembra: 0.3, macho: -0.3, golpe: 0, carretilla: 0.1, stick: 0, 'stick-roll': 0 };
function hit(t, voice, velocity, material = 'granadilla') {
  const y = render({ voice, velocity, seed: seed++, material });
  const th = ((PAN[voice] + 1) * Math.PI) / 4, s = Math.round(t * SR);
  mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
}

// 1. Every stroke alone, then the fibre castanets for comparison.
let t = 0.2;
for (const v of meta.voices) { hit(t, v, 0.85); t += v === 'stick-roll' ? 1.3 : 0.7; }
hit(t, 'hembra', 0.85, 'fiber'); t += 0.5;
hit(t, 'carretilla', 0.85, 'fiber'); t += 1.0;

// 2. A sevillana-like pattern in 3/4 at 150 BPM: rolls landing on the beat, single strokes and
// golpes, with dynamics.
const beat = 60 / 150, start = t + 0.3;
const bars = [
  [['carretilla', 0.75, 0], ['macho', 0.7, 1], ['hembra', 0.65, 1.5], ['golpe', 0.9, 2]],
  [['carretilla', 0.8, 0], ['macho', 0.7, 1], ['hembra', 0.65, 1.5], ['golpe', 0.95, 2]],
  [['hembra', 0.6, 0], ['hembra', 0.55, 0.5], ['macho', 0.7, 1], ['carretilla', 0.85, 1.5]],
  [['golpe', 1, 0], ['macho', 0.6, 1], ['golpe', 1, 2]],
];
for (let rep = 0; rep < 2; rep++) {
  bars.forEach((bar, b) => {
    for (const [v, vel, at] of bar) {
      // A roll ends on its beat, so it starts about 0.12 s early.
      const off = v === 'carretilla' ? -0.12 : 0;
      hit(start + ((rep * 4 + b) * 3 + at) * beat + off + 0.004 * (r() - 0.5), v, vel * (rep ? 1 : 0.85));
    }
  });
}
t = start + 8 * 3 * beat + 0.5;

// 3. Orchestral stick castanets: single shakes and a crescendo roll.
for (let i = 0; i < 4; i++) hit(t + i * beat, 'stick', 0.55 + 0.1 * i);
t += 4 * beat + 0.2;
hit(t, 'stick-roll', 0.5); hit(t + 1.0, 'stick-roll', 0.9); hit(t + 2.1, 'stick', 1);

const ch = normalizePeak([L, R], -3);
writeWav(outPath('castanets.wav'), ch);
console.log({ seconds: +(L.length / SR).toFixed(2), renderMs: Date.now() - t0, ...stats(ch) });
