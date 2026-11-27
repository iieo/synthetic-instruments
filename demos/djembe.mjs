import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/djembe.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const r = rng(808);
const events = [];
const hit = (time, voice, velocity) => events.push({ time, voice, velocity });

// Part 1: bass, tone and slap alone, then muted slap and flam.
let t = 0.3;
for (const [v, vel] of [['bass', 0.9], ['tone', 0.85], ['slap', 0.95], ['muted-slap', 0.9], ['flam', 0.85]]) {
  hit(t, v, vel); t += 0.7;
}
t += 0.3;

// Part 2: in 12/8 at 100 dotted quarters per minute, so twelve pulses per bar.
// B bass, T tone, S slap, M muted slap, F flam, '.' rest.
const bpm = 100, pulse = 60 / bpm / 3, start = t;
const at = (bar, step) => start + (bar * 12 + step) * pulse + (r() - 0.5) * 0.008;
const hv = (v) => Math.min(1, Math.max(0.05, v + (r() - 0.5) * 0.08));
const MAP = { B: ['bass', 0.9], T: ['tone', 0.8], S: ['slap', 0.9], M: ['muted-slap', 0.75], F: ['flam', 0.85], s: ['slap', 0.6], t: ['tone', 0.55] };
const bars = [
  // Call (signal) to start, then the accompaniment pattern: bass, two tones, slaps in between.
  'F..S.SS.S...',
  'B.TT.SB.TT.S',
  'B.TT.SB.TT.S',
  'S.TS.TS.TT.S',
  'B.TT.SB.TT.S',
  // Solo phrases over the bars that follow, with muted slaps and quiet ghost notes.
  'S.SSTTS.SSTT',
  'SsSsSsSsS.TT',
  'B.B.SSSMSSTT',
  'F.FTTSF.FTTS',
  'SSSSSSSSSSSS',
  // The break that ends the piece.
  'F..S.SS.S...',
  'B...........',
];
bars.forEach((pat, bar) => {
  [...pat].forEach((c, step) => {
    if (MAP[c]) hit(at(bar, step), MAP[c][0], hv(MAP[c][1] + (step % 3 === 0 ? 0.06 : 0)));
  });
});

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
writeWav(outPath('djembe.wav'), [out]);
console.log({ seconds: +end.toFixed(2), hits: events.length, renders: cache.size, renderMs: Date.now() - t0, ...stats([out]) });
