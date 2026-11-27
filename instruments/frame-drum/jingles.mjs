import { SR } from '../../lib/audio.mjs';
import { biquad } from '../drums/dsp.mjs';

const TAU = 2 * Math.PI;
// Free circular plate: (2,0), (0,1), (3,0), (1,1), (4,0), (5,0), (2,1) relative to (2,0).
const PLATE = [1, 1.73, 2.32, 3.9, 4.11, 6.3, 6.7];

/*
 Pairs of small domed brass cymbals (zils) on pins in slots of the frame. The stroke shakes the frame,
 the zils of a pair fly apart and clash again, each clash shorter and weaker than the one before
 (restitution e). Every clash is a short metal contact that rings both zils of the pair; the touching
 zils damp each other, so the ringing is short. Returns pressure-like output in arbitrary units.
 throws: start times (s) and strengths of the frame movements (a stroke, or both swings of a shake).
*/
export function jingles({ pairs = 5, throws, r, len = 0.6 }) {
  const n = Math.round(len * SR);
  const out = new Float64Array(n);
  const sizzle = new Float64Array(n);
  for (let p = 0; p < pairs; p++) {
    const zils = [0, 1].map(() => {
      const f0 = 2300 * (0.85 + 0.3 * r());
      return PLATE.map((q) => f0 * q * (1 + 0.02 * (2 * r() - 1))).filter((f) => f < 0.42 * SR);
    });
    const hits = new Float64Array(n);
    for (const th of throws) {
      let t = th.t + (0.002 + 0.005 * r()) * (1 + 0.3 * p / pairs);
      let gap = 0.009 + 0.012 * r(), a = th.g * (0.7 + 0.6 * r());
      const e = 0.5 + 0.15 * r();
      for (let k = 0; k < 9 && a > 0.01 * th.g; k++) {
        const i = Math.round(t * SR);
        if (i >= n) break;
        hits[i] += a;
        t += gap; gap *= e; a *= e;
      }
    }
    for (const fs of zils) {
      fs.forEach((f, m) => {
        // Equal velocity from a short contact in every mode, pressure grows with f; the contact of
        // about 40 microseconds rolls off the top.
        const u = 1.25 * f * 4e-5, cw = 1 / (1 + u * u);
        const g = (cw * (f / 1000) * (0.6 + 0.8 * r())) / Math.sqrt(m + 1);
        const al = (TAU * f * (0.006 + 0.003 * Math.sqrt(f / 1000))) / 2;
        const rr = Math.exp(-al / SR), c = rr * Math.cos((TAU * f) / SR), s = rr * Math.sin((TAU * f) / SR);
        const sign = r() < 0.5 ? -1 : 1;
        let zr = 0, zi = 0;
        for (let i = 0; i < n; i++) {
          const a = c * zr - s * zi;
          zi = s * zr + c * zi;
          zr = a + hits[i] * g * sign;
          out[i] += zi;
        }
      });
    }
    for (let i = 0; i < n; i++) if (hits[i]) {
      for (let k = 0; k < Math.round(0.004 * SR) && i + k < n; k++) sizzle[i + k] += hits[i] * (2 * r() - 1) * Math.exp(-k / (0.0012 * SR));
    }
  }
  let pk = 0;
  for (const v of out) pk = Math.max(pk, Math.abs(v));
  const sz = biquad(biquad(sizzle, 'hp', 5500, 0.7), 'lp', 12000, 0.7);
  let pz = 0;
  for (const v of sz) pz = Math.max(pz, Math.abs(v));
  if (pz > 0) for (let i = 0; i < n; i++) out[i] += (0.35 * pk * sz[i]) / pz;
  return out;
}
