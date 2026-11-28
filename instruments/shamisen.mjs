import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { seedInt, decimate } from './synth/dsp.mjs';
import { applyBody } from './strings-plucked/body.mjs';
import { num, pick, design, edges, OnePole } from './electric-guitar/dsp.mjs';
import { lossDesign } from './koto/varloop.mjs';
import { runSitarString } from './sitar/string.mjs';

const OS = 4, FS = SR * OS;
// Explicit segment at the nut where the first string can touch the sawari, about 2 cm of string.
const K = 16;
// The open first string, and the tunings of the other two relative to it.
const ICHI = 50;
const TUNINGS = { honchoshi: [0, 5, 12], niagari: [0, 7, 12], sansagari: [0, 5, 10] };
// Vibrating length of the open strings (tsugaru neck) and the highest stopped note above the open string.
const SCALE = 0.82;
const MAX_STOP = 24;
// Peak of the radiated bachi hit on the skin per unit of the preset's skin level.
const SKIN_PEAK = 0.3;
const OUT_GAIN = 44;
const SYM = 0.05;
// Share of the sawari contact push in the bridge force (see docs/shamisen.md).
const CONTACT = 0.3;

const PRESETS = {
  // Heavy bachi swung hard: it plucks the string and slaps the skin right after.
  tsugaru: { from: 0.1, width: 0.006, skin: 1, delay: 0.0012, t60: [2.2, 1.0, 0.32, 0.2], fh: 4500, out: 0.692 },
  // Thin-necked shamisen of the kabuki theatre: lighter bachi, the skin only ticks.
  nagauta: { from: 0.085, width: 0.004, skin: 0.35, delay: 0.0009, t60: [2.0, 0.9, 0.3, 0.18], fh: 5000, out: 0.754 },
  // Upstroke with the tip of the bachi from below: narrow contact, no skin hit.
  sukui: { from: 0.09, width: 0.003, skin: 0, delay: 0, t60: [2.0, 0.9, 0.3, 0.18], fh: 4500, out: 0.808 },
  // Left-hand pluck far from the bridge with the fingertip.
  hajiki: { from: 0.32, width: 0.012, skin: 0, delay: 0, t60: [1.8, 0.8, 0.22, 0.15], fh: 3500, out: 0.737 },
};

export const meta = {
  name: 'Shamisen', range: [ICHI, ICHI + 10 + MAX_STOP], presets: Object.keys(PRESETS), tunings: Object.keys(TUNINGS),
};

const W = 'shamisen.render';

function interp(f, f1, v1, f2, v2) {
  const t = Math.min(1.4, Math.max(-0.3, Math.log(f / f1) / Math.log(f2 / f1)));
  return Math.exp(Math.log(v1) + t * (Math.log(v2) - Math.log(v1)));
}

// Square skin fixed at the frame: f_mn = f11 sqrt((m^2 + n^2) / 2), mode shape sin(m pi x) sin(n pi y).
// The bridge foot sits at (xb, yb). Odd-odd modes move a net volume of air, the others mostly cancel.
function skinModes({ f11, q, xb, yb, fMax }) {
  const list = [];
  for (let m = 1; m <= 14; m++) {
    for (let n = 1; n <= 14; n++) {
      const f = f11 * Math.sqrt((m * m + n * n) / 2);
      if (f > fMax) continue;
      const shape = Math.sin(m * Math.PI * xb) * Math.sin(n * Math.PI * yb);
      if (Math.abs(shape) < 1e-3) continue;
      const rad = (m % 2 && n % 2 ? 1 : 0.35) / Math.sqrt(m * n);
      list.push([f, q * (1 + 0.04 * (m + n)), shape * rad]);
    }
  }
  return list;
}

// Front skin stretched very tight over a square wooden frame about 20 cm wide, the bridge near the
// lower edge; the air between front and back skin adds a low mode.
const BODY = [...skinModes({ f11: 380, q: 14, xb: 0.5, yb: 0.17, fMax: 7000 }), [205, 5, 0.5]];

// Displacement waves for a string pulled to a triangle at beta from the termination and let go,
// smoothed over the contact width (samples).
function pluckWaves(P, beta, width) {
  const n = Math.max(8, Math.round(P)), e = new Float64Array(n);
  const tri = (x) => (x < beta ? x / beta : (1 - x) / (1 - beta));
  for (let i = 0; i < n; i++) {
    const u = 2 * (i + 0.5) / n;
    e[i] = u < 1 ? 0.5 * tri(u) : -0.5 * tri(2 - u);
  }
  const W2 = Math.max(1, Math.round(width)), ker = new Float64Array(W2), out = new Float64Array(n + W2);
  let ks = 0;
  for (let k = 0; k < W2; k++) { ker[k] = Math.sin(Math.PI * (k + 0.5) / W2) ** 2; ks += ker[k]; }
  for (let i = 0; i < n; i++) for (let k = 0; k < W2; k++) out[i + k] += e[i] * ker[k] / ks;
  return out;
}

function radiate(x) {
  const y = applyBody(x, BODY, 0.3);
  design('hp', 90, 0.8).run(y);
  // A small, tight skin radiates like a piston: pressure rises with frequency up to its first modes.
  const tilt = new OnePole(650);
  for (let i = 0; i < y.length; i++) y[i] = tilt.hp(y[i]);
  design('lp', 9500, 0.7).run(y);
  return y;
}

export function render({
  midi = 62, velocity = 0.8, duration = 1.5, seed = 1, preset = 'tsugaru', tuning = 'honchoshi', sawari, string,
  suri, suriTime,
} = {}) {
  preset = pick(W, 'preset', preset, 'tsugaru', meta.presets);
  tuning = pick(W, 'tuning', tuning, 'honchoshi', meta.tunings);
  const P = PRESETS[preset];
  midi = num(W, 'midi', midi, 62, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1.5, 0, 30);
  const sd = num(W, 'seed', seed, 1, -1e15, 1e15);
  const saw = num(W, 'sawari', sawari, 0.6, 0, 1);
  const slide = num(W, 'suri', suri, 0, -5, 5);
  const slideTime = num(W, 'suriTime', suriTime, 0.12, 0.01, 2);
  const open = TUNINGS[tuning].map((s) => ICHI + s);
  if (string !== undefined && string !== null && !(Number.isInteger(string) && string >= 0 && string <= 2)) {
    throw new Error(`${W}: string must be 0, 1 or 2, got ${String(string)}`);
  }
  let s = string ?? -1;
  if (s < 0) { s = 0; for (let i = 0; i < 3; i++) if (open[i] <= midi && midi - open[i] <= MAX_STOP) s = i; }
  if (midi < open[s] || midi - open[s] > MAX_STOP) throw new Error(`${W}: midi ${midi} is not playable on string ${s}`);
  const r = rng((Math.imul(seedInt(sd) ^ 0x5bd1e995, 2654435761) + Math.round(midi * 64) * 69069 + 17) >>> 0 || 1);

  const f0 = midiToHz(midi) * 2 ** ((r() - 0.5) * 1.6 / 1200);
  const fOpen = midiToHz(open[s]);
  const L = SCALE * fOpen / f0;
  const Pn = FS / f0;
  const beta = Math.min(0.45, P.from * (0.85 + 0.3 * r()) / L);
  const n = Math.round((duration + 0.35) * FS);
  const isOpen = Math.abs(midi - open[s]) < 1e-9;

  let ratio = null;
  if (slide !== 0) {
    ratio = new Float64Array(n);
    const m = Math.max(1, Math.round(slideTime * FS));
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / m);
      ratio[i] = 2 ** (slide * (0.5 + 0.5 * Math.cos(Math.PI * k)) / 12);
    }
  }

  // Same force on every string: the excursion shrinks with the stopped length and near the end.
  const amp = 0.8 * v ** 1.28 * (midiToHz(ICHI) / f0) * beta * (1 - beta) / (0.1 * 0.9);
  const c = 2 * L * f0;
  const excite = pluckWaves(Pn, beta, P.width * (1 + 0.8 * (1 - v)) / c * FS);
  const velCut = Math.min(8800, f0 * (1.08 + 14 * v ** 2.7));
  design('lp', velCut, 0.7, 0, FS).run(excite);
  for (let i = 0; i < excite.length; i++) excite[i] *= amp;

  const damp = new Float64Array(n).fill(1);
  const d0 = Math.round(duration * FS), dr = Math.round(0.04 * FS), dEnd = 10 ** (-3 / (0.15 * f0));
  for (let i = Math.max(0, d0); i < n; i++) damp[i] = 1 - Math.min(1, (i - d0) / dr) * (1 - dEnd);

  // Only the open first string lies on the sawari; a stopped string ends at the finger.
  const curve = saw > 0 ? 4e-6 * 2 ** (6 * (0.6 - saw)) : 1e9;
  const jitter = 0.92 + 0.16 * r();
  const [l1, l2, h1, h2] = P.t60;
  const loss = lossDesign({ f0, t60lo: interp(f0, 147, l1, 600, l2) * jitter, t60hi: interp(f0, 147, h1, 600, h2) * jitter, fh: P.fh, fs: FS });
  const main = runSitarString({
    fs: FS, f0, ratio, loss, excite, length: n, damp, K, curve: s === 0 && isOpen ? curve : 1e9, stiff: 1,
  });
  const chp = design('hp', 300, 0.7, 0, FS);
  const force = new Float64Array(n);
  for (let i = 0; i < n; i++) force[i] = 6 * main.slope[i] + CONTACT * chp.step(main.contact[i]);

  // Played on the second or third string, the open first string is driven through the bridge. It
  // answers notes that share its partials, and on the sawari it buzzes.
  if (s !== 0) {
    const fi = midiToHz(ICHI);
    const li = lossDesign({ f0: fi, t60lo: l1, t60hi: h1, fh: P.fh, fs: FS });
    const drive = new Float64Array(n);
    for (let i = 0; i < n; i++) drive[i] = SYM * main.slope[i];
    const sym = runSitarString({ fs: FS, f0: fi, loss: li, excite: drive, length: n, damp, K, curve, stiff: 1 });
    const shp = design('hp', 300, 0.7, 0, FS);
    for (let i = 0; i < n; i++) force[i] += 6 * sym.slope[i] + CONTACT * shp.step(sym.contact[i]);
  }

  const y = radiate(decimate(force, OS));
  for (let i = 0; i < y.length; i++) y[i] *= OUT_GAIN;
  // The bachi lands on the skin just after it leaves the string: a short half-sine of force at the
  // bridge end of the skin, radiated through the same skin and scaled to a fixed peak.
  if (P.skin > 0) {
    const len = Math.min(y.length, Math.round(0.25 * SR));
    const hit = new Float64Array(len), at = Math.round(P.delay * SR), w = Math.max(2, Math.round((0.0008 + 0.0008 * (1 - v)) * SR));
    for (let i = 0; i < w && at + i < len; i++) hit[at + i] = Math.sin(Math.PI * (i + 0.5) / w);
    const sk = radiate(hit);
    let pk = 1e-12;
    for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(sk[i]));
    const gs = P.skin * SKIN_PEAK * v ** 1.5 / pk;
    for (let i = 0; i < len; i++) y[i] += gs * sk[i];
  }
  for (let i = 0; i < y.length; i++) {
    const sOut = y[i] * P.out;
    y[i] = Math.abs(sOut) > 0.85 ? Math.sign(sOut) * (0.85 + 0.1 * Math.tanh((Math.abs(sOut) - 0.85) / 0.1)) : sOut;
  }
  return edges(y, 0.0005, 0.02);
}
