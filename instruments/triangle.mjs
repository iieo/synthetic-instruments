import { SR, rng } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { STEEL, C_L, hertzContact, modalBank, finish, biquad } from './metal/modal.mjs';
import { freeFreeShape, t60Of } from './metal/objects.mjs';

export const meta = { name: 'Triangle', presets: ['open', 'muted', 'roll', 'small', 'large'] };

// Rod length (unfolded, m) and diameter (m). The bends barely change the bending modes, so the rod
// is treated as a straight free-free beam.
const SIZES = { small: { L: 0.42, d: 0.008 }, standard: { L: 0.57, d: 0.0095 }, large: { L: 0.78, d: 0.012 } };
// Strike points as fractions of the unfolded rod: the gap is at both ends, the hanging corner at
// 1/3. Open strokes hit the base from outside, the roll alternates inside the hanging corner.
const BASE = 0.82, ROLL = [1 / 3 - 0.06, 1 / 3 + 0.07];
const F_MAX = 16000;
// Fixed output scale per pad with soft-ceiling headroom at velocity 1.
const GAIN = { open: 1.32, muted: 1.32, roll: 0.44, small: 0.74, large: 1.95 };

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`triangle: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

// Bending modes in the plane of the triangle and across it. The corners couple the two
// directions and push the in-plane set a few percent away, so the partials come in close pairs.
function rodModes({ L, d }, strikes, rand, muted) {
  const rg = d / 4, A = (Math.PI * d * d) / 4, M = STEEL.rho * A * L;
  const EG = 2 * (1 + STEEL.nu), kappa = 0.9;
  const s = { f: [], t60: [], m: [], gout: [], phi: [] };
  const phis = strikes.map(() => []);
  for (const plane of [0, 1]) {
    for (let n = 0; n < 40; n++) {
      const b = n < 8 ? [4.73004, 7.8532, 10.99561, 14.13717, 17.27876, 20.42035, 23.56194, 26.70354][n] : ((2 * n + 3) * Math.PI) / 2;
      const k = b / L;
      const fEB = ((b * b) / (2 * Math.PI * L * L)) * C_L * rg;
      let f = fEB / Math.sqrt(1 + (k * rg) ** 2 * (1 + EG / kappa));
      if (plane) f *= 1 + 0.012 + 0.03 * rand();
      if (f > F_MAX) break;
      let t60 = t60Of(f, 6e-5, 3e-5, 9);
      if (muted) t60 = Math.min(t60, 0.12 + 40 / f);
      // A thin rod radiates its low modes poorly (it is a small dipole).
      const rad = (f / (f + 1800)) ** 2;
      const listen = 0.6 * freeFreeShape(n, 0.71) + 0.4 * freeFreeShape(n, 0.93) * (rand() < 0.5 ? -1 : 1);
      s.f.push(f); s.t60.push(t60); s.m.push(M);
      s.gout.push(2 * Math.PI * f * rad * listen * (plane ? 1 : 0.8));
      s.phi.push(0);
      strikes.forEach((st, j) => phis[j].push(freeFreeShape(n, st.x) * (plane ? st.inPlane : st.across)));
    }
  }
  return { modes: s, phis: phis.map((p) => Float64Array.from(p)) };
}

/**
 * One triangle sound. `preset` is the pad: 'open', 'muted' (held in the hand), 'roll' (tremolo
 * inside the hanging corner, `roll` seconds long), 'small' and 'large' (other sizes, open).
 */
export function render({ preset = 'open', velocity = 0.8, seed = 1, roll = 1.5 } = {}) {
  if (preset == null) preset = 'open';
  if (typeof preset !== 'string' || !meta.presets.includes(preset)) {
    throw new Error(`triangle: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  }
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const rollLen = num('roll', roll, 1.5, 0.2, 8);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [0], `triangle-${preset}`));
  const size = SIZES[preset === 'small' || preset === 'large' ? preset : 'standard'];
  const muted = preset === 'muted';

  // Steel beater (about 20 g, 6 mm rod) on the steel rod: crossed cylinders after Hertz.
  const Kc = (4 / 3) * (STEEL.E / (2 * (1 - STEEL.nu ** 2))) * Math.sqrt(0.0025);
  const hits = [];
  if (preset === 'roll') {
    const rate = 15 + 2 * rand();
    for (let t = 0, j = 0; t < rollLen; j++, t = j / rate + 0.004 * (rand() - 0.5)) {
      const swell = 0.55 + 0.45 * Math.sin((Math.PI * Math.min(1, t / rollLen)) ** 0.8);
      hits.push({ t: Math.max(0, t), v: vel * swell * (0.85 + 0.3 * rand()), side: j % 2 });
    }
  } else hits.push({ t: 0, v: vel, side: 0 });

  const strikes = preset === 'roll'
    ? ROLL.map((x) => ({ x: x + 0.01 * (rand() - 0.5), inPlane: 1, across: 0.15 }))
    : [{ x: BASE + 0.02 * (rand() - 0.5), inPlane: 1, across: 0.3 }];
  const { modes, phis } = rodModes(size, strikes, rand, muted);
  const drives = hits.map((h) => {
    const c = hertzContact({ mass: 0.02, K: Kc, v: 0.1 + 2.9 * h.v ** 1.55, e: 0.8, maxMs: 2 });
    return { start: 2 + Math.round(h.t * SR), imp: c.imp, phi: phis[preset === 'roll' ? h.side : 0] };
  });
  const ring = muted ? 0.6 : Math.min(7, Math.max(...modes.t60));
  const n = Math.round(((preset === 'roll' ? rollLen : 0) + ring) * SR);
  let y = modalBank(modes, drives, n, { floorDb: -90 });
  y = biquad(y, 'lp', 9500 + 5500 * vel, 0.6);
  const g = GAIN[preset];
  for (let i = 0; i < y.length; i++) {
    const s = y[i] * g;
    y[i] = Math.abs(s) > 0.84 ? Math.sign(s) * (0.84 + 0.1 * Math.tanh((Math.abs(s) - 0.84) / 0.1)) : s;
  }
  return finish(y, { floorDb: -75, release: muted ? 0.02 : 0.15, attack: 4 });
}
