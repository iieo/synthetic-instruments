import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/string-machine.mjs';
import { outPath } from './lib/out.mjs';

// A progression in A minor at 96 BPM. First the strings alone, one bar per chord, then two bars per
// chord with the cello on the bass, the choir from the second chord and brass swells on the last two.
const beat = 60 / 96, bar = 4 * beat;
const prog = [
  [45, [57, 60, 64]], [41, [57, 60, 65]], [48, [55, 60, 64]], [43, [55, 59, 62]],
];
const events = [];
const add = (t, opts) => events.push({ t, opts });

prog.forEach(([, chord], k) => {
  for (const m of chord) add(k * bar, { preset: 'strings', midi: m + 12, velocity: 0.75, duration: bar - 0.05 });
});
const T1 = 4 * bar;
prog.forEach(([bass, chord], k) => {
  const t = T1 + k * 2 * bar;
  add(t, { preset: 'cello', midi: bass, velocity: 0.85, duration: 2 * bar - 0.1 });
  for (const m of chord) add(t, { preset: 'strings', midi: m + 12, velocity: 0.7, duration: 2 * bar - 0.1, ensemble: 1 });
  if (k >= 1) for (const m of chord) add(t, { preset: 'vox', midi: m, velocity: 0.7, duration: 2 * bar - 0.1 });
  if (k >= 2) for (const b of [0, 1.5, 3, 4.5]) for (const m of chord) add(t + b * beat, { preset: 'brass', midi: m, velocity: 0.8, duration: 1.2 * beat });
});

const t0 = performance.now();
const rendered = events.map((e, i) => ({ at: Math.round(e.t * SR), x: render({ ...e.opts, seed: i + 1 }) }));
const total = Math.max(...rendered.map((r) => r.at + r.x[0].length)) / SR + 0.2;
const [L, R] = buffer(total, 2);
for (const r of rendered) { mixInto(L, r.x[0], r.at); mixInto(R, r.x[1], r.at); }
normalizePeak([L, R], -1);
writeWav(outPath('string-machine.wav'), [L, R]);
console.log(`${events.length} notes, ${total.toFixed(1)} s, rendered in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log('string-machine.wav', stats([L, R]));
