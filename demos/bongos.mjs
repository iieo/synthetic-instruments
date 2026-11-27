import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/bongos.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const r = rng(17);
const events = [];
const hit = (time, voice, velocity) => events.push({ time, voice, velocity });

// Part 1: each stroke on the macho, then the open tone of both drums.
let t = 0.3;
for (const [v, vel] of [['macho-open', 0.85], ['macho-slap', 0.9], ['macho-tip', 0.8], ['macho-muffled', 0.8], ['hembra-open', 0.85], ['hembra-slap', 0.9]]) {
  hit(t, v, vel); t += 0.5;
}
t += 0.4;

// Part 2: martillo at 108 BPM in eighth notes. On the macho the index finger (i) and the thumb (t)
// alternate, the open tone (o) falls on four, and the hembra (O) answers on the last eighth.
// Variations bring slaps (s) and open tones on the hembra; the last bar is a short fill.
const bpm = 108, eighth = 60 / bpm / 2, start = t;
const at = (bar, step) => start + (bar * 8 + step) * eighth + (r() - 0.5) * 0.006;
const hv = (v) => Math.min(1, Math.max(0.05, v + (r() - 0.5) * 0.08));
const MAP = {
  i: ['macho-tip', 0.7], t: ['macho-muffled', 0.55], o: ['macho-open', 0.85], s: ['macho-slap', 0.95],
  O: ['hembra-open', 0.9], S: ['hembra-slap', 0.9], I: ['hembra-tip', 0.65],
};
const bars = [
  'itititoO', 'itititoO', 'itititoO', 'itisitoO',
  'itititoO', 'itititOO', 'isisitoO', 'itititoO',
  'ititIOoO', 'itititoO', 'sssoOOoO', 'o.......',
];
bars.forEach((pat, bar) => {
  [...pat].forEach((c, step) => {
    if (MAP[c]) hit(at(bar, step), MAP[c][0], hv(MAP[c][1] + (step === 0 ? 0.08 : 0)));
  });
});
// Sixteenth pickups in the fill bar.
hit(at(10, 0.5), 'macho-slap', 0.7);
hit(at(10, 1.5), 'macho-slap', 0.75);
hit(at(11, 0) + 0.003, 'hembra-open', 1);

const cache = new Map(), count = {};
const rendered = events.sort((a, b) => a.time - b.time).map((e) => {
  const seed = ((count[e.voice] = (count[e.voice] ?? 0) + 1) % 6) + 1;
  const velocity = Math.round(e.velocity * 40) / 40;
  const o = { voice: e.voice, velocity, seed };
  const key = JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, render(o));
  return { time: e.time, x: cache.get(key) };
});

const end = Math.max(...rendered.map((e) => e.time + e.x.length / SR)) + 0.2;
const [out] = buffer(end, 1);
for (const e of rendered) mixInto(out, e.x, Math.round(e.time * SR));
normalizePeak([out], -3);
writeWav(outPath('bongos.wav'), [out]);
console.log({ seconds: +end.toFixed(2), hits: events.length, renders: cache.size, renderMs: Date.now() - t0, ...stats([out]) });
