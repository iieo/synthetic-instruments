// Player for the recorded CC0 instruments. Zone maps come from scripts/build-samples.mjs
// (instruments/sampled/maps), the audio from samples/<id>/*.wav (16-bit PCM, parsed here,
// because render workers have no AudioContext). Node reads the files from disk, the browser
// fetches them relative to this module, so public/engine/ needs the same layout as the repo.
import { SR, rng } from '../../lib/audio.mjs';

const pcm = new Map();

async function bytesOf(url) {
  if (url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    return new Uint8Array(await readFile(fileURLToPath(new URL(url.pathname, url))));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url.pathname}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export function parseWav(bytes) {
  if (bytes.length < 12) throw new Error('keine WAV-Datei');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('keine WAV-Datei');
  let o = 12, fmt = null;
  while (o + 8 <= bytes.length) {
    const id = tag(o), size = dv.getUint32(o + 4, true);
    if (id === 'fmt ') fmt = { format: dv.getUint16(o + 8, true), channels: dv.getUint16(o + 10, true), rate: dv.getUint32(o + 12, true), bits: dv.getUint16(o + 22, true) };
    else if (id === 'data') {
      if (!fmt || fmt.format !== 1 || fmt.bits !== 16 || fmt.channels < 1 || fmt.rate < 1) throw new Error('nur 16-Bit-PCM wird unterstützt');
      const frames = Math.floor(Math.min(size, bytes.length - o - 8) / (2 * fmt.channels));
      const chans = Array.from({ length: fmt.channels }, () => new Int16Array(frames));
      for (let i = 0, p = o + 8; i < frames; i++) for (let c = 0; c < fmt.channels; c++, p += 2) chans[c][i] = dv.getInt16(p, true);
      return { rate: fmt.rate, chans };
    }
    o += 8 + size + (size & 1);
  }
  throw new Error('WAV ohne Daten');
}

function load(map, zone) {
  const url = new URL(`../../samples/${map.id}/${zone.f}?h=${zone.h}`, import.meta.url);
  const key = url.href;
  let p = pcm.get(key);
  if (!p) {
    p = bytesOf(url).then(parseWav);
    p.catch(() => pcm.delete(key));
    pcm.set(key, p);
  }
  return p;
}

const finite = (id, name, v, def, lo, hi) => {
  if (v == null) v = def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`${id}: ${name} muss eine endliche Zahl sein, war ${String(v)}`);
  return Math.max(lo, Math.min(hi, v));
};

// Loudness follows velocity over about 30 dB; a layer recorded softer is lifted by its own level.
const amp = (vel) => 0.03 + 0.97 * vel ** 1.7;
const layerFor = (vel, n) => Math.min(n - 1, Math.floor(vel * n * 0.999 + (n > 1 ? 0.15 : 0)));

/**
 * Reads a zone with 4-point Hermite interpolation at `step` source samples per output sample,
 * looping between ls and le while `hold` output samples have not passed, then fading out over
 * `rel` output samples (an exponential that falls by 60 dB).
 */
function play(src, zone, step, gain, hold, rel, outLen) {
  const n = src.chans[0].length;
  const loop = zone.ls != null && zone.le > zone.ls + 4 ? [zone.ls, zone.le] : null;
  const out = src.chans.map(() => new Float32Array(outLen));
  const k = 1 / 32768;
  const tau = rel > 0 ? rel / 6.9 : 1;
  let pos = 0, i = 0, wrapped = false;
  for (; i < outLen; i++) {
    const looping = loop && i < hold + rel;
    if (looping) { while (pos >= loop[1]) { pos -= loop[1] - loop[0]; wrapped = true; } }
    else if (pos >= n - 1) break;
    const j = Math.floor(pos), t = pos - j;
    // Inside the loop the neighbours past its end are read from its start.
    const at = (m) => (looping && m >= loop[1] ? m - loop[1] + loop[0] : m < n ? m : n - 1);
    const jm = wrapped && loop && j === loop[0] ? loop[1] - 1 : j > 0 ? j - 1 : 0, j1 = at(j + 1), j2 = at(j + 2);
    let env = gain;
    if (i >= hold) env *= Math.exp(-(i - hold) / tau);
    for (let c = 0; c < out.length; c++) {
      const x = src.chans[c];
      const xm = x[jm], x0 = x[j], x1 = x[j1], x2 = x[j2];
      const c1 = 0.5 * (x1 - xm), c2 = xm - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm) + 1.5 * (x0 - x1);
      out[c][i] = (((c3 * t + c2) * t + c1) * t + x0) * k * env;
    }
    pos += step;
  }
  // A short fade where the source runs out, so a cut sample never clicks.
  const fade = Math.min(i, Math.round(0.01 * SR));
  for (const o of out) for (let m = 0; m < fade; m++) o[i - 1 - m] *= m / fade;
  return out.map((o) => o.subarray(0, i));
}

/**
 * A chromatic instrument: nearest centre for the note, velocity layer from velocity, pitch by resampling.
 * `ring` instruments let every note sound out; the others stop at `duration` with the map's release
 * (at least 0.45 s for a decaying zone, 0.25 s for a looped one).
 */
export function melodic(map, { ring = false } = {}) {
  const centres = [...new Set(map.zones.map((z) => z.c))].sort((a, b) => a - b);
  return {
    range: map.range,
    async render({ midi, velocity, duration, seed }) {
      midi = Math.round(finite(map.id, 'midi', midi, 60, map.range[0], map.range[1]));
      const vel = finite(map.id, 'velocity', velocity, 0.8, 0, 1);
      const dur = finite(map.id, 'duration', duration, 1, 0.01, 30);
      finite(map.id, 'seed', seed, 1, -Infinity, Infinity);
      let c = centres[0];
      for (const x of centres) if (Math.abs(x - midi) < Math.abs(c - midi) || (Math.abs(x - midi) === Math.abs(c - midi) && x > midi)) c = x;
      const group = map.zones.filter((z) => z.c === c).sort((a, b) => a.v - b.v);
      const zone = group[layerFor(vel, group.length)];
      const src = await load(map, zone);
      const step = 2 ** ((midi - c - (zone.ct || 0) / 100) / 12) * (src.rate / SR);
      const gain = Math.min(2, amp(vel) / zone.lv);
      // Floors under the map's release: a lifted finger or damper lets a decaying string fade over
      // a few tenths of a second (shorter chops a 16th to a click), a looped tone must not stop dead.
      const rel = Math.round(Math.max(zone.ls != null ? 0.25 : 0.45, map.release) * SR);
      const natural = Math.ceil(src.chans[0].length / step);
      if (ring) return mono(play(src, zone, step, gain, natural, 0, natural));
      const hold = Math.round(dur * SR);
      const len = zone.ls != null ? hold + rel : Math.min(natural, hold + rel);
      return mono(play(src, zone, step, gain, hold, rel, len));
    },
  };
}

/** A pad instrument: `voice` picks the pad, velocity the layer, seed the round robin. */
export function pads(map) {
  return {
    voices: map.pads,
    async render({ voice, velocity, seed }) {
      if (voice == null) voice = map.pads[0];
      if (!map.pads.includes(voice)) throw new Error(`${map.id}: unbekannter Pad ${voice}, erlaubt: ${map.pads.join(', ')}`);
      const vel = finite(map.id, 'velocity', velocity, 0.8, 0, 1);
      const sd = finite(map.id, 'seed', seed, 1, -Infinity, Infinity);
      const zones = map.zones.filter((z) => z.p === voice);
      const layers = zones[0].vn;
      const layer = layerFor(vel, layers);
      const pool = zones.filter((z) => z.v === layer);
      const zone = pool[Math.floor(rng((Math.abs(Math.round(sd)) * 2654435761 + layer * 97) >>> 0)() * pool.length) % pool.length];
      const src = await load(map, zone);
      const step = src.rate / SR;
      const n = Math.ceil(src.chans[0].length / step);
      return mono(play(src, zone, step, Math.min(2, amp(vel) / zone.lv), n, 0, n));
    },
  };
}

const mono = (chans) => (chans.length === 1 ? chans[0] : chans);
