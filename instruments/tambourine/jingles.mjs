import { SR } from '../../lib/audio.mjs';
import { hertzPulse, contactTime } from '../mallets/core.mjs';

// One pair of jingles on its pin. Both discs slide along the pin (parallel to the drum axis) inside
// the free play `play` of the slot and feel the frame acceleration as an inertial force. Coulomb
// friction on the pin slows them, at the slot walls they bounce off the wood with eW, against each
// other with eD (metal on metal, equal masses). Every impact adds its Hertz force pulse to the
// force signal of the disc it hit.
export function jinglePair({ accel, play, mass, eW, eD, mu, rand, forces }) {
  const n = accel.length, dt = 1 / SR, half = play / 2, muG = mu * 9.81;
  const [fa, fb] = forces;
  let z1 = -half + 0.3 * play * rand(), z2 = half - 0.3 * play * rand();
  let v1 = 0, v2 = 0, impacts = 0;
  const kick = (buf, i, speed, T0) => {
    if (speed < 0.01) return;
    const p = hertzPulse(contactTime(T0, 1.5, speed), 1.5, mass * speed * 1.5);
    for (let k = 0; k < p.length && i + k < n; k++) buf[i + k] += p[k];
    impacts++;
  };
  const fric = (v, a) => {
    if (v === 0 && Math.abs(a) <= muG) return 0;
    const nv = v + (a - Math.sign(v || a) * muG) * dt;
    return v !== 0 && Math.sign(nv) !== Math.sign(v) ? 0 : nv;
  };
  for (let i = 0; i < n; i++) {
    const a = -accel[i];
    v1 = fric(v1, a); v2 = fric(v2, a);
    z1 += v1 * dt; z2 += v2 * dt;
    if (z1 < -half) { kick(fa, i, -v1, 1.5e-4); z1 = -half; v1 = -eW * v1; }
    if (z2 > half) { kick(fb, i, v2, 1.5e-4); z2 = half; v2 = -eW * v2; }
    if (z1 > z2) {
      const vr = v1 - v2;
      if (vr > 0) {
        kick(fa, i, vr, 3e-5); kick(fb, i, vr, 3e-5);
        const vm = (v1 + v2) / 2;
        v1 = vm - (eD * vr) / 2; v2 = vm + (eD * vr) / 2;
      }
      const zm = (z1 + z2) / 2; z1 = zm; z2 = zm;
    }
    // A disc squeezed against the wall by its partner also stops there.
    if (z1 < -half) z1 = -half;
    if (z2 > half) z2 = half;
  }
  return impacts;
}
