import { SR } from '../../lib/audio.mjs';
import { biquad, edges, trimTail } from '../drums/dsp.mjs';

/*
 Shared engine of the hand drums (congas, bongos, djembe, taiko, frame drum).
 - Circular head: Bessel modes with tension, bending stiffness and air mass loading, mass normalised.
 - Striker: a lumped mass (fingers, palm, stick) with a Hunt-Crossley contact against the moving head,
   simulated together with all modes while it touches.
 - Body air: acoustic modes of the shell (open tube, Helmholtz bowl or closed barrel with a second head),
   coupled to the axisymmetric modes through the pressure on the head, simulated sample by sample.
 - Tension modulation from the stretch of the head, and a pressing hand that raises tension and damps.
 Output is the time derivative of the radiated volume flow (far-field pressure of a compact source).
*/

export const RHO_AIR = 1.2, C_AIR = 343;
const TAU = 2 * Math.PI;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- input checks ----------

export function num(inst, name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${inst}: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

export function checkKeys(inst, args, allowed) {
  if (args === null || typeof args !== 'object') throw new Error(`${inst}: render expects an options object`);
  for (const k of Object.keys(args)) {
    if (!allowed.includes(k)) throw new Error(`${inst}: unknown option ${k}, use ${allowed.join(', ')}`);
  }
}

export function pick(inst, name, v, list, def) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'string' || !list.includes(v)) throw new Error(`${inst}: ${name} must be one of ${list.join(', ')}, got ${String(v)}`);
  return v;
}

// ---------- Bessel functions ----------

function j0(x) {
  const ax = Math.abs(x);
  if (ax < 8) {
    const y = x * x;
    const a = 57568490574.0 + y * (-13362590354.0 + y * (651619640.7 + y * (-11214424.18 + y * (77392.33017 + y * -184.9052456))));
    const b = 57568490411.0 + y * (1029532985.0 + y * (9494680.718 + y * (59272.64853 + y * (267.8532712 + y))));
    return a / b;
  }
  const z = 8 / ax, y = z * z, xx = ax - 0.785398164;
  const a = 1 + y * (-0.1098628627e-2 + y * (0.2734510407e-4 + y * (-0.2073370639e-5 + y * 0.2093887211e-6)));
  const b = -0.1562499995e-1 + y * (0.1430488765e-3 + y * (-0.6911147651e-5 + y * (0.7621095161e-6 - y * 0.934935152e-7)));
  return Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * a - z * Math.sin(xx) * b);
}

function j1(x) {
  const ax = Math.abs(x);
  if (ax < 8) {
    const y = x * x;
    const a = x * (72362614232.0 + y * (-7895059235.0 + y * (242396853.1 + y * (-2972611.439 + y * (15704.4826 + y * -30.16036606)))));
    const b = 144725228442.0 + y * (2300535178.0 + y * (18583304.74 + y * (99447.43394 + y * (376.9991397 + y))));
    return a / b;
  }
  const z = 8 / ax, y = z * z, xx = ax - 2.356194491;
  const a = 1 + y * (0.183105e-2 + y * (-0.3516396496e-4 + y * (0.2457520174e-5 + y * -0.240337019e-6)));
  const b = 0.04687499995 + y * (-0.2002690873e-3 + y * (0.8449199096e-5 + y * (-0.88228987e-6 + y * 0.105787412e-6)));
  const r = Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * a - z * Math.sin(xx) * b);
  return x < 0 ? -r : r;
}

// J_n(x) for integer n >= 0: upward recurrence above x = n, Miller's downward recurrence below, so it
// stays accurate for the large arguments of high modes where the power series cancels.
export function besselJ(n, x) {
  if (n === 0) return j0(x);
  if (n === 1) return j1(x);
  const ax = Math.abs(x);
  if (ax === 0) return 0;
  let ans;
  const tox = 2 / ax;
  if (ax > n) {
    let bjm = j0(ax), bj = j1(ax);
    for (let j = 1; j < n; j++) { const bjp = j * tox * bj - bjm; bjm = bj; bj = bjp; }
    ans = bj;
  } else {
    const m = 2 * ((n + Math.floor(Math.sqrt(160 * n))) >> 1);
    let jsum = false, bjp = 0, sum = 0, bj = 1;
    ans = 0;
    for (let j = m; j > 0; j--) {
      const bjm = j * tox * bj - bjp;
      bjp = bj; bj = bjm;
      if (Math.abs(bj) > 1e10) { bj *= 1e-10; bjp *= 1e-10; ans *= 1e-10; sum *= 1e-10; }
      if (jsum) sum += bj;
      jsum = !jsum;
      if (j === n) ans = bjp;
    }
    ans /= 2 * sum - bj;
  }
  return x < 0 && n & 1 ? -ans : ans;
}

// Zeros of J_m below jMax, by sign changes on a fine grid and bisection. Cached per order.
const zeroCache = new Map();
function besselZeros(m, jMax) {
  const hit = zeroCache.get(m);
  if (hit && hit.max >= jMax) return hit.z.filter((z) => z <= jMax);
  const z = [];
  let x = m + 0.3, prev = besselJ(m, x);
  while (x < jMax) {
    const x2 = x + 0.05, v = besselJ(m, x2);
    if (prev !== 0 && Math.sign(v) !== Math.sign(prev)) {
      let lo = x, hi = x2;
      const slo = Math.sign(prev);
      for (let k = 0; k < 44; k++) { const mid = 0.5 * (lo + hi); if (Math.sign(besselJ(m, mid)) === slo) lo = mid; else hi = mid; }
      z.push(0.5 * (lo + hi));
    }
    x = x2; prev = v;
  }
  zeroCache.set(m, { max: jMax, z });
  return z;
}

// ---------- head ----------

/*
 Head description (SI units):
   a radius, sigma areal density, E Young's modulus, h thickness, nu Poisson ratio,
   f01 target frequency of the (0,1) mode with air load (no body), sides: air-loaded sides (1 or 2),
   eta [eta0, eta1]: loss factor eta0 + eta1 sqrt(f / 1 kHz), jMax / fMax: highest mode kept.
 Air mass loading: the air moving with a mode of wavenumber k adds rho_air / k per unit area and side,
 so sigma_eff = sigma + sides rho_air a / j, which lowers the low modes most.
*/
const headCache = new Map();
export function headModes(head) {
  const key = JSON.stringify(head);
  if (headCache.has(key)) return headCache.get(key);
  const { a, sigma, E, h, nu = 0.4, f01, sides = 2, jMax = 48, fMax = 6000, mMax = 40 } = head;
  const D = (E * h ** 3) / (12 * (1 - nu * nu));
  const sEff = (j) => sigma + (sides * RHO_AIR * a) / j;
  const j01 = besselZeros(0, 3)[0], k01 = j01 / a;
  const T = Math.max(1, ((TAU * f01) ** 2 * sEff(j01) - D * k01 ** 4) / (k01 * k01));
  const modes = [];
  for (let m = 0; m <= mMax; m++) {
    const zs = besselZeros(m, jMax);
    if (!zs.length) break;
    for (let n = 0; n < zs.length; n++) {
      const j = zs[n], k = j / a, se = sEff(j);
      const f = Math.sqrt((T * k * k + D * k ** 4) / se) / TAU;
      if (f > fMax) break;
      const Jn = besselJ(m + 1, j);
      modes.push({
        m, n: n + 1, j, k, f, sEff: se,
        M: se * Math.PI * a * a * Jn * Jn * (m ? 0.5 : 1),
        // Net volume swept per unit modal displacement (m = 0), and the same measure as a multipole
        // strength for m > 0.
        A: (TAU * a * a * Math.abs(Jn)) / j,
        nu: m ? 0 : (TAU * a * a * Jn) / j,
      });
    }
  }
  modes.sort((p, q) => p.f - q.f);
  const res = { T, D, a, modes, head };
  headCache.set(key, res);
  return res;
}

// ---------- body air ----------

/*
 Acoustic modes of the body, each in stiffness form: P_j = kap_j (S_j - Y_j) with S_j the volume pushed
 in by the heads projected on the mode, and Y_j'' = w2_j (S_j - Y_j) - z_j Y_j'.
   tube: open at the bottom, quarter-wave modes, outflow weights from the pole expansion of 1/cos(kL).
   helmholtz: bowl and neck (djembe).
   closed: barrel with a second head, compliance plus half-wave modes along the barrel.
*/
export function cavityModes(c) {
  if (!c) return [];
  const out = [];
  const rc2 = RHO_AIR * C_AIR * C_AIR;
  if (c.type === 'tube') {
    const Leff = c.L + 0.6 * c.rb;
    for (let j = 1; j <= (c.count || 2); j++) {
      const w = ((2 * j - 1) * Math.PI * C_AIR) / (2 * Leff);
      out.push({ kap: (2 * rc2) / c.V, w2: w * w, z: w / c.Q, psiT: 1, psiB: 0, g: ((j & 1 ? 1 : -1) * 4) / ((2 * j - 1) * Math.PI) });
    }
  } else if (c.type === 'helmholtz') {
    const S = Math.PI * c.rn * c.rn, Leff = c.Ln + 1.45 * c.rn;
    const w = C_AIR * Math.sqrt(S / (c.V * Leff));
    out.push({ kap: rc2 / c.V, w2: w * w, z: w / c.Q, psiT: 1, psiB: 0, g: 1 });
    if (c.stem) {
      // The stem as a tube open at both ends adds a weaker resonance above the bass.
      const ws = (Math.PI * C_AIR) / Leff;
      out.push({ kap: (2 * rc2) / c.V * c.stem, w2: ws * ws, z: ws / c.Q, psiT: 1, psiB: 0, g: 0.3 });
    }
  } else if (c.type === 'closed') {
    out.push({ kap: rc2 / c.V, w2: 0, z: 0, psiT: 1, psiB: 1, g: 0 });
    for (let j = 1; j <= (c.count || 2); j++) {
      const w = (j * Math.PI * C_AIR) / c.L;
      out.push({ kap: (2 * rc2) / c.V, w2: w * w, z: w / c.Q, psiT: 1, psiB: j & 1 ? -1 : 1, g: 0 });
    }
  } else throw new Error(`unknown cavity ${c.type}`);
  return out;
}

// ---------- strike ----------

const etaOf = (eta, f) => eta[0] + eta[1] * Math.sqrt(f / 1000);
// Radiation of a compact source grows with ka and saturates above ka of about 1.
const radSat = (ka) => 1 / Math.sqrt(1 + 0.5 * ka * ka);

const BLK = 32;

function setRot(S, alpha, om, M, step) {
  for (let i = 0; i < om.length; i++) {
    const rr = Math.exp(-alpha[i] * step);
    S.cr[i] = rr * Math.cos(om[i] * step); S.ci[i] = rr * Math.sin(om[i] * step);
    S.bk[i] = step / (M[i] * om[i]);
  }
}

// Body air over one step h: from the head volumes cs[0], cs[1] to the head pressures cs[2], cs[3].
function airStep(air, h) {
  const { kap, w2, z, psiT, psiB, Y, Yv, cs } = air;
  let pt = 0, pb = 0;
  for (let j = 0; j < air.n; j++) {
    const Sj = psiT[j] * cs[0] + psiB[j] * cs[1];
    const P = kap[j] * (Sj - Y[j]);
    pt += psiT[j] * P; pb += psiB[j] * P;
    Yv[j] += h * (w2[j] * (Sj - Y[j]) - z[j] * Yv[j]);
    Y[j] += h * Yv[j];
  }
  cs[2] = pt; cs[3] = pb;
}

function backStep(bh, Pb) {
  const { zr, zi, cr, ci, bk, nu } = bh;
  let sb = 0;
  for (let i = 0; i < zr.length; i++) {
    const ar = zr[i], ai = zi[i];
    zr[i] = cr[i] * ar - ci[i] * ai - nu[i] * Pb * bk[i];
    zi[i] = ci[i] * ar + cr[i] * ai;
    sb += nu[i] * zi[i];
  }
  return sb;
}

function flowOut(air, bh) {
  let o = 0;
  for (let i = 0; i < bh.zr.length; i++) o += bh.W[i] * bh.om[i] * bh.zr[i];
  for (let j = 0; j < air.n; j++) o += air.g[j] * air.Yv[j];
  return o;
}

// Striker and head in contact (Hunt-Crossley), all modes, OS sub-steps per output sample. Ends once the
// striker has left the head and moves away.
function contact(S) {
  const { K, pc, om, zr, zi, cr, ci, bk, nu, W, back, air, OS, dt, mh, Kh, lam, aUp, maxA } = S;
  const out = new Float64Array(maxA), force = new Float64Array(maxA);
  let x = 0, v = S.v0, touched = false, apart = 0, nA = 0, Fpk = 0;
  const hold = Math.round(0.0004 * SR);
  for (let n = 0; n < maxA; n++) {
    let Fsum = 0;
    for (let s = 0; s < OS; s++) {
      let wc = 0, wv = 0;
      for (let i = 0; i < K; i++) { wc += pc[i] * zi[i]; wv += pc[i] * om[i] * zr[i]; }
      const d = x - wc;
      let F = 0;
      if (d > 0) { F = Kh * d * Math.sqrt(d) * (1 + lam * (v - wv)); if (F < 0) F = 0; touched = true; }
      Fsum += F;
      if (air.n) airStep(air, dt);
      const Pt = air.cs[2];
      let st = 0;
      for (let i = 0; i < K; i++) {
        const f = F * pc[i] - nu[i] * Pt;
        const ar = zr[i], ai = zi[i];
        zr[i] = cr[i] * ar - ci[i] * ai + f * bk[i];
        zi[i] = ci[i] * ar + cr[i] * ai;
        st += nu[i] * zi[i];
      }
      air.cs[1] = backStep(back, air.cs[3]);
      air.cs[0] = st;
      v -= dt * (F / mh + (touched ? aUp : 0));
      x += dt * v;
    }
    let o = flowOut(air, back);
    for (let i = 0; i < K; i++) o += W[i] * om[i] * zr[i];
    out[n] = o;
    const Fm = Fsum / OS;
    force[n] = Fm;
    if (Fm > Fpk) Fpk = Fm;
    nA = n + 1;
    if (touched && Fm === 0 && v < 0) { if (++apart > hold) break; } else apart = 0;
  }
  return { out, force, nA, Fpk };
}

// Modes that do not couple to the air, each on its own as long as it is audible.
function ringFree(S) {
  const { K, isC, zr, zi, om, W, alB, alphaP, tens, pr, out, nA, maxLen } = S;
  let eMax = 0;
  const amp = new Float64Array(K);
  for (let i = 0; i < K; i++) {
    amp[i] = Math.hypot(zr[i], zi[i]) * om[i] * om[i] * Math.abs(W[i]);
    if (amp[i] > eMax) eMax = amp[i];
  }
  if (!(eMax > 0)) return nA;
  const floor = eMax * 1.5e-5;
  let end = nA;
  for (let i = 0; i < K; i++) {
    if (isC[i] || amp[i] < floor) continue;
    const lim = Math.min(maxLen, Math.ceil((Math.log(amp[i] / floor) * SR) / alB[i]));
    let ar = zr[i], ai = zi[i];
    for (let b0 = 0, b = 0; b0 < lim; b0 += BLK, b++) {
      const w = om[i] * tens[b];
      const rr = Math.exp(-(alB[i] + pr[b] * alphaP[i]) / SR);
      const c1 = rr * Math.cos(w / SR), s1 = rr * Math.sin(w / SR), gw = W[i] * w;
      const e = Math.min(lim, b0 + BLK);
      for (let n = b0; n < e; n++) {
        const t = c1 * ar - s1 * ai;
        ai = s1 * ar + c1 * ai; ar = t;
        out[nA + n] += gw * ar;
      }
    }
    if (nA + lim > end) end = nA + lim;
  }
  return end;
}

// Axisymmetric modes, second head and body air together, sample by sample. The air and the second head
// are written out here instead of calling airStep and backStep: this loop runs for seconds of audio.
function ringCoupled(S) {
  const { C, zr, zi, om, M, W, nu, alB, alphaP, tens, pr, back, air, out, nA, maxLen } = S;
  const KC = C.length, KB = back.zr.length, nc = air.n, h = 1 / SR;
  const { kap, w2, z, psiT, psiB, g, Y, Yv } = air;
  const bzr = back.zr, bzi = back.zi, bcr = back.cr, bci = back.ci, bbk = back.bk, bnu = back.nu, bW = back.W, bom = back.om;
  const ccr = new Float64Array(KC), cci = new Float64Array(KC), cbk = new Float64Array(KC);
  let st = air.cs[0], sb = air.cs[1];
  let quiet = 0, pk = 0, n = 0, tb = 1;
  for (; n < maxLen; n++) {
    if (n % BLK === 0) {
      const b = n / BLK;
      tb = tens[b];
      for (let c = 0; c < KC; c++) {
        const i = C[c], w = om[i] * tb;
        const rr = Math.exp(-(alB[i] + pr[b] * alphaP[i]) / SR);
        // Re(z) holds velocity / w: keep the velocity when the stiffness changes.
        zr[i] *= (om[i] * (b > 0 ? tens[b - 1] : 1)) / w;
        ccr[c] = rr * Math.cos(w / SR); cci[c] = rr * Math.sin(w / SR); cbk[c] = 1 / (SR * M[i] * w);
      }
    }
    let pt = 0, pb = 0, o = 0;
    for (let j = 0; j < nc; j++) {
      const Sj = psiT[j] * st + psiB[j] * sb;
      const P = kap[j] * (Sj - Y[j]);
      pt += psiT[j] * P; pb += psiB[j] * P;
      Yv[j] += h * (w2[j] * (Sj - Y[j]) - z[j] * Yv[j]);
      Y[j] += h * Yv[j];
      o += g[j] * Yv[j];
    }
    st = 0;
    for (let c = 0; c < KC; c++) {
      const i = C[c], ar = zr[i], ai = zi[i];
      zr[i] = ccr[c] * ar - cci[c] * ai - nu[i] * pt * cbk[c];
      zi[i] = cci[c] * ar + ccr[c] * ai;
      st += nu[i] * zi[i];
      o += W[i] * om[i] * tb * zr[i];
    }
    sb = 0;
    for (let i = 0; i < KB; i++) {
      const ar = bzr[i], ai = bzi[i];
      bzr[i] = bcr[i] * ar - bci[i] * ai - bnu[i] * pb * bbk[i];
      bzi[i] = bci[i] * ar + bcr[i] * ai;
      sb += bnu[i] * bzi[i];
      o += bW[i] * bom[i] * bzr[i];
    }
    out[nA + n] += o;
    const ao = Math.abs(o);
    if (ao > pk) pk = ao;
    if (ao > 1e-6 * pk) quiet = 0; else if (++quiet > 2400) break;
  }
  return nA + n;
}

/*
 One strike. drum: { head, back, cavity, sides, dipole, split, splitJ, fCouple, glide, maxLen }.
 stroke: { rs, th, patch, mass, T0, e, vmax, lift, rest: [{ r, th, c, patch, when: 'start' | 'after' }],
           noise: [gain, fc, q, decay] }.
 opts: { vel, r (rng), tune (frequency factor), press (t) => 0..1, pressK, pressRest }.
*/
export function strike(drum, stroke, opts) {
  const { vel, r, tune = 1 } = opts;
  const H = headModes(drum.head), a = H.a;
  const cav = cavityModes(drum.cavity);
  const nc = cav.length;
  const fCouple = nc ? drum.fCouple || 1500 : 0;
  const split = drum.split ?? 0.004, splitJ = drum.splitJ ?? 16;
  const thS = stroke.th ?? 0;
  const rs = clamp(stroke.rs, 0, 0.985);
  const sigP = stroke.patch * (1.35 - 0.35 * vel);
  const press = opts.press || null;
  const pressK = opts.pressK || 0;
  const pRest = opts.pressRest || null;
  const p0 = press ? press(0) : 0;
  const tension0 = 1 + pressK * p0;

  // Mode entries: each degenerate pair split in two below splitJ, single entry aligned with the strike above.
  const E = [];
  const detune = drum.detune ?? 0.002;
  for (const md of H.modes) {
    const fBase = md.f * tune * (1 + detune * (2 * r() - 1));
    if (md.m > 0 && md.j < splitJ) {
      const d = split * (0.6 + 0.8 * r());
      E.push({ md, f: fBase * (1 - d / 2), th0: 0 });
      E.push({ md, f: fBase * (1 + d / 2), th0: Math.PI / (2 * md.m) });
    } else E.push({ md, f: fBase, th0: md.m ? thS : 0 });
  }
  const fCap = 0.44 * SR / Math.sqrt(1.35 * (1 + pressK));
  const list = E.filter((e) => e.f * Math.sqrt(tension0) < fCap);
  const K = list.length;

  const om = new Float64Array(K), M = new Float64Array(K), pc = new Float64Array(K), W = new Float64Array(K);
  const alpha = new Float64Array(K), alphaAfter = new Float64Array(K), alphaP = new Float64Array(K);
  const nu = new Float64Array(K), kk = new Float64Array(K);
  const coupled = [];
  const shape = (md, th0, rr, th) => besselJ(md.m, md.j * rr) * Math.cos(md.m * (th - th0));
  const blur = (md, s) => Math.exp(-0.5 * (md.k * s) ** 2);
  const sides = drum.sides ?? 2;
  for (let i = 0; i < K; i++) {
    const { md, f, th0 } = list[i];
    const w = TAU * f * Math.sqrt(tension0);
    om[i] = w; M[i] = md.M; kk[i] = md.k;
    pc[i] = shape(md, th0, rs, thS) * blur(md, sigP);
    const ka = (w / C_AIR) * a;
    const eff = md.m ? ka ** md.m / (1 + ka ** md.m) : drum.dipole ? ka / Math.sqrt(1 + ka * ka) : 1;
    // Listener in the room rather than at one point: modes with nodal diameters reach it with their
    // rms directivity and a fixed sign per mode, so the level does not hinge on the strike angle.
    const ang = md.m ? (((md.m * 7 + md.n * 13 + (th0 > 0 ? 5 : 0)) % 3 === 0 ? -1 : 1) * Math.SQRT1_2) : 1;
    // Harder strikes excite upper membrane modes more strongly than soft strikes (velocity-to-timbre).
    const fRatio = Math.max(1, f / (drum.head.f01 * tune));
    const vTilt = fRatio ** (-0.75 * (1 - vel));
    W[i] = (md.m ? md.A * ang : -md.nu) * eff * radSat(ka) * vTilt;
    const cRad = (sides * RHO_AIR * C_AIR * (w / C_AIR) ** 2 * (md.A * eff) ** 2) / (4 * Math.PI) * radSat(ka) ** 2;
    let al = (w * etaOf(drum.head.eta, f)) / 2 + cRad / (2 * md.M);
    let alA = 0;
    for (const d of stroke.rest || []) {
      const u = shape(md, th0, d.r, d.th ?? thS) * blur(md, d.patch ?? 0.02);
      const add = (d.c * u * u) / (2 * md.M);
      if (d.when === 'start') al += add; else alA += add;
    }
    if (pRest) {
      const u = shape(md, th0, pRest.r, pRest.th) * blur(md, pRest.patch);
      alphaP[i] = (pRest.c * u * u) / (2 * md.M);
    }
    alpha[i] = al; alphaAfter[i] = alA;
    if (md.m === 0 && f < fCouple) { nu[i] = md.nu; coupled.push(i); }
  }

  // Second head (taiko): only its axisymmetric modes, driven by the air pressure.
  let KB = 0, B = null;
  if (drum.back && nc) {
    const bm = headModes(drum.back).modes.filter((md) => md.m === 0 && md.f < fCouple);
    KB = bm.length;
    B = {
      om: Float64Array.from(bm, (md) => TAU * md.f * tune), M: Float64Array.from(bm, (md) => md.M),
      nu: Float64Array.from(bm, (md) => md.nu),
      alpha: Float64Array.from(bm, (md) => (TAU * md.f * tune * etaOf(drum.back.eta, md.f)) / 2),
      W: Float64Array.from(bm, (md) => -md.nu * (drum.backGain ?? 0.5) * radSat((TAU * md.f * tune / C_AIR) * a)),
    };
  } else B = { om: new Float64Array(0), M: new Float64Array(0), nu: new Float64Array(0), alpha: new Float64Array(0), W: new Float64Array(0) };

  // ---- phase A: contact, at OS times the sample rate ----
  const velCurve = 0.04 + 0.96 * vel ** 1.38;
  const v0 = Math.max(0.05, stroke.vmax * velCurve);
  const T0eff = stroke.T0 * (1.42 - 0.42 * vel);
  const Tc = T0eff * v0 ** -0.2;
  const OS = clamp(Math.ceil(48 / (Tc * SR)), 2, 16);
  const dt = 1 / (SR * OS);
  const zr = new Float64Array(K), zi = new Float64Array(K), cr = new Float64Array(K), ci = new Float64Array(K), bk = new Float64Array(K);
  for (let i = 0; i < K; i++) {
    const rr = Math.exp(-(alpha[i] + p0 * alphaP[i]) * dt);
    cr[i] = rr * Math.cos(om[i] * dt); ci[i] = rr * Math.sin(om[i] * dt);
    bk[i] = dt / (M[i] * om[i]);
  }
  const back = { zr: new Float64Array(KB), zi: new Float64Array(KB), cr: new Float64Array(KB), ci: new Float64Array(KB), bk: new Float64Array(KB), nu: B.nu, W: B.W, om: B.om };
  setRot(back, B.alpha, B.om, B.M, dt);
  const air = {
    n: nc, kap: Float64Array.from(cav, (c) => c.kap), w2: Float64Array.from(cav, (c) => c.w2), z: Float64Array.from(cav, (c) => c.z),
    psiT: Float64Array.from(cav, (c) => c.psiT), psiB: Float64Array.from(cav, (c) => c.psiB), g: Float64Array.from(cav, (c) => c.g),
    Y: new Float64Array(nc), Yv: new Float64Array(nc), cs: new Float64Array(4),
  };
  const A = contact({
    K, pc, om, zr, zi, cr, ci, bk, nu, W, back, air, OS, dt, v0, mh: stroke.mass,
    Kh: stroke.mass * (3.2145 / T0eff) ** 2.5, lam: (1.5 * (1 - (stroke.e ?? 0.4))) / v0,
    aUp: stroke.lift ? v0 / stroke.lift : 0, maxA: Math.round(0.03 * SR),
  });
  const nA = A.nA;

  // ---- tension modulation (Kirchhoff-Carrier) and the pressing hand, per block of 32 samples ----
  // Mean square slope of the head, <|grad w|^2> = sum q_k^2 k_k^2 (M_k / sigma_eff) / (pi a^2), time averaged.
  const g = drum.glide || 0;
  const maxLen = Math.round((drum.maxLen || 2) * SR);
  const nBlk = Math.ceil(maxLen / BLK) + 2;
  const tens = new Float64Array(nBlk).fill(1), pr = new Float64Array(nBlk);
  if (press) for (let b = 0; b < nBlk; b++) pr[b] = press((nA + b * BLK) / SR);
  if (g > 0 || press) {
    const slope = [];
    for (let i = 0; i < K; i++) {
      const q2 = zr[i] * zr[i] + zi[i] * zi[i];
      const sl = (0.5 * q2 * kk[i] * kk[i] * M[i]) / (list[i].md.sEff * Math.PI * a * a);
      if (sl > 0) slope.push([sl, Math.exp((-2 * (alpha[i] + alphaAfter[i]) * BLK) / SR)]);
    }
    slope.sort((p, q) => q[0] - p[0]);
    const top = slope.slice(0, 60);
    const coef = (g * (drum.head.E * drum.head.h)) / (2 * (1 - (drum.head.nu ?? 0.4)) * H.T);
    for (let b = 0; b < nBlk; b++) {
      let S = 0;
      for (const p of top) { S += p[0]; p[0] *= p[1]; }
      tens[b] = Math.sqrt((1 + pressK * pr[b] + Math.min(0.35, coef * S)) / tension0);
    }
  }

  // ---- phase B: free ringing at the sample rate ----
  const out = new Float64Array(maxLen + nA);
  out.set(A.out.subarray(0, nA));
  const isC = new Uint8Array(K);
  for (const i of coupled) isC[i] = 1;
  const alB = Float64Array.from(alpha, (x, i) => x + alphaAfter[i]);
  let end = ringFree({ K, isC, zr, zi, om, W, alB, alphaP, tens, pr, out, nA, maxLen });
  if (coupled.length) {
    const C = Int32Array.from(coupled);
    setRot(back, B.alpha, B.om, B.M, 1 / SR);
    end = Math.max(end, ringCoupled({ C, zr, zi, om, M, W, nu, alB, alphaP, tens, pr, back, air, out, nA, maxLen }));
  }

  // Pressure is the derivative of the radiated flow.
  const len = Math.min(out.length, end + 2);
  const y = out.subarray(0, len);
  for (let n = len - 1; n > 0; n--) y[n] = (y[n] - y[n - 1]) * SR;
  y[0] = 0;

  // Contact noise: the many heavily damped upper modes and the air squeezed out under the hand.
  const { force: forceA, Fpk } = A;
  if (stroke.noise && Fpk > 0) {
    const [gn, fc, q, dec] = stroke.noise;
    const nN = Math.min(len, nA + Math.round(dec * 8 * SR));
    const z = new Float64Array(nN);
    let pk = 0;
    for (let n = 0; n < Math.min(len, nA + Math.round(0.006 * SR)); n++) pk = Math.max(pk, Math.abs(y[n]));
    let e = 0;
    const dk = Math.exp(-1 / (dec * SR));
    for (let n = 0; n < nN; n++) {
      const f = n < nA ? forceA[n] / Fpk : 0;
      e = Math.max(f, e * dk);
      z[n] = (2 * r() - 1) * e;
    }
    const zb = biquad(biquad(z, 'bp', fc * (0.68 + 0.48 * vel) * (0.92 + 0.16 * r()), q), 'lp', 5000 + 5500 * vel, 0.7);
    const gz = gn * pk * (0.18 + 1.05 * vel ** 1.35);
    for (let n = 0; n < nN; n++) y[n] += gz * zb[n];
  }
  return { y, nA, Tc, v0 };
}

// In place: fourth-order Butterworth high-pass at 18 Hz against DC, and a velocity-responsive low-pass
// so soft hits stay warm and hard hits open up cleanly.
function sections(x, lpHz = 12000) {
  const secs = [['hp', 18, 0.5412], ['hp', 18, 1.3066], ['lp', lpHz, 0.7071]];
  for (const [type, f, q] of secs) {
    const w = (2 * Math.PI * f) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    const b0 = (type === 'hp' ? (1 + c) / 2 : (1 - c) / 2) / a0, b1 = (type === 'hp' ? -(1 + c) : 1 - c) / a0;
    const a1 = (-2 * c) / a0, a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = b0 * (x[i] + x2) + b1 * x1 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; x[i] = v;
    }
  }
  return x;
}

// Subtle warm room early reflections (3 taps) to soften direct-line dryness.
function earlyRoom(x, wet = 0.14) {
  const n = x.length;
  const taps = [
    [Math.round(0.0085 * SR), 0.52],
    [Math.round(0.0173 * SR), 0.32],
    [Math.round(0.0281 * SR), 0.18],
  ];
  const r = new Float64Array(n);
  for (const [d, g] of taps) {
    for (let i = d; i < n; i++) r[i] += g * x[i - d];
  }
  // Gently damp reflections with a 1-pole low-pass (~3.2 kHz).
  const a = Math.exp((-2 * Math.PI * 3200) / SR);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    lp = r[i] + a * (lp - r[i]);
    x[i] += wet * lp;
  }
  return x;
}

// Final shaping of a stroke: DC-free, subtle room air, smooth onset, tail trimmed to the audible part.
export function finish(y, gain, attack = 6, vel = 1, { tame = 0 } = {}) {
  const z = trimTail(y, -58);
  const vRef = Math.max(0.15, 0.04 + 0.96 * vel ** 1.38);
  for (let i = 0; i < z.length; i++) {
    let s = z[i] * gain;
    if (tame > 0) s = s / (1 + (tame * Math.abs(s)) / vRef);
    z[i] = s;
  }
  const lpHz = clamp(2000 + 10000 * vel ** 1.35, 1600, 12000);
  sections(z, lpHz);
  earlyRoom(z, 0.14);
  return edges(z, attack, Math.min(0.03 * SR, z.length * 0.2));
}

// Sum of strokes at sample offsets, each a Float64Array.
export function layer(parts) {
  let n = 0;
  for (const p of parts) n = Math.max(n, p.at + p.y.length);
  const out = new Float64Array(n);
  for (const p of parts) for (let i = 0; i < p.y.length; i++) out[p.at + i] += p.y[i] * (p.g ?? 1);
  return out;
}

/*
 Wooden shell struck on its edge (taiko ka, the frame of a bodhran): bending modes of a ring,
 f_n = c_L h / (2 pi R^2 sqrt(12)) n (n^2 - 1) / sqrt(n^2 + 1), each with an axial partner, driven by
 a half-sine contact force of duration T, plus a short click of the contact itself.
*/
export function shellClick({ R, h, E = 1e10, rho = 650, eta = 0.012, T, vel, r, fMax = 9000 }) {
  const cl = Math.sqrt(E / rho), base = (cl * h) / (TAU * R * R * Math.sqrt(12));
  const len = Math.round(0.5 * SR);
  const y = new Float64Array(len);
  const nT = Math.max(2, Math.round(T * SR));
  const F = Float64Array.from({ length: nT }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / nT) / nT);
  for (let n = 2; n < 60; n++) {
    const f = base * (n * (n * n - 1)) / Math.sqrt(n * n + 1) * (1 + 0.01 * (2 * r() - 1));
    if (f > fMax) break;
    for (const [ff, ga] of [[f, 1], [f * (1.35 + 0.1 * r()), 0.5]]) {
      if (ff > fMax) continue;
      const vAmp = 0.04 + 0.96 * vel ** 1.38;
      // Every ring mode takes the same velocity from a point impulse; radiated pressure grows with f.
      const A = vAmp * ga * (0.6 + 0.8 * r()) * (ff / 1000);
      const al = (TAU * ff * (eta + 0.004 * Math.sqrt(ff / 1000))) / 2;
      const lim = Math.min(len, Math.ceil((Math.log(1e5) * SR) / al));
      const c1 = Math.exp(-al / SR) * Math.cos((TAU * ff) / SR), s1 = Math.exp(-al / SR) * Math.sin((TAU * ff) / SR);
      let ar = 0, ai = 0;
      for (let i = 0; i < lim; i++) {
        const t = c1 * ar - s1 * ai;
        ai = s1 * ar + c1 * ai; ar = t + (i < nT ? A * F[i] : 0);
        y[i] += ar;
      }
    }
  }
  const z = new Float64Array(nT + Math.round(0.004 * SR));
  for (let i = 0; i < z.length; i++) z[i] = (2 * r() - 1) * (i < nT ? Math.sin((Math.PI * i) / nT) : Math.exp(-(i - nT) / (0.0007 * SR)));
  const zb = biquad(z, 'bp', 2600 + 600 * r(), 0.9);
  let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v));
  for (let i = 0; i < zb.length; i++) y[i] += 0.6 * pk * zb[i];
  return y;
}
