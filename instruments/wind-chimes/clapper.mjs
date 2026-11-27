import { smoothNoise } from '../metal/modal.mjs';

// The striker hangs in the middle of a ring of tubes as a damped 2D pendulum. Wind pushes the sail
// below it with the drag force ½ ρ C_d A W². The sail flutters, so most of that force comes as
// turbulent pushes in changing directions (smooth noise on the time scale of the pendulum's own
// swing), only a part as a steady push downwind; wind speed and direction wander slowly. When the
// striker disc touches a tube (circle against circle in the plane) it bounces off with
// restitution e; each contact is returned as { t, tube, speed }.
export function strikerHits({ tubes, R, rTube, rStriker, wind, push = null, len, rand, dt = 1 / 4000 }) {
  const g = 9.81, lc = 0.4, w0 = Math.sqrt(g / lc), zeta = 0.04, mass = 0.05, e = 0.5;
  const drag = 0.5 * 1.2 * 1.2 * 0.012;
  const slow = smoothNoise(rand, 64), dir = smoothNoise(rand, 64), fast = smoothNoise(rand, 256), fast2 = smoothNoise(rand, 256);
  const th0 = 2 * Math.PI * rand();
  const cx = [], cy = [];
  for (let j = 0; j < tubes; j++) {
    const a = (2 * Math.PI * (j + 0.5)) / tubes;
    cx.push(R * Math.cos(a)); cy.push(R * Math.sin(a));
  }
  const reach = rTube + rStriker;
  let x = 0, y = 0, vx = 0, vy = 0;
  if (push) { vx = push.speed * Math.cos(th0); vy = push.speed * Math.sin(th0); }
  const hits = [], last = new Float64Array(tubes).fill(-1);
  const steps = Math.round(len / dt);
  for (let s = 0; s < steps; s++) {
    const t = s * dt;
    let fx = 0, fy = 0;
    if (wind) {
      const W = Math.max(0, wind.speed(t) * (1 + wind.gusty * slow(t * 0.5)));
      const th = th0 + 1.2 * dir(t * 0.3);
      const F = drag * W * W;
      fx = F * (0.35 * Math.cos(th) + fast(t * 1.3) + 0.3 * fast2(t * 6));
      fy = F * (0.35 * Math.sin(th) + fast2(t * 1.3 + 100) + 0.3 * fast(t * 6 + 100));
    }
    vx += (fx / mass - w0 * w0 * x - 2 * zeta * w0 * vx) * dt;
    vy += (fy / mass - w0 * w0 * y - 2 * zeta * w0 * vy) * dt;
    x += vx * dt; y += vy * dt;
    for (let j = 0; j < tubes; j++) {
      const dx = x - cx[j], dy = y - cy[j], d = Math.hypot(dx, dy);
      if (d >= reach) continue;
      const nx = dx / d, ny = dy / d, vn = vx * nx + vy * ny;
      if (vn < 0) {
        // Ignore the chatter of a striker resting against a tube.
        if (-vn > 0.01 && t - last[j] > 0.004) { hits.push({ t, tube: j, speed: -vn }); last[j] = t; }
        vx -= (1 + e) * vn * nx; vy -= (1 + e) * vn * ny;
      }
      x = cx[j] + nx * reach; y = cy[j] + ny * reach;
    }
  }
  return hits;
}
