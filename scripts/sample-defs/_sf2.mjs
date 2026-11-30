// SoundFont 2 (and SF3) reader for scripts/build-samples.mjs, without dependencies.
//
// Reads the RIFF structure (pdta: phdr, pbag, pgen, inst, ibag, igen, shdr; sdta: smpl), finds a
// preset by bank and program and resolves its zones as a SoundFont player would: instrument
// generators are absolute (local over global), preset generators are added on top, key and velocity
// ranges intersect. renderNote() then plays every zone that sounds for one key and velocity, with
// its tuning, loop, attenuation, static low-pass and volume envelope, and returns a mono 44.1 kHz
// signal for the normal pipeline (trim, level, loop). Modulators and LFOs are not evaluated.
//
// sf2Melodic() and sf2Drums() build complete definitions for scripts/sample-defs/<group>.mjs: the
// sample paths are virtual (`sf2:<bank>:<program>:<key>:<velocity>`) and resolved by `load`.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Generator numbers (SoundFont 2.04, section 8.1.2).
const G = {
  startAddrsOffset: 0, endAddrsOffset: 1, startloopAddrsOffset: 2, endloopAddrsOffset: 3, startAddrsCoarseOffset: 4,
  initialFilterFc: 8, initialFilterQ: 9, endAddrsCoarseOffset: 12, pan: 17,
  delayVolEnv: 33, attackVolEnv: 34, holdVolEnv: 35, decayVolEnv: 36, sustainVolEnv: 37, releaseVolEnv: 38,
  keynumToVolEnvHold: 39, keynumToVolEnvDecay: 40, instrument: 41, keyRange: 43, velRange: 44,
  startloopAddrsCoarseOffset: 45, keynum: 46, velocity: 47, initialAttenuation: 48, endloopAddrsCoarseOffset: 50,
  coarseTune: 51, fineTune: 52, sampleID: 53, sampleModes: 54, scaleTuning: 56, exclusiveClass: 57, overridingRootKey: 58,
};
const DEFAULTS = { [G.initialFilterFc]: 13500, [G.delayVolEnv]: -12000, [G.attackVolEnv]: -12000, [G.holdVolEnv]: -12000,
  [G.decayVolEnv]: -12000, [G.releaseVolEnv]: -12000, [G.keynum]: -1, [G.velocity]: -1, [G.scaleTuning]: 100, [G.overridingRootKey]: -1 };
// Generators a preset zone may not set (they only exist at instrument level).
const INSTRUMENT_ONLY = new Set([G.startAddrsOffset, G.endAddrsOffset, G.startloopAddrsOffset, G.endloopAddrsOffset,
  G.startAddrsCoarseOffset, G.endAddrsCoarseOffset, G.startloopAddrsCoarseOffset, G.endloopAddrsCoarseOffset,
  G.keynum, G.velocity, G.sampleModes, G.exclusiveClass, G.overridingRootKey]);
// FluidSynth scales initialAttenuation by 0.4 like the E-mu hardware; MuseScore General is voiced for that.
const ATTEN_FACTOR = 0.4;
const SR = 44100;

const cache = new Map();

/** Parses a .sf2/.sf3 file (cached by path). */
export function readSf2(file) {
  if (cache.has(file)) return cache.get(file);
  const buf = readFileSync(file);
  const tag = (o) => buf.toString('latin1', o, o + 4);
  if (tag(0) !== 'RIFF' || tag(8) !== 'sfbk') throw new Error(`${file}: keine SoundFont-Datei`);
  const chunks = {};
  let version = 2;
  const walk = (from, to) => {
    for (let o = from; o + 8 <= to;) {
      const id = tag(o), size = buf.readUInt32LE(o + 4);
      if (id === 'LIST') walk(o + 12, Math.min(to, o + 8 + size));
      else {
        chunks[id] = { start: o + 8, size };
        if (id === 'ifil') version = buf.readUInt16LE(o + 8);
      }
      o += 8 + size + (size & 1);
    }
  };
  walk(12, Math.min(buf.length, 8 + buf.readUInt32LE(4)));
  for (const k of ['phdr', 'pbag', 'pgen', 'inst', 'ibag', 'igen', 'shdr', 'smpl']) if (!chunks[k]) throw new Error(`${file}: Chunk ${k} fehlt`);
  const recs = (id, len, fn) => Array.from({ length: Math.floor(chunks[id].size / len) }, (_, i) => fn(chunks[id].start + i * len));
  const name = (o) => buf.toString('latin1', o, o + 20).replace(/\0.*$/s, '').trim();
  const phdr = recs('phdr', 38, (o) => ({ name: name(o), program: buf.readUInt16LE(o + 20), bank: buf.readUInt16LE(o + 22), bag: buf.readUInt16LE(o + 24) }));
  const bag = (id) => recs(id, 4, (o) => buf.readUInt16LE(o));
  const gen = (id) => recs(id, 4, (o) => ({ op: buf.readUInt16LE(o), amount: buf.readInt16LE(o + 2), lo: buf[o + 2], hi: buf[o + 3] }));
  const inst = recs('inst', 22, (o) => ({ name: name(o), bag: buf.readUInt16LE(o + 20) }));
  const shdr = recs('shdr', 46, (o) => ({
    name: name(o), start: buf.readUInt32LE(o + 20), end: buf.readUInt32LE(o + 24), loopStart: buf.readUInt32LE(o + 28),
    loopEnd: buf.readUInt32LE(o + 32), rate: buf.readUInt32LE(o + 36), pitch: buf[o + 40], correction: buf.readInt8(o + 41),
    link: buf.readUInt16LE(o + 42), type: buf.readUInt16LE(o + 44),
  }));
  const sf = { file, buf, version, smpl: chunks.smpl, phdr, pbag: bag('pbag'), pgen: gen('pgen'), inst, ibag: bag('ibag'), igen: gen('igen'), shdr };
  cache.set(file, sf);
  return sf;
}

// Zones of a preset or instrument as generator maps; the first zone is global when it lacks the
// terminal generator (instrument resp. sampleID).
function zonesOf(bags, gens, from, to, terminal) {
  const zones = [];
  for (let b = from; b < to && b + 1 < bags.length; b++) {
    const g = new Map();
    const endK = Math.min(bags[b + 1], gens.length);
    for (let k = bags[b]; k < endK; k++) g.set(gens[k].op, gens[k]);
    zones.push(g);
  }
  let global = null;
  if (zones.length && !zones[0].has(terminal)) global = zones.shift();
  return { global, zones: zones.filter((z) => z.has(terminal)) };
}

const range = (g, op) => (g?.has(op) ? [g.get(op).lo, g.get(op).hi] : [0, 127]);
const intersect = (a, b) => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];

export function findPreset(sf, bank, program) {
  const i = sf.phdr.findIndex((p, k) => k < sf.phdr.length - 1 && p.bank === bank && p.program === program);
  if (i < 0) throw new Error(`${sf.file}: Preset ${bank}:${program} fehlt`);
  return { ...sf.phdr[i], index: i };
}

/** All zones of a preset, resolved to flat generator values plus sample header. */
export function presetZones(sf, bank, program) {
  const p = findPreset(sf, bank, program);
  const pz = zonesOf(sf.pbag, sf.pgen, p.bag, sf.phdr[p.index + 1].bag, G.instrument);
  const out = [];
  for (const z of pz.zones) {
    const ii = z.get(G.instrument).amount & 0xffff;
    const iz = zonesOf(sf.ibag, sf.igen, sf.inst[ii].bag, sf.inst[ii + 1].bag, G.sampleID);
    const pKey = intersect(range(pz.global, G.keyRange), range(z, G.keyRange));
    const pVel = intersect(range(pz.global, G.velRange), range(z, G.velRange));
    for (const zi of iz.zones) {
      const key = intersect(pKey, intersect(range(iz.global, G.keyRange), range(zi, G.keyRange)));
      const vel = intersect(pVel, intersect(range(iz.global, G.velRange), range(zi, G.velRange)));
      if (key[0] > key[1] || vel[0] > vel[1]) continue;
      const v = (op) => {
        let val = zi.has(op) ? zi.get(op).amount : iz.global?.has(op) ? iz.global.get(op).amount : (DEFAULTS[op] ?? 0);
        if (!INSTRUMENT_ONLY.has(op)) val += z.has(op) ? z.get(op).amount : pz.global?.has(op) ? pz.global.get(op).amount : 0;
        return val;
      };
      const sample = sf.shdr[zi.get(G.sampleID).amount & 0xffff];
      const off = (fine, coarse) => v(fine) + 32768 * v(coarse);
      out.push({
        preset: p.name, instrument: sf.inst[ii].name, sample, key, vel,
        root: v(G.overridingRootKey) >= 0 ? v(G.overridingRootKey) : sample.pitch,
        coarse: v(G.coarseTune), fine: v(G.fineTune) + sample.correction, scaleTuning: v(G.scaleTuning),
        start: off(G.startAddrsOffset, G.startAddrsCoarseOffset), end: off(G.endAddrsOffset, G.endAddrsCoarseOffset),
        loopStartOff: off(G.startloopAddrsOffset, G.startloopAddrsCoarseOffset), loopEndOff: off(G.endloopAddrsOffset, G.endloopAddrsCoarseOffset),
        modes: v(G.sampleModes) & 3, attenuation: Math.max(0, v(G.initialAttenuation)), pan: v(G.pan),
        filterFc: v(G.initialFilterFc), filterQ: v(G.initialFilterQ),
        env: { delay: v(G.delayVolEnv), attack: v(G.attackVolEnv), hold: v(G.holdVolEnv), decay: v(G.decayVolEnv),
          sustain: v(G.sustainVolEnv), release: v(G.releaseVolEnv), keyHold: v(G.keynumToVolEnvHold), keyDecay: v(G.keynumToVolEnvDecay) },
      });
    }
  }
  return out;
}

/** Zones that sound for one key and velocity (both channels of a stereo pair, every layer). */
export const zonesFor = (zones, key, vel) => zones.filter((z) => key >= z.key[0] && key <= z.key[1] && vel >= z.vel[0] && vel <= z.vel[1]);

// Sample data at its own rate as Float32Array, with loop points relative to the returned array.
function samplePcm(sf, z, cacheDir) {
  const s = z.sample;
  let data, base;
  if (sf.version >= 3) {
    // SF3: start/end are a byte range of an Ogg Vorbis stream in smpl, loop points count from the decoded start.
    mkdirSync(cacheDir, { recursive: true });
    const ogg = join(cacheDir, `sf3-${s.start}.ogg`);
    writeFileSync(ogg, sf.buf.subarray(sf.smpl.start + s.start, sf.smpl.start + s.end));
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', ogg, '-f', 'f32le', '-ac', '1', '-'], { maxBuffer: 1 << 30 });
    if (r.status !== 0) throw new Error(`ffmpeg ${ogg}: ${r.stderr}`);
    data = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.byteLength & ~3)));
    base = 0;
  } else {
    const maxSample = Math.floor(sf.smpl.size / 2);
    const a = Math.max(0, Math.min(maxSample, s.start + z.start));
    const b = Math.max(a, Math.min(maxSample, s.end + z.end));
    data = new Float32Array(b - a);
    for (let i = 0; i < data.length; i++) data[i] = sf.buf.readInt16LE(sf.smpl.start + 2 * (a + i)) / 32768;
    base = a;
  }
  const loopStart = (sf.version >= 3 ? s.loopStart : s.loopStart - base) + z.loopStartOff;
  const loopEnd = (sf.version >= 3 ? s.loopEnd : s.loopEnd - base) + z.loopEndOff;
  const loops = (z.modes === 1 || z.modes === 3) && loopEnd - loopStart > 1 && loopStart >= 0 && loopEnd <= data.length;
  return { data, rate: s.rate, loop: loops ? [loopStart, loopEnd] : null };
}

// Pitch-shifts by writing the sample with a scaled rate into a float WAV and letting ffmpeg
// resample it to 44.1 kHz (band-limited, so high shifts do not alias).
function resample(x, rate, ratio, file, decode) {
  const fsr = Math.max(1, Math.min(0x3fffffff, Math.round(rate * ratio)));
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + x.length * 4, 4); hdr.write('WAVE', 8);
  hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(3, 20); hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(fsr, 24); hdr.writeUInt32LE(fsr * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(32, 34);
  hdr.write('data', 36); hdr.writeUInt32LE(x.length * 4, 40);
  writeFileSync(file, Buffer.concat([hdr, Buffer.from(x.buffer, x.byteOffset, x.byteLength)]));
  return decode(file, 1)[0];
}

// Static resonant low-pass (RBJ biquad) for initialFilterFc / initialFilterQ.
function lowpass(x, fcCents, qCb) {
  const fc = 8.176 * 2 ** (fcCents / 1200);
  if (fc >= 0.45 * SR || fcCents >= 13500) return;
  const q = Math.max(0.5, 10 ** (qCb / 200) * Math.SQRT1_2);
  const w = (2 * Math.PI * Math.max(20, fc)) / SR, al = Math.sin(w) / (2 * q), cw = Math.cos(w);
  const a0 = 1 + al, b0 = (1 - cw) / 2 / a0, b1 = (1 - cw) / a0, a1 = (-2 * cw) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
  }
}

const tc = (t) => (t <= -12000 ? 0 : 2 ** (t / 1200));

// Volume envelope while the key is held: attack (linear), hold, decay in dB to the sustain level.
// From `freeze` samples on the level stays where it is (sustained presets keep a steady loop).
function envelope(x, env, key, freeze = Infinity) {
  const att = tc(env.attack) * SR, hold = tc(env.hold + env.keyHold * (60 - key)) * SR;
  const decay = tc(env.decay + env.keyDecay * (60 - key)) * SR;
  const susDb = -Math.min(100, Math.max(0, env.sustain / 10));
  let g = 1;
  for (let i = 0; i < x.length; i++) {
    if (i >= freeze) { x[i] *= g; continue; }
    if (i < att) g = i / att;
    else if (i < att + hold) g = 1;
    else {
      const t = i - att - hold;
      const db = decay > 0 ? Math.max(susDb, (-100 * t) / decay) : susDb;
      g = 10 ** (db / 20);
    }
    x[i] *= g;
  }
}

/**
 * Renders one key at one velocity: every sounding zone pitched so the key sounds at its own pitch
 * (key - root, scaled by scaleTuning, plus coarse and fine tuning), loops unrolled to `seconds`,
 * initialAttenuation, low-pass and the volume envelope applied, all zones summed to mono.
 */
export function renderNote(sf, zones, key, vel, seconds, { cacheDir, decode, envelope: useEnv = true, freeze = Infinity }) {
  const active = zonesFor(zones, key, vel);
  if (!active.length) throw new Error(`${sf.file}: keine Zone für Taste ${key}, Velocity ${vel}`);
  mkdirSync(cacheDir, { recursive: true });
  const n = Math.round(seconds * SR);
  const mix = new Float32Array(n);
  active.forEach((z, zi) => {
    const pcm = samplePcm(sf, z, cacheDir);
    if (!pcm.data.length) return;
    const semis = ((key - z.root) * z.scaleTuning) / 100 + z.coarse + z.fine / 100;
    const ratio = 2 ** (semis / 12);
    // Source samples needed for `seconds` of output, with some margin for the resampler.
    const need = Math.ceil(seconds * pcm.rate * ratio) + 64;
    let src = pcm.data;
    if (pcm.loop && need > pcm.loop[1]) {
      const [ls, le] = pcm.loop, len = le - ls;
      const out = new Float32Array(need);
      out.set(src.subarray(0, le));
      for (let i = le; i < need; i++) out[i] = src[ls + ((i - le) % len)];
      src = out;
    } else if (src.length > need) src = src.subarray(0, need);
    const y = resample(src, pcm.rate, ratio, join(cacheDir, `zone-${process.pid}-${zi}.wav`), decode);
    lowpass(y, z.filterFc, z.filterQ);
    if (useEnv) envelope(y, z.env, key, Math.round(freeze * SR));
    const g = 10 ** (-(z.attenuation * ATTEN_FACTOR) / 200);
    for (let i = 0; i < Math.min(n, y.length); i++) mix[i] += y[i] * g;
  });
  return mix;
}

// ---------- definitions for scripts/sample-defs ----------
const SF_PATH = /^sf2:(\d+):(\d+):(\d+):(\d+)$/;
const sfFile = (ctx, file) => join(ctx.dir, file);

/**
 * `load` for virtual paths sf2:<bank>:<program>:<key>:<velocity>. `seconds(key, bank, program)` gives
 * the rendered length. With `loops` (a Map) the note is prepared for a sustain loop (prepareLoop) and
 * the loop end the build should use is stored under the key.
 */
export function sf2Load(file, seconds, loops = null) {
  return (path, ctx) => {
    const m = SF_PATH.exec(path);
    if (!m) throw new Error(`${path}: kein SF2-Pfad`);
    const [bank, program, key, vel] = m.slice(1).map(Number);
    const sf = readSf2(sfFile(ctx, file));
    const zones = presetZones(sf, bank, program);
    let x;
    if (loops) {
      const raw = renderNote(sf, zones, key, vel, LOOP.aMax + LOOP.lMax + 0.6, { ...ctx, freeze: LOOP.aMin });
      const r = prepareLoop(raw);
      loops.set(path, r);
      if (process.env.SF2_DEBUG) console.log(`    ${path}: Schleife ${(r.a / SR).toFixed(2)} s + ${(r.L / SR).toFixed(3)} s, Korrelation ${r.corr.toFixed(3)}`);
      x = r.x;
    } else x = renderNote(sf, zones, key, vel, seconds(key, bank, program), ctx);
    return Array.from({ length: ctx.channels }, () => x.slice());
  };
}

// Sustain loops. scripts/build-samples.mjs searches its loop with the end at maxLen and the start
// 1.2 s (±0.08 s) earlier, never longer. The loops in this SoundFont run 1 to 7 s and start late, so
// they would not fit. Instead a loop of 1.13 to 1.27 s is chosen here where the waveform matches
// best, crossfaded, and repeated past the end; maxLen then puts the build's loop on exactly this
// period, and its own crossfade joins identical material.
const LOOP = { aMin: 0.45, aMax: 1.5, lMin: 1.13, lMax: 1.27, N: 1024, xf: 0.2 };

function prepareLoop(raw) {
  // Start where the build would (3 % of the peak, minus 3 ms), so maxLen counts from the same point.
  let peak = 0;
  for (const v of raw) peak = Math.max(peak, Math.abs(v));
  let on = 0;
  while (on < raw.length && Math.abs(raw[on]) < peak * 0.03) on++;
  const x0 = raw.subarray(Math.max(0, on - Math.round(0.003 * SR)));
  const { N } = LOOP, xf = Math.round(LOOP.xf * SR);
  const aLo = Math.round(LOOP.aMin * SR) + xf, aHi = Math.min(Math.round(LOOP.aMax * SR), x0.length - Math.round(LOOP.lMax * SR) - 1);
  const lLo = Math.round(LOOP.lMin * SR), lHi = Math.round(LOOP.lMax * SR);
  if (aHi <= aLo) throw new Error('Note zu kurz für eine Schleife');
  // Correlation of the N samples before a and before b = a + L, as the build measures it.
  const corr = (a, b) => {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < N; i++) { const p = x0[a - N + i], q = x0[b - N + i]; ab += p * q; aa += p * p; bb += q * q; }
    return ab / Math.sqrt(aa * bb + 1e-20);
  };
  // Level in dB of the 50 ms before i: a loop across a swell would jump in level at its end.
  const sq = new Float64Array(x0.length + 1);
  for (let i = 0; i < x0.length; i++) sq[i + 1] = sq[i] + x0[i] * x0[i];
  const W = Math.round(0.05 * SR), lvl = (i) => 10 * Math.log10((sq[i] - sq[i - W]) / W + 1e-12);
  // Prefer a good match, then equal level at both ends, then an early start (smaller files).
  const score = (a, L) => corr(a, a + L) - 0.05 * Math.abs(lvl(a) - lvl(a + L)) - 0.06 * ((a - aLo) / SR);
  let best = { c: -Infinity, a: aLo, L: lLo };
  for (let a = aLo; a <= aHi; a += Math.round(0.01 * SR)) {
    for (let L = lLo; L <= lHi; L++) {
      const c = score(a, L);
      if (c > best.c) best = { c, a, L };
    }
  }
  // Refine the start around the coarse optimum.
  for (let a = Math.max(aLo, best.a - 220); a <= Math.min(aHi, best.a + 220); a++) {
    for (let L = Math.max(lLo, best.L - 40); L <= Math.min(lHi, best.L + 40); L++) {
      const c = score(a, L);
      if (c > best.c) best = { c, a, L };
    }
  }
  const { a, L } = best, b = a + L;
  // Loop [a, b): crossfade the last xf samples before b into those before a, then repeat.
  const loop = Float32Array.from(x0.subarray(a, b));
  for (let i = 0; i < xf; i++) {
    const t = i / xf;
    loop[L - xf + i] = x0[b - xf + i] * (1 - t) + x0[a - xf + i] * t;
  }
  // The loop repeats up to a fixed length, so any later loop end of another zone still lands on it.
  const end = b + Math.round(0.15 * SR);
  const out = new Float32Array(Math.round((LOOP.aMax + LOOP.lMax + 0.5) * SR) + xf);
  out.set(x0.subarray(0, a));
  for (let i = a; i < out.length; i++) out[i] = loop[(i - a) % L];
  return { x: out, end, a, L, corr: corr(a, b) };
}

/**
 * A melodic definition from one preset. One centre per sample of the preset (its root key, moved
 * into the zone's key range), rendered at each velocity in `vels` (soft to loud; these become the
 * layer ids). Other fields (step, range, maxLen, release, mode) pass through; sustained presets get
 * their maxLen from prepareLoop.
 */
export function sf2Melodic({ file, bank = 0, program, vels = [100], seconds, ...def }) {
  const loops = new Map();
  // Sustained: one loop end for every zone, the latest of all prepared loops. build-samples loads
  // every zone before it asks, and it may refile a zone by an octave after measuring the pitch, so
  // a lookup by key could hit the wrong zone.
  const loopEnd = () => {
    if (!loops.size) throw new Error(`${def.id}: maxLen vor dem Laden der Zonen abgefragt`);
    return (Math.max(...[...loops.values()].map((l) => l.end)) + 2 * 441) / SR;
  };
  return {
    ...def, layers: vels.map(String),
    ...(def.mode === 'sustain' ? { maxLen: loopEnd } : {}),
    pick: (files, ctx) => {
      if (!files.includes(file)) throw new Error(`${file} fehlt in der Quelle`);
      const sf = readSf2(sfFile(ctx, file));
      const zones = presetZones(sf, bank, program);
      const keys = new Set();
      for (const z of zones) {
        const p = z.scaleTuning === 0
          ? z.root
          : Math.round(z.root - (z.coarse * 100 + z.fine) / z.scaleTuning);
        keys.add(Math.max(z.key[0], Math.min(z.key[1], p)));
      }
      const [lo, hi] = def.range;
      return [...keys].filter((k) => k >= lo - 5 && k <= hi + 5).sort((a, b) => a - b).flatMap((k) => vels
        .filter((v) => zonesFor(zones, k, v).length)
        .map((v) => ({ path: `sf2:${bank}:${program}:${k}:${v}`, midi: k, layer: String(v), rr: '1' })));
    },
    load: def.mode === 'sustain' ? sf2Load(file, null, loops) : sf2Load(file, seconds ?? ((k) => def.maxLen(k) + 0.5)),
  };
}

/**
 * A drum definition from a percussion preset (bank 128). `pads` maps pad ids to GM keys:
 * { kick: 36 } or { kick: { key: 36, maxLen: 1 } }; a pad may name its own `bank` and `program`
 * (e.g. a melodic GM effect preset at its root key). Each pad gets one layer per velocity in `vels`
 * whose zones differ; when every velocity plays the same samples, a single layer is kept.
 */
export function sf2Drums({ file, bank = 128, program, vels = [70, 120], pads, maxLen = 1.5, ...def }) {
  const list = Object.entries(pads).map(([id, p]) => ({ id, bank, program, maxLen, ...(typeof p === 'number' ? { key: p } : p) }));
  const pathOf = (p, v) => `sf2:${p.bank}:${p.program}:${p.key}:${v}`;
  return {
    ...def, mode: 'drums',
    pads: list.map((p) => ({ id: p.id, maxLen: p.maxLen, hits: [] })),
    // preparePads gets no ctx, so the SoundFont is found where build-samples.mjs keeps URL downloads.
    preparePads: (_, files) => {
      if (!files.includes(file)) throw new Error(`${file} fehlt in der Quelle`);
      const sf = readSf2(join(downloadDir(def.lib), file));
      const sig = (zs) => zs.map((z) => `${z.sample.name}|${z.attenuation}|${z.filterFc}`).join(',');
      return list.map((p) => {
        const zones = presetZones(sf, p.bank, p.program);
        const hits = [];
        let prev = null;
        for (const v of vels) {
          const zs = zonesFor(zones, p.key, v);
          if (!zs.length || sig(zs) === prev) continue;
          prev = sig(zs);
          hits.push({ files: [[pathOf(p, v), 1]], layer: hits.length, rr: 0 });
        }
        if (!hits.length) throw new Error(`Pad ${p.id}: Taste ${p.key} ist im Preset ${p.bank}:${p.program} leer`);
        // Without velocity layers in the SoundFont the loudest velocity is the only layer.
        if (hits.length === 1) hits[0].files = [[pathOf(p, vels[vels.length - 1]), 1]];
        return { id: p.id, maxLen: p.maxLen, hits };
      });
    },
    load: sf2Load(file, (k, b, pr) => (list.find((p) => p.key === k && p.bank === b && p.program === pr)?.maxLen ?? maxLen) + 0.3),
  };
}

// Same place as openUrl() in scripts/build-samples.mjs.
const downloadDir = (libId) => join(process.env.SAMPLES_CACHE || join(tmpdir(), 'si-sample-sources'), `url__${libId}`, 'download');
