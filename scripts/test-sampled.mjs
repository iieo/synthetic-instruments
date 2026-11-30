// Renders every recorded instrument (instruments/sampled) and checks the output:
// finite samples, no clipping, a sensible level and, for pitched instruments, the pitch.
// Run: node scripts/test-sampled.mjs [id ...]   (or SAMPLED_IDS=id,id; default all)
import { readdirSync } from 'node:fs';
import { SR } from '../lib/audio.mjs';
import { CATALOG } from '../ui/catalog.mjs';
import DEFS from './sample-defs/index.mjs';

const all = readdirSync(new URL('../instruments/sampled/maps/', import.meta.url)).map((f) => f.replace(/\.mjs$/, '')).sort();
const only = [...process.argv.slice(2), ...(process.env.SAMPLED_IDS || '').split(/[\s,]+/)].filter(Boolean);
for (const id of only) if (!all.includes(id)) { console.error(`${id}: keine Zonenkarte in instruments/sampled/maps`); process.exit(2); }
const ids = only.length ? all.filter((id) => only.includes(id)) : all;
const modeOf = new Map(DEFS.map((d) => [d.id, d.mode]));
const defOf = new Map(DEFS.map((d) => [d.id, d]));
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const db = (x) => 20 * Math.log10(x + 1e-12);
let failures = 0;
const fail = (msg) => { failures++; console.log(`  FEHLER ${msg}`); };

function mono(out) {
  const ch = Array.isArray(out) && !ArrayBuffer.isView(out) ? out : [out];
  const x = new Float64Array(Math.min(...ch.map((c) => c.length)));
  for (const c of ch) for (let i = 0; i < x.length; i++) x[i] += c[i] / ch.length;
  return { ch, x };
}

function levels(ch) {
  let peak = 0, bad = 0;
  for (const c of ch) for (let i = 0; i < c.length; i++) { if (!Number.isFinite(c[i])) bad++; else peak = Math.max(peak, Math.abs(c[i])); }
  return { peak, bad };
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

// Magnitude spectrum of 0.34 s from 60 ms after the onset, Hann window, zero-padded to 0.73 Hz bins.
function spectrum(x, from) {
  const N = 65536, W = 16384, a = Math.round(from * SR);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < W && a + i < x.length; i++) re[i] = x[a + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W));
  fft(re, im);
  const mag = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
  return { mag, bin: SR / N };
}

// Strongest bin within ±rel of frequency f, with parabolic interpolation.
function peakAt({ mag, bin }, f, rel) {
  const lo = Math.max(1, Math.floor((f * (1 - rel)) / bin)), hi = Math.min(mag.length - 2, Math.ceil((f * (1 + rel)) / bin));
  let k = lo;
  for (let i = lo; i <= hi; i++) if (mag[i] > mag[k]) k = i;
  const d = mag[k - 1] - 2 * mag[k] + mag[k + 1];
  return { f: (k + (d < 0 ? (0.5 * (mag[k - 1] - mag[k + 1])) / d : 0)) * bin, m: mag[k] };
}

// Fundamental near `f` (within half an octave) by harmonic summation, refined on the lowest
// strong harmonic. octaveUp: the odd harmonics are missing, so the note sounds an octave higher.
function pitchNear(x, f, from) {
  const sp = spectrum(x, from);
  const H = 6;
  let best = f, bs = -1;
  for (let c = -600; c <= 600; c += 5) {
    const g = f * 2 ** (c / 1200);
    let s = 0;
    for (let k = 1; k <= H && k * g < SR / 2.2; k++) s += peakAt(sp, k * g, 0.012).m / Math.sqrt(k);
    if (s > bs) { bs = s; best = g; }
  }
  const hs = [];
  for (let k = 1; k <= 4 && k * best < SR / 2.2; k++) hs.push({ k, ...peakAt(sp, k * best, 0.02) });
  const top = Math.max(...hs.map((h) => h.m));
  const h = hs.find((p) => p.m >= 0.3 * top);
  let odd = 0, even = 0;
  for (let k = 1; k <= 6 && k * best < SR / 2.2; k++) (k % 2 ? (odd += peakAt(sp, k * best, 0.012).m) : (even += peakAt(sp, k * best, 0.012).m));
  return { f: h.f / h.k, octaveUp: even > 0 && odd < even * 0.05 };
}

for (const id of ids) {
  const mod = await import(`../instruments/${id}.mjs`);
  const cat = CATALOG[id] || {};
  const map = (await import(`../instruments/sampled/maps/${id}.mjs`)).default;
  const sustained = (modeOf.get(id) ?? (map.zones.some((z) => z.le) ? 'sustain' : 'decay')) === 'sustain';
  const t0 = Date.now();
  const notes = [];
  if (mod.meta.voices) {
    for (const voice of mod.meta.voices) for (const velocity of [0.3, 0.9]) for (const seed of [1, 2, 3]) notes.push({ voice, velocity, seed });
  } else {
    const [lo, hi] = mod.meta.range;
    const picks = [...new Set([lo, lo + Math.round((hi - lo) / 4), Math.round((lo + hi) / 2), lo + Math.round((3 * (hi - lo)) / 4), hi])];
    for (const midi of picks) for (const velocity of [0.3, 0.9]) notes.push({ midi, velocity, duration: 1, seed: 1 });
  }
  // Sustained instruments hold a long note at a steady level through their loop.
  if (!mod.meta.voices && sustained) {
    const { x } = mono(await mod.render({ midi: Math.round((mod.meta.range[0] + mod.meta.range[1]) / 2), velocity: 0.8, duration: 6, seed: 1 }));
    const r = (t) => Math.sqrt(x.subarray(Math.round(t * SR), Math.round((t + 0.5) * SR)).reduce((s, v) => s + v * v, 0) / (0.5 * SR));
    if (x.length < 6 * SR) fail(`${id}: Haltenote nur ${(x.length / SR).toFixed(2)} s statt 6 s`);
    else if (r(5) < 0.4 * r(1)) fail(`${id}: Haltenote fällt von ${r(1).toFixed(3)} auf ${r(5).toFixed(3)} RMS`);
  }
  let maxPeak = 0, minPeak = Infinity, pitchErr = 0;
  const loud = [];
  for (const args of notes) {
    const out = await mod.render(args);
    const { ch, x } = mono(out);
    const what = args.voice ?? `midi ${args.midi}`;
    const { peak, bad } = levels(ch);
    if (bad) fail(`${id} ${what}: ${bad} ungültige Samplewerte`);
    if (peak >= 1) fail(`${id} ${what} v${args.velocity}: Clipping (Spitze ${peak.toFixed(3)})`);
    if (args.velocity === 0.9) { maxPeak = Math.max(maxPeak, peak); minPeak = Math.min(minPeak, peak); loud.push(peak); }
    if (peak < 10 ** (-50 / 20)) fail(`${id} ${what} v${args.velocity}: zu leise (${db(peak).toFixed(1)} dBFS)`);
    // Drum pads may be very short hits (a click, a tick); melodic zones must hold for a while.
    if (x.length < (args.voice ? 0.02 : 0.05) * SR) fail(`${id} ${what}: nur ${x.length} Samples`);
    // Noise textures have no pitch to check.
    if (args.midi != null && args.velocity === 0.9 && id !== 'vcsl-timpani' && !defOf.get(id)?.unpitched) {
      // Organ pipes and winds speak sharp for a moment: sustained instruments are measured on the steady tone.
      const p = pitchNear(x, hz(args.midi), sustained ? 0.3 : 0.06);
      if (!p) { fail(`${id} ${what}: zu kurz für die Tonhöhenprüfung`); continue; }
      const cents = 1200 * Math.log2(p.f / hz(args.midi));
      pitchErr = Math.max(pitchErr, Math.abs(cents));
      // The lowest piano strings are strongly inharmonic: their partials sit visibly off the series.
      const tol = args.midi < 28 ? 60 : 40;
      if (Math.abs(cents) > tol) fail(`${id} ${what}: Tonhöhe ${p.f.toFixed(1)} Hz statt ${hz(args.midi).toFixed(1)} Hz (${cents.toFixed(0)} Cent)`);
      if (p.octaveUp) fail(`${id} ${what}: klingt eine Oktave zu hoch`);
    }
  }
  const spread = db(maxPeak) - db(minPeak);
  if (spread > 14) fail(`${id}: Pegel über den Tonumfang streut um ${spread.toFixed(1)} dB`);
  console.log(`${id.padEnd(18)} ${String(notes.length).padStart(3)} Noten, Spitze laut ${db(minPeak).toFixed(1)} bis ${db(maxPeak).toFixed(1)} dBFS`
    + `${mod.meta.voices ? '' : defOf.get(id)?.unpitched ? ', ohne Tonhöhe (Textur)' : `, Tonhöhe max. ${pitchErr.toFixed(1)} Cent${id === 'vcsl-timpani' ? ' (Pauke: nicht geprüft)' : ''}`}, ${cat.library ? cat.library : 'ohne Bibliothek!'}, ${Date.now() - t0} ms`);
  if (!cat.library) fail(`${id}: Katalogeintrag ohne library`);
}

console.log(failures ? `\n${failures} Fehler` : `\nAlle ${ids.length} aufgenommenen Instrumente in Ordnung.`);
process.exit(failures ? 1 : 0);
