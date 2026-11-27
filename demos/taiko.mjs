import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/taiko.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const r = rng(1603);
const events = [];
const hit = (time, voice, velocity, opts = {}) => events.push({ time, voice, velocity, ...opts });

// Part 1: don and ka on both drums.
let t = 0.3;
for (const [v, vel, gap] of [['nagado-don', 0.95, 1.6], ['nagado-ka', 0.85, 0.7], ['shime-don', 0.9, 0.8], ['shime-ka', 0.85, 0.9]]) {
  hit(t, v, vel); t += gap;
}

// Part 2: at 116 BPM in eighth notes. The shime keeps the base rhythm (jiuchi) "ten tsu-ku",
// the nagado speaks in the syllables of kuchi shoga: D don, k ko (the weaker second hand),
// K ka on the rim, '.' rest.
const bpm = 116, eighth = 60 / bpm / 2, start = t + 0.2;
const at = (bar, step) => start + (bar * 8 + step) * eighth + (r() - 0.5) * 0.006;
const hv = (v) => Math.min(1, Math.max(0.05, v + (r() - 0.5) * 0.06));
const jiuchi = 'd.dkd.dk';
const NAG = { D: ['nagado-don', 0.95], k: ['nagado-don', 0.6], K: ['nagado-ka', 0.8] };
const SHI = { d: ['shime-don', 0.7], k: ['shime-don', 0.45], K: ['shime-ka', 0.7] };
const nagado = [
  'D...D...', 'D.D.Dk.D', 'D...D...', 'DkDkD.KK',
  'D.KKD.KK', 'DkDkDkD.', 'D..kD..k', 'D.D.K.K.',
];
nagado.forEach((pat, bar) => {
  [...pat].forEach((c, step) => { if (NAG[c]) hit(at(bar, step), NAG[c][0], hv(NAG[c][1])); });
  [...(bar === 7 ? 'd.d.K.K.' : jiuchi)].forEach((c, step) => { if (SHI[c]) hit(at(bar, step), SHI[c][0], hv(SHI[c][1])); });
});
// Roll on the big drum swelling into the last stroke, the shime rolls along.
const rollAt = at(8, 0);
hit(rollAt, 'nagado-roll', 0.8, { roll: 2.4 });
hit(rollAt + 0.4, 'shime-roll', 0.55, { roll: 2 });
hit(rollAt + 2.55, 'nagado-don', 1);
hit(rollAt + 2.55, 'shime-don', 0.9);
hit(rollAt + 2.55 + 2 * eighth, 'nagado-ka', 0.9);
hit(rollAt + 2.55 + 3 * eighth, 'nagado-ka', 0.95);
hit(rollAt + 2.55 + 4 * eighth, 'nagado-don', 1);

const cache = new Map(), count = {};
const rendered = events.sort((a, b) => a.time - b.time).map((e) => {
  const seed = ((count[e.voice] = (count[e.voice] ?? 0) + 1) % 5) + 1;
  const velocity = Math.round(e.velocity * 40) / 40;
  const o = { voice: e.voice, velocity, seed, ...(e.roll ? { roll: e.roll } : {}) };
  const key = JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, render(o));
  return { time: e.time, x: cache.get(key) };
});

const end = Math.max(...rendered.map((e) => e.time + e.x.length / SR)) + 0.2;
const [out] = buffer(end, 1);
for (const e of rendered) mixInto(out, e.x, Math.round(e.time * SR));
normalizePeak([out], -3);
writeWav(outPath('taiko.wav'), [out]);
console.log({ seconds: +end.toFixed(2), hits: events.length, renders: cache.size, renderMs: Date.now() - t0, ...stats([out]) });
