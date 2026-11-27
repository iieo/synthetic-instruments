import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/wobble-bass.mjs';
import { outPath } from './lib/out.mjs';

// Half-time dubstep at 140 BPM in F minor. Each two-bar phrase holds long notes and changes the
// wobble rate on the way: eighths, triplets, sixteenths. Four presets, two phrases each.
const bpm = 140, beat = 60 / bpm, bar = 4 * beat;
// [beat, midi, beats, rate]
const phrase = [
  [0, 29, 2, '1/8'], [2, 29, 1, '1/16'], [3, 32, 1, '1/8T'],
  [4, 27, 1.5, '1/8'], [5.5, 27, 0.5, '1/16'], [6, 24, 2, '1/4'],
];
const order = ['classic', 'classic', 'talk', 'talk', 'growl', 'growl', 'sub', 'classic'];
const events = [];
order.forEach((preset, k) => {
  for (const [b, midi, len, rate] of phrase) {
    events.push({ t: k * 2 * bar + b * beat, opts: { preset, midi, bpm, rate, duration: len * beat - 0.03, velocity: b % 4 === 0 ? 1 : 0.85 } });
  }
});

const t0 = performance.now();
const rendered = events.map((e, i) => ({ at: Math.round(e.t * SR), x: render({ ...e.opts, seed: i + 1 }) }));
const total = Math.max(...rendered.map((r) => r.at + r.x.length)) / SR + 0.2;
const [mono] = buffer(total);
for (const r of rendered) mixInto(mono, r.x, r.at);
normalizePeak([mono], -1);
writeWav(outPath('wobble-bass.wav'), [mono]);
console.log(`${events.length} notes, ${total.toFixed(1)} s, rendered in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log('wobble-bass.wav', stats([mono]));
