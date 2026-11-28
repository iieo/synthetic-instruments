import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { pluckExcitation, renderTwoPolarisations, dampCurve, fadeEdges, finite, pickString, pluckParam } from './strings-plucked/string.mjs';
import { bodyModes, applyBody } from './strings-plucked/body.mjs';
import { lowpass, highpass, dcBlock } from './strings-plucked/filters.mjs';

export const meta = { name: 'Acoustic guitar (nylon / steel)', range: [40, 86] };

const OPEN = [40, 45, 50, 55, 59, 64];

// Inharmonicity of the open strings from B = pi^3 E d^4 / (64 T L^2) with typical gauges and tensions.
const TYPES = {
  nylon: {
    scale: 0.65, pluckFromBridge: 0.095,
    B: [1.2e-5, 1.0e-5, 0.9e-5, 1.8e-5, 1.6e-5, 1.4e-5],
    t60: (f) => ({ lo: interp(f, 82, 6.5, 660, 2.4), hi: interp(f, 82, 1.1, 660, 1.7) }), fh: 5800, radiationHp: 95, tilt: 1200,
    contact: (v) => 0.0018 + (1 - v) ** 1.5 * 0.024, release: 0.00002, noise: 0.12, click: 0.6,
    modes: [[98, 16, 1.1], [196, 20, 0.95], [232, 24, 0.4], [395, 28, 0.4], [455, 30, 0.35], [560, 32, 0.3], [720, 36, 0.22], [880, 40, 0.18]],
    dense: { seed: 7, from: 950, to: 7200, spacing: 0.065, q: 26, gain: 0.18 },
    lp: 9200,
  },
  steel: {
    scale: 0.645, pluckFromBridge: 0.10,
    B: [8.0e-5, 5.5e-5, 4.0e-5, 3.2e-5, 2.4e-5, 2.0e-5],
    t60: (f) => ({ lo: interp(f, 82, 8.0, 660, 3.0), hi: interp(f, 82, 1.5, 660, 2.0) }), fh: 6000, radiationHp: 90, tilt: 1400,
    contact: (v) => 0.0012 + (1 - v) ** 1.4 * 0.012, release: 0.000015, noise: 0.13, click: 0.65,
    modes: [[102, 14, 1.0], [185, 18, 0.95], [225, 20, 0.48], [372, 28, 0.42], [446, 30, 0.38], [585, 32, 0.32], [740, 36, 0.25], [1010, 40, 0.2]],
    dense: { seed: 11, from: 1100, to: 8000, spacing: 0.058, q: 30, gain: 0.17 },
    lp: 10500,
  },
};

function interp(f, f1, v1, f2, v2) {
  const t = Math.min(1.3, Math.max(-0.3, Math.log(f / f1) / Math.log(f2 / f1)));
  return Math.exp(Math.log(v1) + t * (Math.log(v2) - Math.log(v1)));
}

const bodyCache = {};

const W = 'guitar.render';

export function render({ midi = 60, velocity = 0.8, duration = 1, seed = 1, type = 'nylon', pluckPosition, string } = {}) {
  if (!Object.hasOwn(TYPES, type)) throw new Error(`${W}: unknown type ${type}`);
  const T = TYPES[type];
  midi = Math.min(meta.range[1], Math.max(meta.range[0], finite(W, 'midi', midi)));
  const r = rng(finite(W, 'seed', seed) * 7919 + midi * 131 + 17);
  const s = pickString(W, midi, OPEN, string);
  pluckPosition = pluckParam(W, pluckPosition);
  duration = Math.max(0, finite(W, 'duration', duration));
  const fret = Math.max(0, midi - OPEN[s]);
  const L = T.scale * 2 ** (-fret / 12);
  const detuneCents = 1.1 + 1.2 * r();
  const f0 = midiToHz(midi) * 2 ** (((r() - 0.5) * 1.2 - 0.75 * detuneCents) / 1200);
  const B = T.B[s] * 2 ** (2 * fret / 12);
  // Harder plucks pull slightly closer to the bridge / release with a sharper angle.
  const beta = Math.min(0.45, pluckPosition ?? (T.pluckFromBridge * (0.85 + 0.3 * r())) / L);
  const v = Math.min(1, Math.max(0.05, finite(W, 'velocity', velocity)));
  const { lo, hi } = T.t60(f0);
  const jitter = 0.92 + 0.16 * r();
  const wound = s < 3 ? 0.65 : 1.15;

  const length = Math.round((duration + 0.25) * SR);
  // Contact width along the string turns into a time width through the transverse wave speed c = 2 L f0.
  const widthSec = T.contact(v) * (0.85 + 0.3 * r()) / (2 * L * f0) + T.release;
  const excite = pluckExcitation({ f0, beta, widthSec, noise: T.noise * v ** 1.3, rand: r });
  // Velocity-dependent pluck brightness: soft plucks roll off upper harmonics smoothly, hard plucks ring bright.
  const velCut = Math.min(T.lp, (260 + 9600 * v ** 2.4) * (0.75 + f0 / 320));
  lowpass(velCut, 0.7).run(excite);
  const amp = v ** 1.35;
  for (let i = 0; i < excite.length; i++) excite[i] *= amp;

  const { out } = renderTwoPolarisations({
    f0, B, nDisp: fret < 5 && s < 3 ? 6 : 3, t60lo: lo * jitter, t60hi: hi * jitter * wound, fh: T.fh,
    excite, length, damp: dampCurve(length, duration, 0.1),
    angle: Math.PI * (0.24 + 0.14 * r()), detuneCents, decayRatio: 0.36, weakGain: 0.45,
  });

  // Finger nail / plectrum scraping off the string + brief top-plate tap at pluck release.
  const click = Math.round(0.0045 * SR);
  let c1 = 0, c2 = 0;
  for (let i = 0; i < click; i++) {
    c1 += 0.55 * ((r() * 2 - 1) - c1);
    c2 += 0.35 * (c1 - c2);
    out[i] += T.click * v ** 1.6 * (c1 - c2) * Math.sin(Math.PI * i / click) ** 2;
  }
  const tap = Math.round(0.012 * SR);
  let t1 = 0;
  for (let i = 0; i < tap && i < length; i++) {
    t1 += 0.08 * ((r() * 2 - 1) - t1);
    out[i] += 0.28 * v ** 1.5 * t1 * Math.exp(-i / (0.003 * SR));
  }

  const modes = bodyCache[type] ??= bodyModes({ modes: T.modes, dense: T.dense });
  let y = applyBody(out, modes, 1);
  lowpass(T.lp, 0.65).run(y);
  highpass(T.radiationHp, 0.9).run(y);
  // The top radiates like a small monopole: pressure ~ frequency x bridge velocity, so tilt up below ~1 kHz.
  dcBlock(y, T.tilt);
  // Fixed output scale: balanced across the compass with headroom at velocity 1.
  for (let i = 0; i < y.length; i++) y[i] *= 0.85;
  return fadeEdges(y);
}
