import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/gamelan.mjs';
import { render as gong } from '../instruments/gong.mjs';
import { fadeOut } from '../instruments/synth/dsp.mjs';
import { outPath } from './lib/out.mjs';

// Scale degree (Javanese number) and octave to the key that plays it: pelog on the white keys,
// slendro on C D E G A. Octave 0 starts at MIDI 60.
const WHITE = [0, 2, 4, 5, 7, 9, 11];
const key = (deg, oct = 0) => 60 + 12 * oct + WHITE[deg - 1];

const t0 = performance.now();
const [L, R] = buffer(31, 2);
let seed = 1;
const MIX = { saron: 0.8, bonang: 0.7, gender: 0.9 };
function play(t, preset, tuning, midi, velocity, opts = {}) {
  const y = render({ preset, tuning, midi, velocity, seed: seed++, ...opts });
  const pan = { saron: -0.5, bonang: 0.5, gender: 0 }[preset], th = ((pan + 1) * Math.PI) / 4, s = Math.round(t * SR);
  mixInto(L, y, s, MIX[preset] * Math.cos(th)); mixInto(R, y, s, MIX[preset] * Math.sin(th));
}
function gongAgeng(t, midi = 38) {
  const y = gong({ preset: 'chau', midi, velocity: 0.75, duration: 9, seed: seed++ });
  mixInto(L, y, Math.round(t * SR), 0.5); mixInto(R, y, Math.round(t * SR), 0.5);
}

// 1. Pelog: the saron plays the skeleton melody (balungan) in groups of four, the bonang splits
// each beat into two and anticipates the next note, the gendèr marks the end of each group.
const beat = 0.62;
const balungan = [[3, 0], [5, 0], [3, 0], [2, 0], [6, 0], [5, 0], [3, 0], [2, 0], [5, 0], [3, 0], [2, 0], [1, 0], [3, 0], [2, 0], [1, 0], [6, -1]];
let t = 0.3;
balungan.forEach(([d, o], i) => {
  const at = t + i * beat;
  play(at, 'saron', 'pelog', key(d, o), i % 4 === 3 ? 0.9 : 0.7, { duration: beat * 0.95 });
  const next = balungan[Math.min(i + 1, balungan.length - 1)];
  play(at, 'bonang', 'pelog', key(d, o + 1), 0.55, { duration: 0.5 });
  play(at + beat / 2, 'bonang', 'pelog', key(next[0], next[1] + 1), 0.45, { duration: 0.5 });
  if (i % 4 === 3) play(at, 'gender', 'pelog', key(d, o), 0.6, { duration: 2.4 });
  if (i % 4 === 1) play(at + beat * 0.5, 'gender', 'pelog', key(d, o + 1), 0.4, { duration: 1.2 });
});
t += balungan.length * beat;
gongAgeng(t - beat);

// 2. Slendro: the gendèr alone, a slow descending phrase with its pair beating, then faster
// ornaments around degree 5 and a close on 6 with the big gong.
t += 2.2;
const phrase = [[6, 1], [5, 1], [3, 1], [2, 1], [3, 1], [5, 1], [6, 0], [5, 0]];
phrase.forEach(([d, o], i) => play(t + i * 0.7, 'gender', 'slendro', key(d, o), 0.55 + 0.05 * (i % 2), { duration: 1.2 }));
t += phrase.length * 0.7 + 0.3;
[5, 6, 5, 3, 5, 6, 1, 6].forEach((d, i) => play(t + i * 0.22, 'gender', 'slendro', key(d, d === 1 ? 1 : 0), 0.5, { duration: 0.4 }));
t += 8 * 0.22 + 0.2;
[[6, 0, 0.8], [2, 0, 0.6], [6, -1, 0.7]].forEach(([d, o, v], i) => play(t + i * 0.05, 'gender', 'slendro', key(d, o), v, { duration: 5 }));
play(t, 'saron', 'slendro', key(6, -1), 0.8, { duration: 3 });
gongAgeng(t, 37);

fadeOut([L, R], 2.5);
const ch = normalizePeak([L, R], -3);
writeWav(outPath('gamelan.wav'), ch);
const s = stats(ch);
console.log(`gamelan.wav: ${(L.length / SR).toFixed(1)} s, peak ${s.peakDb.toFixed(2)} dBFS, rms ${s.rmsDb.toFixed(1)} dB, max jump ${s.maxJump.toFixed(4)}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
