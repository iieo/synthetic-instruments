import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/frame-drum.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const r = rng(1916);
const events = [];
const hit = (time, voice, velocity, opts = {}) => events.push({ time, voice, velocity, ...opts });
const hv = (v) => Math.min(1, Math.max(0.05, v + (r() - 0.5) * 0.08));

// Part 1: a reel on the bodhran at 112 BPM in cut time, eight eighths per bar, the tipper going down
// (d) and up (u). Accents on one and three, triplets (3) and rim hits (R). From bar three the hand
// behind the skin presses (P: press 0.6), in bar five it slides the pitch up during a stroke (/).
let bpm = 112, eighth = 60 / bpm / 2, start = 0.3;
let at = (bar, step) => start + (bar * 8 + step) * eighth + (r() - 0.5) * 0.006;
const BOD = { d: ['bodhran-down', 0.7], D: ['bodhran-down', 0.95], u: ['bodhran-up', 0.6], 3: ['bodhran-triplet', 0.8], R: ['bodhran-rim', 0.8] };
const reel = [
  ['DuduDudu', 0], ['DuduDu3.', 0], ['DuduDudu', 0.6], ['Du3.DuRu', 0.6],
  ['D.......', 0], ['DuduDudu', 0], ['Du3.Du3.', 0], ['DuRuD...', 0],
];
reel.forEach(([pat, press], bar) => {
  [...pat].forEach((c, step) => {
    if (!BOD[c]) return;
    const [voice, v] = BOD[c];
    const opts = bar === 4 ? { bend: 0.8 } : press ? { press } : {};
    hit(at(bar, step), voice, hv(v), opts);
  });
});
let t = at(8, 0) + 0.6;

// Part 2: maqsum on the riq at 96 BPM in eighths: dum (D), tek (t), and a shake of the jingles (j).
bpm = 96; eighth = 60 / bpm / 2; start = t;
at = (bar, step) => start + (bar * 8 + step) * eighth + (r() - 0.5) * 0.006;
const RIQ = { D: ['riq-dum', 0.9], t: ['riq-tek', 0.7], T: ['riq-tek', 0.9], j: ['riq-shake', 0.6] };
['Dt.tD.t.', 'Dt.tD.tt', 'Dt.tD.t.', 'DtttDjj.'].forEach((pat, bar) => {
  [...pat].forEach((c, step) => { if (RIQ[c]) hit(at(bar, step), RIQ[c][0], hv(RIQ[c][1])); });
});
t = at(4, 0) + 0.3;

// Part 3: baladi on the tar, dum (D), tek (t), slap (S), with the last dum pressed and bent down.
start = t;
const TAR = { D: ['tar-dum', 0.9], t: ['tar-tek', 0.7], S: ['tar-slap', 0.85] };
['DD.tD.t.', 'DD.tD.tt', 'DD.tS.tt'].forEach((pat, bar) => {
  [...pat].forEach((c, step) => { if (TAR[c]) hit(at(bar, step), TAR[c][0], hv(TAR[c][1])); });
});
hit(at(3, 0), 'tar-dum', 1, { bend: -0.7 });

const cache = new Map(), count = {};
const rendered = events.sort((a, b) => a.time - b.time).map((e) => {
  const seed = ((count[e.voice] = (count[e.voice] ?? 0) + 1) % 6) + 1;
  const velocity = Math.round(e.velocity * 40) / 40;
  const o = { voice: e.voice, velocity, seed, press: e.press ?? 0, bend: e.bend ?? 0 };
  const key = JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, render(o));
  return { time: e.time, x: cache.get(key) };
});

const end = Math.max(...rendered.map((e) => e.time + e.x.length / SR)) + 0.2;
const [out] = buffer(end, 1);
for (const e of rendered) mixInto(out, e.x, Math.round(e.time * SR));
normalizePeak([out], -3);
writeWav(outPath('frame-drum.wav'), [out]);
console.log({ seconds: +end.toFixed(2), hits: events.length, renders: cache.size, renderMs: Date.now() - t0, ...stats([out]) });
