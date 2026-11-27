import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/west-coast.mjs';
import { outPath } from './lib/out.mjs';

// A polyrhythmic patch at 100 BPM in D dorian: a bongo pattern in sixteenths, plucks answering in
// a five-step cycle, bells every bar and a drone on D that slowly turns its folder.
const beat = 60 / 100, step = beat / 4, bars = 10, steps = bars * 16;
const scale = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72];
const events = [];
const add = (t, opts) => events.push({ t, opts });

const bongo = [0, 3, 6, 8, 10, 13, 14];
for (let s = 0; s < steps; s++) {
  if (bongo.includes(s % 16)) add(s * step, { preset: 'bongo', midi: scale[(s * 3) % 5] - 12, velocity: s % 16 === 0 ? 1 : 0.7 });
}
for (let s = 16; s < steps; s += 5) {
  add(s * step, { preset: 'pluck', midi: scale[(s * 7) % scale.length], velocity: 0.6 + 0.3 * ((s / 5) % 2), fold: 0.3 + 0.6 * (s / steps) });
}
for (let b = 2; b < bars; b++) add(b * 16 * step + 2 * beat, { preset: 'bell', midi: [74, 77, 81, 79][b % 4], velocity: 0.55 });
add(4 * 16 * step, { preset: 'drone', midi: 38, velocity: 0.7, duration: 5 * 16 * step });

const t0 = performance.now();
const rendered = events.map((e, i) => ({ at: Math.round(e.t * SR), x: render({ ...e.opts, seed: i + 1 }) }));
const total = Math.max(...rendered.map((r) => r.at + r.x.length)) / SR + 0.2;
const [mono] = buffer(total);
for (const r of rendered) mixInto(mono, r.x, r.at, 1);
normalizePeak([mono], -1);
writeWav(outPath('west-coast.wav'), [mono]);
console.log(`${events.length} notes, ${total.toFixed(1)} s, rendered in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log('west-coast.wav', stats([mono]));
