import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { seedInt } from './synth/dsp.mjs';
import { pluckExcitation, renderTwoPolarisations } from './strings-plucked/string.mjs';
import { bodyModes, applyBody } from './strings-plucked/body.mjs';
import { num, pick, design, edges, OnePole } from './electric-guitar/dsp.mjs';

// Prima balalaika: two nylon strings in unison on E4 and a steel string on A4, 435 mm scale.
const E = 64, A = 69;
const SCALE = 0.435;
const MAX_FRET = 24;
const OUT_GAIN = 1.85;

const PRESETS = {
  // Brenchanie: the index finger strikes down with the nail close to the bridge.
  strike: { from: 0.05, contact: 0.0015, nail: 0.35, tremolo: false, out: 0.903 },
  // Drobj: the index finger flicks down and up across the strings many times a second.
  tremolo: { from: 0.06, contact: 0.0018, nail: 0.25, tremolo: true, out: 0.617 },
  // Pizzicato with the fleshy fingertip over the soundhole.
  pizzicato: { from: 0.14, contact: 0.008, nail: 0, tremolo: false, out: 0.612 },
};

export const meta = { name: 'Balalaika', range: [E, A + MAX_FRET], presets: Object.keys(PRESETS) };

const W = 'balalaika.render';

function interp(f, f1, v1, f2, v2) {
  const t = Math.min(1.4, Math.max(-0.3, Math.log(f / f1) / Math.log(f2 / f1)));
  return Math.exp(Math.log(v1) + t * (Math.log(v2) - Math.log(v1)));
}

// Small triangular body of thin spruce over a shallow back: high air mode, stiff top.
const BODY = bodyModes({
  modes: [[275, 8, 0.9], [430, 12, 1.0], [575, 14, 0.8], [740, 16, 0.6], [960, 18, 0.5], [1260, 20, 0.4], [1600, 22, 0.3]],
  dense: { seed: 77, from: 1750, to: 7500, spacing: 0.06, q: 24, gain: 0.13 },
});

// Stroke times for the tremolo: alternating down and up, the up strokes a little weaker, with small
// irregularities in timing and force.
function strokes(duration, rate, tremolo, r) {
  if (!tremolo) return [[0, 1, 1]];
  const list = [];
  let t = 0, k = 0;
  while (t < Math.max(duration, 1e-3) - 0.02) {
    const down = k % 2 === 0;
    list.push([t, down ? 1 : -1, (down ? 1 : 0.78) * (0.88 + 0.24 * r())]);
    t += (1 / rate) * (0.92 + 0.16 * r());
    k++;
  }
  return list;
}

export function render({
  midi = 69, velocity = 0.8, duration = 1, seed = 1, preset = 'strike', rate, string,
} = {}) {
  preset = pick(W, 'preset', preset, 'strike', meta.presets);
  const P = PRESETS[preset];
  midi = num(W, 'midi', midi, 69, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1, 0, 30);
  const sd = num(W, 'seed', seed, 1, -1e15, 1e15);
  const tremRate = num(W, 'rate', rate, 11, 5, 16);
  if (string !== undefined && string !== null && string !== 'e' && string !== 'a') {
    throw new Error(`${W}: string must be 'e' or 'a', got ${String(string)}`);
  }
  const onA = string === 'a' || (string == null && midi >= A);
  const open = onA ? A : E;
  if (midi < open || midi - open > MAX_FRET) throw new Error(`${W}: midi ${midi} is not playable on the ${onA ? 'a' : 'e'} string`);
  const r = rng((Math.imul(seedInt(sd) ^ 0x3c6ef372, 2654435761) + Math.round(midi * 64) * 69069 + 31) >>> 0 || 1);

  const f0 = midiToHz(midi) * 2 ** ((r() - 0.5) * 1.6 / 1200);
  const fret = midi - open;
  const L = SCALE * 2 ** (-fret / 12);
  const beta = Math.min(0.45, P.from * (0.85 + 0.3 * r()) / L);
  const tail = P.tremolo ? 0.25 : 0.3;
  const length = Math.round((duration + tail) * SR);
  const c = 2 * L * f0;

  // The steel A string is stiff and rings brighter than the nylon E strings.
  const B = onA ? 1.2e-4 * 2 ** (2 * fret / 12) : 1.5e-5 * 2 ** (2 * fret / 12);
  const jitter = 0.92 + 0.16 * r();
  const t60lo = (onA ? interp(f0, 440, 1.9, 1760, 0.9) : interp(f0, 330, 1.3, 1320, 0.7)) * jitter;
  const t60hi = (onA ? interp(f0, 440, 0.35, 1760, 0.25) : interp(f0, 330, 0.18, 1320, 0.14)) * jitter;
  const fh = onA ? 5500 : 3500;

  // Each stroke adds a pluck into the running string. The finger catches the string first, which
  // takes most of the old vibration out over about one period.
  const list = strokes(duration, tremRate, P.tremolo, r);
  const excite = new Float64Array(length);
  const damp = new Float64Array(length).fill(1);
  const Pn = SR / f0;
  for (const [t, dir, g] of list) {
    const at = Math.round(t * SR);
    const vb = v * g;
    const bb = Math.min(0.45, beta * (dir > 0 ? 1 : 1.15));
    const widthSec = P.contact * (1 + (1 - vb)) * (0.85 + 0.3 * r()) / c + 0.00002;
    const ex = pluckExcitation({ f0, beta: bb, widthSec, noise: 0.06 * vb ** 1.3, rand: r });
    const velCut = Math.min(9000, f0 * (1.1 + 14 * vb ** 2.7));
    design('lp', velCut, 0.7).run(ex);
    const amp = dir * vb ** 1.28;
    for (let i = 0; i < ex.length && at + i < length; i++) excite[at + i] += ex[i] * amp;
    if (at > 0) {
      const w = Math.round(1.5 * Pn), s0 = Math.max(0, at - w);
      for (let i = s0; i < at; i++) damp[i] *= 1 - 0.5 * Math.sin(Math.PI * (i - s0) / w) ** 2;
    }
  }
  const d0 = Math.round(duration * SR), dr = Math.round(0.03 * SR), dEnd = 10 ** (-3 / (0.07 * f0));
  for (let i = Math.max(0, d0); i < length; i++) damp[i] *= 1 - Math.min(1, (i - d0) / dr) * (1 - dEnd);

  // The two E strings are separate strings struck together, a cent or two apart.
  const courses = onA ? [[0, 1]] : [[-0.5, 1], [0.5, 0.9]];
  const spread = 0.6 + 1.2 * r();
  const sum = new Float64Array(length);
  for (const [dc, g] of courses) {
    const { out } = renderTwoPolarisations({
      f0: f0 * 2 ** (dc * spread / 1200), B, nDisp: onA ? 3 : 0, t60lo, t60hi, fh,
      excite: g === 1 ? excite : excite.map((x) => x * g), length, damp,
      angle: Math.PI * (0.22 + 0.14 * r()), detuneCents: 0.7 + 0.8 * r(), decayRatio: 0.45, weakGain: 0.55,
    });
    for (let i = 0; i < length; i++) sum[i] += out[i];
  }

  // The nail clicking off the string at each stroke, straight into the top.
  if (P.nail > 0) {
    const m = Math.round(0.0025 * SR);
    for (const [t, , g] of list) {
      const at = Math.round(t * SR), bp = design('bp', 3800 + 1500 * r(), 1.1);
      for (let i = 0; i < m && at + i < length; i++) sum[at + i] += P.nail * v ** 1.5 * g * bp.step(r() * 2 - 1) * Math.sin(Math.PI * i / m) ** 2;
    }
  }

  const y = applyBody(sum, BODY, 0.4);
  design('hp', 150, 0.8).run(y);
  const tilt = new OnePole(500);
  for (let i = 0; i < y.length; i++) y[i] = tilt.hp(y[i]);
  design('lp', 9500, 0.7).run(y);
  const g = OUT_GAIN * P.out;
  for (let i = 0; i < y.length; i++) {
    const sOut = y[i] * g;
    y[i] = Math.abs(sOut) > 0.85 ? Math.sign(sOut) * (0.85 + 0.1 * Math.tanh((Math.abs(sOut) - 0.85) / 0.1)) : sOut;
  }
  return edges(y, 0.0005, 0.015);
}
