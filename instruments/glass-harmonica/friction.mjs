import { SR } from '../../lib/audio.mjs';

/**
 * Stick-slip contact (finger, bow) on a bank of modes. The friction coefficient falls with the
 * sliding speed u, mu(u) = muD + (muS - muD) v0 / (v0 + u); that falling branch feeds the modes.
 * modes: { f, t60, mass, phi, gout, order?, angle? } as arrays. phi is the mode shape at the
 * contact. For ring modes (`order`, `angle` given) the shape is phi * cos(order * (theta + angle))
 * at the contact angle `theta`, and gout is weighted by cos(order * (theta + angle + listen)) for a
 * listener `listen` radians away.
 * force(i), speed(i): normal force (N) and sliding speed of the rubbing surface (m/s) at sample i.
 * noise: optional relative roughness of the friction per sample.
 * Each mode is a complex one-pole state z with velocity Re(z) and omega * displacement Im(z);
 * a friction impulse F / SR adds phi F / (m SR) to its velocity. The contact velocity is then
 * v = v_free + Y F, so stick and slip are solved per sample in closed form.
 */
export function frictionBank(modes, { n, force, speed, friction, theta = 0, listen = 0, noise = null, initKick = 0 }) {
  const K = modes.f.length;
  const cr = new Float64Array(K), ci = new Float64Array(K), zr = new Float64Array(K), zi = new Float64Array(K);
  const invM = new Float64Array(K), g = Float64Array.from(modes.gout), ph = new Float64Array(K);
  for (let k = 0; k < K; k++) {
    const w = (2 * Math.PI * modes.f[k]) / SR, r = Math.exp(-6.907755 / (modes.t60[k] * SR));
    cr[k] = r * Math.cos(w); ci[k] = r * Math.sin(w);
    invM[k] = 1 / (modes.mass[k] * SR);
    ph[k] = modes.phi[k];
  }
  if (initKick > 0 && K > 0) {
    // Wet-finger touch seeds immediate self-oscillation instead of a long silent stick-slip buildup.
    zr[0] = initKick;
    if (K > 1) zi[1] = initKick * 0.35;
  }
  const { muS, muD, v0 } = friction;
  const out = new Float64Array(n);
  let Y = 0;
  for (let k = 0; k < K; k++) {
    if (modes.order) {
      ph[k] = modes.phi[k] * Math.cos(modes.order[k] * (theta + modes.angle[k]));
      g[k] = modes.gout[k] * Math.cos(modes.order[k] * (theta + modes.angle[k] + listen));
    }
    Y += ph[k] * ph[k] * invM[k];
  }
  for (let i = 0; i < n; i++) {
    let vh = 0;
    for (let k = 0; k < K; k++) {
      const a = zr[k], b = zi[k];
      zr[k] = cr[k] * a - ci[k] * b; zi[k] = cr[k] * b + ci[k] * a;
      vh += ph[k] * zr[k];
    }
    const fN = force(i);
    let F = 0;
    if (fN > 0 && Y > 0) {
      const scale = noise ? 1 + noise[i] : 1;
      const d0 = vh - speed(i);
      if (Math.abs(d0) <= Y * muS * scale * fN) F = -d0 / Y;
      else {
        // Slipping: u = |dv| solves u = D - Y fN mu(u), a quadratic with one positive root.
        const D = Math.abs(d0), a = Y * fN * muD * scale, c = Y * fN * (muS - muD) * scale * v0;
        const B = v0 - D + a, C = v0 * (a - D) + c;
        const u = Math.min(D, Math.max(0, (-B + Math.sqrt(Math.max(0, B * B - 4 * C))) / 2));
        F = -Math.sign(d0) * fN * scale * (muD + ((muS - muD) * v0) / (v0 + u));
      }
    }
    let s = 0;
    for (let k = 0; k < K; k++) {
      zr[k] += ph[k] * invM[k] * F;
      s += g[k] * zr[k];
    }
    out[i] = s;
  }
  return out;
}
