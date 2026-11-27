import { besselJ } from '../drums/membrane.mjs';

const RHO_AIR = 1.2, C_AIR = 343;

// Modified Bessel function I_m (power series, fine for the small arguments used here).
function besselI(m, x) {
  let term = 1;
  for (let k = 1; k <= m; k++) term *= x / 2 / k;
  let sum = term;
  for (let k = 1; k < 60; k++) {
    term *= (x * x) / 4 / (k * (k + m));
    sum += term;
    if (term < 1e-15 * sum) break;
  }
  return sum;
}

// Eigenvalues λ of a circular plate clamped at its rim, (m, s) order: J_m(λ) I_m'(λ) = I_m(λ) J_m'(λ).
const CLAMPED = [[0, 3.1962], [1, 4.6109], [2, 5.9057], [0, 6.3064], [3, 7.1435], [1, 7.7993], [4, 8.3466], [2, 9.1969]];

// Mode shape W(r) = J_m(λr) − J_m(λ)/I_m(λ) · I_m(λr), r in units of the radius. Returns the shape at
// the strike radius, the modal mass fraction μ = ∫W² dA / (πa²) (cos² averages to 1/2 for m > 0) and
// the net volume fraction ∫W dA / (πa²), all with W normalised to 1 at its largest value.
export function clampedPlate(rStrike, thStrike) {
  return CLAMPED.map(([m, lam]) => {
    const c = besselJ(m, lam) / besselI(m, lam);
    const W = (r) => besselJ(m, lam * r) - c * besselI(m, lam * r);
    let wMax = 0;
    const N = 400, rs = [];
    for (let i = 0; i <= N; i++) { const w = W(i / N); rs.push(w); wMax = Math.max(wMax, Math.abs(w)); }
    let mu = 0, nu = 0;
    for (let i = 0; i < N; i++) {
      const r = (i + 0.5) / N, w = (rs[i] + rs[i + 1]) / 2 / wMax;
      mu += 2 * r * w * w / N;
      if (m === 0) nu += 2 * r * w / N;
    }
    if (m > 0) mu /= 2;
    return { m, lam2: lam * lam, mu, nu, phi: (W(rStrike) / wMax) * Math.cos(m * thStrike) };
  });
}

// Plate modes coupled to a Helmholtz resonator through the cavity pressure. With masses M_i,
// stiffnesses k_i (0 for the air plug in the opening) and volume displacements v_i, the stiffness is
// diag(k) + κ v vᵀ, κ = ρc²/V, a rank-one update. In mass-normalised coordinates the eigenvalues solve
// the secular equation 1 + κ Σ u_i² / (d_i − λ) = 0 with d_i = k_i / M_i and u_i = v_i / √M_i; each
// root lies between neighbouring d_i, so bisection finds all of them.
export function coupledModes(d, u, kappa) {
  const n = d.length;
  // Modes without net volume do not feel the cavity and keep their own frequency.
  const free = [...d.keys()].filter((i) => u[i] === 0);
  const cpl = [...d.keys()].filter((i) => u[i] !== 0).sort((a, b) => d[a] - d[b]);
  const g = (lam) => { let s = 1; for (const i of cpl) s += (kappa * u[i] * u[i]) / (d[i] - lam); return s; };
  const uu = cpl.reduce((s, i) => s + u[i] * u[i], 0);
  const out = free.map((i) => ({ lam: d[i], y: d.map((_, k) => (k === i ? 1 : 0)) }));
  for (let j = 0; j < cpl.length; j++) {
    // g rises from -inf just above d_j to +inf just below the next pole.
    let lo = d[cpl[j]], hi = j + 1 < cpl.length ? d[cpl[j + 1]] : d[cpl[j]] + kappa * uu + 1;
    for (let it = 0; it < 200 && hi - lo > 1e-13 * hi; it++) {
      const mid = (lo + hi) / 2;
      if (g(mid) < 0) lo = mid; else hi = mid;
    }
    const lam = (lo + hi) / 2;
    const y = new Array(n).fill(0);
    for (const i of cpl) y[i] = u[i] / (d[i] - lam);
    const nrm = Math.hypot(...y);
    out.push({ lam, y: y.map((v) => v / nrm) });
  }
  return out.sort((p, q) => p.lam - q.lam);
}

// A temple block or wood block: face plate (radius a, thickness h, wood E, rho, loss eta) clamped
// into the body, cavity V, opening S with wall thickness t, Helmholtz quality qH. Returns the coupled
// modes with frequency, decay, response to a unit impulse at the strike point and radiated weight.
export function blockModes({ a, h, E, rho, eta, V, S, t, qH, rStrike, thStrike, eps = 0.2 }) {
  const D = (E * h ** 3) / (12 * (1 - 0.3 * 0.3));
  const A = Math.PI * a * a, M = rho * h * A;
  const plate = clampedPlate(rStrike, thStrike);
  const Le = t + 1.7 * Math.sqrt(S / Math.PI);
  const mh = RHO_AIR * S * Le;
  const kappa = (RHO_AIR * C_AIR * C_AIR) / V;
  const wH0 = C_AIR * Math.sqrt(S / (V * Le));
  const mass = [...plate.map((p) => M * p.mu), mh];
  const d = [...plate.map((p) => (p.lam2 / (a * a)) ** 2 * (D / (rho * h))), 0];
  const vol = [...plate.map((p) => p.nu * A), S];
  const u = vol.map((v, i) => v / Math.sqrt(mass[i]));
  const sigma = [...d.slice(0, -1).map((w2) => (eta * Math.sqrt(w2)) / 2), wH0 / (2 * qH)];
  const force = [...plate.map((p) => p.phi), 0].map((p, i) => p / Math.sqrt(mass[i]));
  // Volume velocity seen by the listener: the net volume of each mode, plus a small share of the
  // plate area for the radiation of modes without net volume.
  const rad = [...plate.map((p) => (p.nu + eps * Math.sign(p.phi || 1)) * A), S].map((v, i) => v / Math.sqrt(mass[i]));
  return coupledModes(d, u, kappa).map(({ lam, y }) => {
    const w = Math.sqrt(Math.max(lam, 1));
    let gF = 0, cQ = 0, s = 0;
    for (let i = 0; i < y.length; i++) { gF += y[i] * force[i]; cQ += y[i] * rad[i]; s += y[i] * y[i] * sigma[i]; }
    // Pressure ∝ dQ/dt; for an impulse J the eigencoordinate rings with amplitude gF·J/ω, its
    // acceleration with gF·J·ω.
    return { f: w / (2 * Math.PI), tau: 1 / Math.max(s, 1e-3), amp: -cQ * gF * w, coupled: y[y.length - 1] !== 0 };
  });
}
