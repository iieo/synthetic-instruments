import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { seedInt } from './synth/dsp.mjs';
import { pluckExcitation, renderTwoPolarisations } from './strings-plucked/string.mjs';
import { bodyModes, applyBody } from './strings-plucked/body.mjs';
import { resonator } from './strings-plucked/filters.mjs';
import { num, pick, design, edges, OnePole } from './electric-guitar/dsp.mjs';
import { headModes } from './banjo/head.mjs';

// 21 nylon strings from F2 to E5; the keyboard allows every semitone, as if the strings were retuned.
const LOW = 41, HIGH = 76;
const OUT_GAIN = 1.78;
// Head acceleration (m/s^2) per unit of radiated signal, for the rattle.
const ACCEL = 800;
// Level of the ring modes per unit of impact speed (m/s).
const RATTLE = 70;
const G = 9.81;

const PRESETS = {
  // Thumb pushing the string away from the player: wide, soft contact.
  thumb: { from: 0.2, contact: 0.012, click: 0, noise: 0.02, buzz: 0, out: 0.96 },
  // Index finger pulling toward the player, the edge of the nail touching the string.
  index: { from: 0.15, contact: 0.004, click: 0.2, noise: 0.04, buzz: 0, out: 1 },
  // Index finger, with the nyenyemo: a tin plate with wire rings fixed to the top of the bridge.
  nyenyemo: { from: 0.15, contact: 0.004, click: 0.2, noise: 0.04, buzz: 0.6, out: 1 },
};

export const meta = { name: 'Kora', range: [LOW, HIGH], presets: Object.keys(PRESETS) };

const W = 'kora.render';

function interp(f, f1, v1, f2, v2) {
  const t = Math.min(1.4, Math.max(-0.3, Math.log(f / f1) / Math.log(f2 / f1)));
  return Math.exp(Math.log(v1) + t * (Math.log(v2) - Math.log(v1)));
}

// Cowhide over a half calabash about 50 cm across. The hide is thick and not very tight, so its
// modes start low and are well damped; the bridge stands a little off the centre. The air in the
// gourd breathes through the sound hole at its side.
let body = null;
function bodyList() {
  if (body) return body;
  body = headModes({ f01: 135, rFrac: 0.28, q: 10, fMax: 6000 });
  body.push([95, 5, 0.8]);
  body.push(...bodyModes({ modes: [], dense: { seed: 91, from: 2700, to: 6000, spacing: 0.07, q: 18, gain: 0.08 } }));
  return body;
}

// Three rings on the tin plate. Each rests on the plate under gravity, is thrown up when the plate
// drops faster than g, and rings its own metal modes when it lands.
const RINGS = [
  { lift: 1.0, e: 0.3, modes: [[2150, 45, 1], [3420, 55, 0.7], [5100, 60, 0.45], [6900, 70, 0.3]] },
  { lift: 1.3, e: 0.25, modes: [[2580, 45, 1], [3960, 55, 0.6], [5600, 65, 0.4]] },
  { lift: 0.8, e: 0.35, modes: [[1870, 40, 1], [2990, 50, 0.7], [4520, 60, 0.5], [6300, 70, 0.3]] },
];

function rattle(y, amount) {
  const out = new Float64Array(y.length), dt = 1 / SR;
  for (const ring of RINGS) {
    const res = ring.modes.map(([f, q, g]) => [resonator(f, q, g), g]);
    let yr = 0, vr = 0, yp = 0, vp = 0;
    for (let i = 0; i < y.length; i++) {
      vp = 0.9995 * vp + ACCEL * y[i] * dt;
      yp = 0.9995 * yp + vp * dt;
      vr -= G * ring.lift * dt;
      yr += vr * dt;
      let imp = 0;
      if (yr <= yp) {
        const rel = vr - vp;
        if (rel < -4 * G * dt) imp = -rel;
        vr = vp - ring.e * Math.min(0, rel);
        yr = yp;
      }
      let s = 0;
      for (const [bq] of res) s += bq.step(imp);
      out[i] += RATTLE * amount * s;
    }
  }
  return out;
}

export function render({
  midi = 60, velocity = 0.8, duration = 1.5, seed = 1, preset = 'index', buzz,
} = {}) {
  preset = pick(W, 'preset', preset, 'index', meta.presets);
  const P = PRESETS[preset];
  midi = num(W, 'midi', midi, 60, LOW, HIGH);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1.5, 0, 30);
  const sd = num(W, 'seed', seed, 1, -1e15, 1e15);
  const bz = num(W, 'buzz', buzz, P.buzz, 0, 1);
  const r = rng((Math.imul(seedInt(sd) ^ 0x1f83d9ab, 2654435761) + Math.round(midi * 64) * 69069 + 37) >>> 0 || 1);

  const f0 = midiToHz(midi) * 2 ** ((r() - 0.5) * 1.6 / 1200);
  // String lengths run from about 1.1 m for the lowest to 0.4 m for the highest string.
  const L = 1.1 * (midiToHz(LOW) / f0) ** 0.55;
  const beta = Math.min(0.45, P.from * (0.85 + 0.3 * r()) / L);
  const length = Math.round((duration + 0.35) * SR);
  const c = 2 * L * f0;
  const widthSec = P.contact * (1 + (1 - v)) * (0.85 + 0.3 * r()) / c + 0.00002;
  const excite = pluckExcitation({ f0, beta, widthSec, noise: P.noise * v ** 1.3, rand: r });
  const velCut = Math.min(8200, f0 * (1.08 + 14 * v ** 2.7));
  design('lp', velCut, 0.7).run(excite);
  const amp = v ** 1.28;
  for (let i = 0; i < excite.length; i++) excite[i] *= amp;

  const damp = new Float64Array(length).fill(1);
  const d0 = Math.round(duration * SR), dr = Math.round(0.04 * SR), dEnd = 10 ** (-3 / (0.15 * f0));
  for (let i = Math.max(0, d0); i < length; i++) damp[i] = 1 - Math.min(1, (i - d0) / dr) * (1 - dEnd);

  const jitter = 0.92 + 0.16 * r();
  const { out } = renderTwoPolarisations({
    f0, B: 0, nDisp: 0, t60lo: interp(f0, 110, 3.2, 660, 1.6) * jitter, t60hi: interp(f0, 110, 0.45, 660, 0.3) * jitter, fh: 3000,
    excite, length, damp, angle: Math.PI * (0.2 + 0.14 * r()), detuneCents: 0.75 + 0.8 * r(), decayRatio: 0.45, weakGain: 0.58,
  });

  if (P.click > 0) {
    const bp = design('bp', 3000 + 1200 * r(), 1.2), m = Math.round(0.003 * SR);
    for (let i = 0; i < m; i++) out[i] += P.click * v ** 1.5 * bp.step(r() * 2 - 1) * Math.sin(Math.PI * i / m) ** 2;
  }

  const y = applyBody(out, bodyList(), 0.3);
  design('hp', 60, 0.8).run(y);
  const tilt = new OnePole(400);
  for (let i = 0; i < y.length; i++) y[i] = tilt.hp(y[i]);
  design('lp', 9000, 0.7).run(y);
  if (bz > 0) {
    const b = rattle(y, bz);
    design('hp', 1200, 0.7).run(b);
    design('lp', 8000, 0.7).run(b);
    for (let i = 0; i < y.length; i++) y[i] += b[i];
  }
  const g = OUT_GAIN * P.out;
  for (let i = 0; i < y.length; i++) {
    const sOut = y[i] * g;
    y[i] = Math.abs(sOut) > 0.85 ? Math.sign(sOut) * (0.85 + 0.1 * Math.tanh((Math.abs(sOut) - 0.85) / 0.1)) : sOut;
  }
  return edges(y, 0.0005, 0.02);
}
