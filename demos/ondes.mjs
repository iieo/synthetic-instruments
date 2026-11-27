import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/ondes.mjs';
import { outPath } from './lib/out.mjs';

// One melody in E minor at 60 BPM, played three times, once on each loudspeaker: the principal
// with the gambe timbre, the gong speaker with the pure onde, the palme with the hollow creux. Some
// notes arrive by ring glissando, the last one sweeps up an octave.
const beat = 60 / 60;
// [beat, midi, beats, glissando]
const melody = [
  [0, 64, 1.5, -5], [1.5, 67, 0.5, 0], [2, 71, 2, 0], [4, 69, 1, 0], [5, 67, 1, -2], [6, 66, 2, 0],
  [8.5, 76, 3, -12],
];
const voices = [['principal', 'gambe'], ['metallique', 'onde'], ['palme', 'creux']];
const events = [];
voices.forEach(([preset, timbre], k) => {
  for (const [b, midi, len, gl] of melody) {
    events.push({ t: k * 12.5 * beat + b * beat, opts: { preset, timbre, midi, duration: len * beat - 0.05, glissando: gl, glide: gl === -12 ? 0.9 : 0.25, velocity: 0.75 } });
  }
});

const t0 = performance.now();
const rendered = events.map((e, i) => ({ at: Math.round(e.t * SR), x: render({ ...e.opts, seed: i + 1 }) }));
const total = Math.max(...rendered.map((r) => r.at + r.x.length)) / SR + 0.2;
const [mono] = buffer(total);
for (const r of rendered) mixInto(mono, r.x, r.at);
normalizePeak([mono], -1);
writeWav(outPath('ondes.wav'), [mono]);
console.log(`${events.length} notes, ${total.toFixed(1)} s, rendered in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log('ondes.wav', stats([mono]));
