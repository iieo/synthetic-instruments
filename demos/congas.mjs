import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/congas.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const r = rng(41);
const events = [];
const hit = (time, voice, velocity) => events.push({ time, voice, velocity });

// Part 1: the strokes of the middle drum one by one, then the open tone on all three drums.
let t = 0.3;
for (const [v, vel] of [['conga-open', 0.85], ['conga-slap', 0.9], ['conga-muted', 0.8], ['conga-bass', 0.9], ['conga-heel', 0.8], ['conga-tip', 0.8]]) {
  hit(t, v, vel); t += 0.6;
}
for (const d of ['quinto', 'conga', 'tumba']) { hit(t, `${d}-open`, 0.85); t += 0.5; }
t += 0.4;

// Part 2: tumbao at 104 BPM in eighth notes. H heel, T tip, S slap, O open, M muted on the conga,
// U open tone on the tumba, B bass. Later the quinto plays phrases over it (lower-case letters).
const bpm = 104, eighth = 60 / bpm / 2, start = t;
const at = (bar, step) => start + (bar * 8 + step) * eighth + (r() - 0.5) * 0.008;
const hv = (v) => Math.min(1, Math.max(0.05, v + (r() - 0.5) * 0.08));
const MAP = {
  H: ['conga-heel', 0.75], T: ['conga-tip', 0.6], S: ['conga-slap', 0.9], O: ['conga-open', 0.85], M: ['conga-muted', 0.75],
  U: ['tumba-open', 0.9], B: ['tumba-bass', 0.85],
  o: ['quinto-open', 0.85], s: ['quinto-slap', 0.95], m: ['quinto-muted', 0.75], b: ['quinto-bass', 0.7],
};
const conga = [
  'HTSTHTOO', 'HTSTHTOO', 'HTSTHTOU', 'HTSTHTOU',
  'HTSTHTOU', 'HTSTHTOU', 'HTSTHTOU', 'BTSTHTUU',
];
// The quinto speaks in short calls on top of the last four bars.
const quinto = [
  '........', '........', '........', '........',
  '..s..s.o', 'o.m.s...', '.s.s.sso', 'm.oos...',
];
conga.forEach((pat, bar) => {
  [...pat].forEach((c, step) => {
    if (MAP[c]) hit(at(bar, step), MAP[c][0], hv(MAP[c][1] + (step % 4 === 0 ? 0.05 : 0)));
  });
});
quinto.forEach((pat, bar) => {
  [...pat].forEach((c, step) => { if (MAP[c]) hit(at(bar, step), MAP[c][0], hv(MAP[c][1])); });
});
// Ending: slap on the quinto and open tones on conga and tumba together.
hit(at(8, 0), 'quinto-slap', 1);
hit(at(8, 0), 'conga-open', 0.95);
hit(at(8, 0) + 0.004, 'tumba-open', 1);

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
writeWav(outPath('congas.wav'), [out]);
console.log({ seconds: +end.toFixed(2), hits: events.length, renders: cache.size, renderMs: Date.now() - t0, ...stats([out]) });
