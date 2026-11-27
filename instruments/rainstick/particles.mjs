// Pebbles in a tube full of thorns, simulated one by one along the tube axis.
//
// Each pebble slides with Coulomb friction under the axial part of gravity and of the tube's own
// acceleration. Over a path dx it meets a thorn with probability λ·|dx|; the hit costs it most of
// its speed (restitution e, sometimes it is thrown back). Pebbles in the same 2 cm stretch of tube
// collide at a rate proportional to their number and to their speed relative to the local mean.
// At the end caps they knock and come to rest. A pile at the top end feeds the tube at a rate that
// grows with the tilt above the angle of repose; a brisk turn throws the pebbles off the pile with
// up to u0. Every impact is returned as an event
// { t, x, amp, kind } with amp = mass · speed.
export function simulate({ L, N, lambda, mu, theta, tubeAcc, pile, len, rand, dt = 1 / 2000 }) {
  const g = 9.81, nSteps = Math.ceil(len / dt), BIN = 0.02, nb = Math.ceil(L / BIN) + 1;
  const x = new Float64Array(N), u = new Float64Array(N), m = new Float64Array(N);
  const active = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    m[p] = 1e-4 + 2e-4 * rand();
    if (pile) { x[p] = 0; active[p] = 0; } else { x[p] = L * rand(); active[p] = 1; }
  }
  let inPile = pile ? N : 0;
  const count = new Float64Array(nb), sumU = new Float64Array(nb);
  const events = [];
  const sinR = Math.sin(pile ? pile.repose : 0);
  for (let s = 0; s < nSteps; s++) {
    const t = s * dt, th = theta(t), at = tubeAcc ? tubeAcc(t) : 0;
    const drive = g * Math.sin(th) - at, fr = mu * g * Math.cos(th);
    if (inPile > 0) {
      const rate = pile.rate * Math.cbrt(inPile * inPile) * Math.max(0, Math.sin(th) - sinR);
      let k = rate * dt;
      while (inPile > 0 && (k >= 1 || rand() < k)) {
        k -= 1;
        const p = N - inPile--;
        active[p] = 1; u[p] = (pile.u0 || 0.02) * rand(); x[p] = 0.005 * rand();
      }
    }
    count.fill(0); sumU.fill(0);
    for (let p = 0; p < N; p++) if (active[p]) { const b = Math.min(nb - 1, Math.max(0, Math.floor(x[p] / BIN))); count[b]++; sumU[b] += u[p]; }
    for (let p = 0; p < N; p++) {
      if (!active[p]) continue;
      let v = u[p];
      if (v === 0 && Math.abs(drive) <= fr) continue;
      // Resting against an end cap that the pebble is pressed onto.
      if (v === 0 && ((x[p] >= L && drive > 0) || (x[p] <= 0 && drive < 0))) continue;
      const nv = v + (drive - Math.sign(v || drive) * fr) * dt;
      v = v !== 0 && Math.sign(nv) !== Math.sign(v) ? 0 : nv;
      const dx = v * dt;
      x[p] += dx;
      if (rand() < lambda * Math.abs(dx)) {
        events.push({ t: t + rand() * dt, x: x[p], amp: m[p] * Math.abs(v), kind: 0 });
        v *= rand() < 0.15 ? -0.2 * rand() : 0.12 + 0.4 * rand();
      }
      const b = Math.min(nb - 1, Math.max(0, Math.floor(x[p] / BIN)));
      if (count[b] > 1) {
        const rel = v - sumU[b] / count[b];
        if (Math.abs(rel) > 0.02 && rand() < 30 * (count[b] - 1) * Math.abs(rel) * dt) {
          events.push({ t: t + rand() * dt, x: x[p], amp: 0.5 * m[p] * Math.abs(rel), kind: 1 });
          v -= 0.7 * rel;
        }
      }
      if (x[p] > L) { if (v > 0.02) events.push({ t, x: L, amp: m[p] * v, kind: 2 }); x[p] = L; v = v > 0.05 ? -0.15 * v : 0; }
      if (x[p] < 0) { if (v < -0.02) events.push({ t, x: 0, amp: -m[p] * v, kind: 2 }); x[p] = 0; v = v < -0.05 ? -0.15 * v : 0; }
      u[p] = v;
    }
  }
  return events;
}
