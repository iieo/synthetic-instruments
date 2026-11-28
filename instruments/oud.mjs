import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { seedInt, decimate } from './synth/dsp.mjs';
import { pluckExcitation } from './strings-plucked/string.mjs';
import { bodyModes, applyBody } from './strings-plucked/body.mjs';
import { num, pick, design, edges, OnePole } from './electric-guitar/dsp.mjs';
import { lossDesign, runVarLoop } from './koto/varloop.mjs';

const OS = 2, FS = SR * OS;
// Arabic tuning, low to high: a single C2 and five double courses F2 A2 D3 G3 C4.
const OPEN = [36, 41, 45, 50, 55, 60];
const SCALE = 0.61;
// The neck has no frets; above the joint to the body the hand reaches about this far.
const MAX_STOP = 17;
const OUT_GAIN = 1.28;

// Scale steps sounded a quarter tone low, as semitones above the key of the tonic. On a keyboard the
// key for E plays E half-flat in rast on C, and so on.
const MAQAMS = {
  none: { tonic: 60, low: [] },
  rast: { tonic: 60, low: [4, 11] },
  bayati: { tonic: 62, low: [2] },
  saba: { tonic: 62, low: [2] },
  sikah: { tonic: 64, low: [0, 7] },
};

const PRESETS = {
  // Risha, the long flexible plectrum, a hand's width in front of the bridge.
  risha: { from: 0.1, contact: 0.0025, click: 0.3, noise: 0.04, decay: 1, high: 1, fh: 3500, out: 0.779 },
  // Further up over the roses, the risha held flatter: rounder, fewer high partials.
  warm: { from: 0.17, contact: 0.005, click: 0.12, noise: 0.02, decay: 1, high: 0.8, fh: 3000, out: 0.801 },
  // Edge of the hand resting on the strings at the bridge.
  muted: { from: 0.1, contact: 0.003, click: 0.25, noise: 0.03, decay: 0.25, high: 0.8, fh: 1500, lp: 2600, out: 0.93 },
};

export const meta = {
  name: 'Oud', range: [OPEN[0], OPEN[5] + MAX_STOP], presets: Object.keys(PRESETS), maqams: Object.keys(MAQAMS),
};

const W = 'oud.render';

function interp(f, f1, v1, f2, v2) {
  const t = Math.min(1.4, Math.max(-0.3, Math.log(f / f1) / Math.log(f2 / f1)));
  return Math.exp(Math.log(v1) + t * (Math.log(v2) - Math.log(v1)));
}

// Deep bowl of staves under a thin spruce top with three roses: a low air mode, top modes closely
// spaced above it and a dense set of weaker ones.
const BODY = bodyModes({
  modes: [[98, 7, 1.0], [165, 9, 0.8], [235, 11, 0.9], [320, 13, 0.7], [430, 15, 0.6], [560, 17, 0.45], [720, 18, 0.35], [920, 20, 0.3]],
  dense: { seed: 57, from: 1000, to: 5500, spacing: 0.06, q: 22, gain: 0.12 },
});

// Quarter-tone offset in semitones of a key in the chosen maqam.
export function maqamOffset(midi, maqam, tonic) {
  const M = MAQAMS[maqam];
  const pc = (((Math.round(midi) - Math.round(tonic)) % 12) + 12) % 12;
  return M.low.includes(pc) ? -0.5 : 0;
}

export function render({
  midi = 57, velocity = 0.8, duration = 1.5, seed = 1, preset = 'risha', maqam = 'none', tonic, cents,
  course, slide, slideTime, vibrato,
} = {}) {
  preset = pick(W, 'preset', preset, 'risha', meta.presets);
  maqam = pick(W, 'maqam', maqam, 'none', meta.maqams);
  const P = PRESETS[preset];
  midi = num(W, 'midi', midi, 57, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1.5, 0, 30);
  const sd = num(W, 'seed', seed, 1, -1e15, 1e15);
  const ton = num(W, 'tonic', tonic, MAQAMS[maqam].tonic, 0, 127);
  const ct = num(W, 'cents', cents, 0, -100, 100);
  const sl = num(W, 'slide', slide, 0, -7, 7);
  const slT = num(W, 'slideTime', slideTime, 0.15, 0.01, 3);
  const vib = num(W, 'vibrato', vibrato, 0, 0, 50);
  if (course !== undefined && course !== null && !(Number.isInteger(course) && course >= 0 && course <= 5)) {
    throw new Error(`${W}: course must be an integer from 0 to 5, got ${String(course)}`);
  }
  let s = course ?? -1;
  if (s < 0) { s = 0; for (let i = 0; i < OPEN.length; i++) if (OPEN[i] <= midi) s = i; }
  if (midi < OPEN[s] || midi - OPEN[s] > MAX_STOP) throw new Error(`${W}: midi ${midi} is not playable on course ${s}`);
  const r = rng((Math.imul(seedInt(sd) ^ 0x7f4a7c15, 2654435761) + Math.round(midi * 64) * 69069 + 23) >>> 0 || 1);

  const pitch = midi + maqamOffset(midi, maqam, ton) + ct / 100;
  const f0 = midiToHz(pitch) * 2 ** ((r() - 0.5) * 1.2 / 1200);
  const L = SCALE * midiToHz(OPEN[s]) / f0;
  const stopped = pitch - OPEN[s] > 0.05;
  const beta = Math.min(0.45, P.from * (0.85 + 0.3 * r()) / L);
  const n = Math.round((duration + 0.3) * FS);

  // Slide into the note along the bare fingerboard, then vibrato from the stopping finger.
  let ratio = null;
  if (sl !== 0 || vib > 0) {
    ratio = new Float64Array(n);
    const m = Math.max(1, Math.round(slT * FS)), ph = 2 * Math.PI * r(), rate = 5.2 + 0.8 * r();
    for (let i = 0; i < n; i++) {
      const t = i / FS, k = Math.min(1, i / m);
      const ramp = Math.min(1, Math.max(0, (t - 0.25) / 0.4));
      const semis = sl * (0.5 + 0.5 * Math.cos(Math.PI * k)) + vib / 100 * ramp * Math.sin(2 * Math.PI * rate * t + ph);
      ratio[i] = 2 ** (semis / 12);
    }
  }

  // Flesh of the fingertip on the bare neck damps a stopped string more than the nut damps an open one.
  const jitter = 0.92 + 0.16 * r();
  const lo = interp(f0, 65, 5.0, 520, 2.4) * P.decay * jitter * (stopped ? 0.85 : 1);
  const hi = interp(f0, 65, 0.5, 520, 0.35) * P.decay * P.high * jitter * (stopped ? 0.7 : 1);

  const damp = new Float64Array(n).fill(1);
  const d0 = Math.round(duration * FS), dr = Math.round(0.04 * FS), dEnd = 10 ** (-3 / (0.15 * f0));
  for (let i = Math.max(0, d0); i < n; i++) damp[i] = 1 - Math.min(1, (i - d0) / dr) * (1 - dEnd);

  const c = 2 * L * f0;
  const widthSec = P.contact * (1 + (1 - v)) * (0.85 + 0.3 * r()) / c;
  const amp = v ** 1.3;
  // The course: two strings a cent or so apart, the risha reaching the second a moment later.
  const pair = s === 0 ? [[0, 1, 0]] : [[-0.5, 1, 0], [0.5, 0.8 + 0.2 * r(), Math.round((0.0004 + 0.0012 * r()) * FS)]];
  const spread = 0.4 + 0.8 * r();
  const sum = new Float64Array(n);
  for (const [dc, g, delay] of pair) {
    const f = f0 * 2 ** (dc * spread / 1200);
    const ex = pluckExcitation({ f0: f / OS, beta, widthSec: widthSec * OS, noise: P.noise * v ** 1.3, noiseSec: 0.003 * OS, rand: r });
    const velCut = Math.min(P.lp ?? 7800, f * (1.08 + 14 * v ** 2.7));
    design('lp', velCut, 0.7, 0, FS).run(ex);
    const excite = new Float64Array(ex.length + delay);
    for (let i = 0; i < ex.length; i++) excite[i + delay] = ex[i] * amp * g;
    const loss = lossDesign({ f0: f, t60lo: lo, t60hi: hi, fh: P.fh, fs: FS });
    const y = runVarLoop({ fs: FS, f0: f, ratio, loss, excite, length: n, damp });
    for (let i = 0; i < n; i++) sum[i] += y[i];
  }
  let y = decimate(sum, OS);

  // The risha ticking off the strings.
  if (P.click > 0) {
    const bp = design('bp', 2600 + 1000 * r(), 1.3), m = Math.round(0.003 * SR);
    for (let i = 0; i < m; i++) y[i] += P.click * v ** 1.5 * bp.step(r() * 2 - 1) * Math.sin(Math.PI * i / m) ** 2;
  }
  y = applyBody(y, BODY, 0.45);
  design('hp', 55, 0.8).run(y);
  // The large top radiates with rising efficiency up to its first modes.
  const tilt = new OnePole(300);
  for (let i = 0; i < y.length; i++) y[i] = tilt.hp(y[i]);
  if (P.lp) design('lp', P.lp, 0.7).run(y);
  design('lp', 8000, 0.7).run(y);
  const g = OUT_GAIN * P.out;
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return edges(y, 0.0005, 0.02);
}
