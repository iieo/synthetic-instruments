import { SR, rng } from '../../lib/audio.mjs';
import { OnePoleLP, OnePoleHP, Biquad, Delay, Wander, phaseDelay } from '../trumpet/dsp.mjs';
import { decimate } from '../synth/dsp.mjs';

// Double-reed voice on a truncated cone, shared by bassoon and bagpipe chanter. The cone is
// modelled as in the oboe: a main tube (reed to open end, with an optional register hole) in
// parallel with a short open tube as long as the missing cone tip. Both branches see the reed
// through the impedance 1/2, so the resonances lie at all multiples of c / 2(L + x0).
// The fingering may change during the note (`segments`), which the bagpipe uses for grace notes.

export const OS = 2, RS = SR * OS;
const C = 343;

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Flow through the reed slit for opening k = zeta h when the bore presents impedance z:
// u = k sign(D) sqrt|D| with D = A - z u, solved in closed form.
export function reedFlow(A, k, z) {
  if (k <= 0) return 0;
  const k2 = k * k, b = z * k2, c = k2 * Math.abs(A);
  const u = 2 * c / (b + Math.sqrt(b * b + 4 * c));
  return A >= 0 ? u : -u;
}

// New reed resonance for a new fingering; the blades keep their position and speed.
function retune(old, fc, q) {
  const f = Biquad.lowpass(fc, q, RS);
  f.x1 = old.x1; f.x2 = old.x2; f.y1 = old.y1; f.y2 = old.y2;
  return f;
}

// Delay lengths (samples at RS) of the parallel-cone bore for frequency f on resonance `mode`.
function boreLengths(P, f, mode, stretch, midi) {
  const w = 2 * Math.PI * f / RS;
  const endLp = new OnePoleLP(P.latticeFc + P.latticeSlope * (midi - P.nominal[0]), RS);
  const endHp = new OnePoleHP(P.endHp, RS);
  const apexLp = new OnePoleLP(P.apexFc, RS);
  const total = mode * RS / (2 * f) * stretch;
  const ta = Math.min(P.x0 / C * RS, P.apexMax * total);
  const tau = phaseDelay([endLp, endHp], w) + phaseDelay([apexLp], w);
  const main = total - ta - tau / 2;
  const d1 = mode === 1 ? main / 2 : Math.max(2, (RS / (2 * f) * stretch - ta) * P.holePos);
  const d2 = Math.max(2, main - d1);
  const holeK = mode === 1 ? 0 : P.holeK * (2 * Math.PI * f / mode) / RS;
  return { ta, d1, d2, holeK, endFc: endLp, f };
}

/**
 * P: bore and reed data. segments: [{ t, f, mode, midi, cents }] fingerings from time t on
 * (the first at t = 0). v0/v1: velocity at start and end. articulation: 'tongue' | 'legato'
 * (bagpipes always start legato: no tongue reaches the reed). Returns mono at SR, unscaled.
 */
export function reedVoice({ P, segments, v0, v1, duration, seed, vibrato, articulation, breath }) {
  // The lowest register speaks faster with the reed resonance closer to the note.
  const ratio = (s) => (s.mode === 1 && P.second && s.midi < P.second ? P.reedRatioLow : P.reedRatio);
  const segs = segments.map((s) => ({ ...s, rr: ratio(s), L: boreLengths(P, s.f, s.mode, 2 ** (s.cents / 1200), s.midi) }));
  const maxLen = Math.max(...segs.map((s) => s.L.d1 + s.L.d2)) * 1.1 + 16;
  const A = new Delay(Math.ceil(2 * Math.max(...segs.map((s) => s.L.ta))) + 8);
  const M1f = new Delay(Math.ceil(maxLen)), M1b = new Delay(Math.ceil(maxLen));
  const M2f = new Delay(Math.ceil(maxLen)), M2b = new Delay(Math.ceil(maxLen));
  let uh = 0;

  const tongued = articulation === 'tongue';
  const release = tongued ? 0.045 : 0.06, ring = P.ring;
  const n = Math.round((duration + release + ring) * RS);
  const noteEnd = Math.round(duration * RS), relN = Math.round(release * RS);
  const atkN = Math.round((tongued ? 0.012 : P.legatoAttack) * RS);
  const tongueAt = tongued ? Math.round(P.tongueAt * RS) : 0;
  const tongueN = Math.round((tongued ? P.tongueN : 0.012) * RS);
  const f0 = segs[0].f;
  const kick = P.kick * Math.max(0, Math.min(1, (P.nominal[0] + 24 - segs[0].midi) / 18)) * (tongued ? 1 : 0.6);
  const vFn = (t) => v0 + (v1 - v0) * (duration > 0 ? smooth(t / duration) : 1);
  const gammaOf = (v) => P.gamma[0] + (P.gamma[1] - P.gamma[0]) * v;
  const zeta0 = P.zeta;

  const rand = rng(seed >>> 0 || 1);
  const turbHp = new OnePoleHP(P.turb[0], RS), turbLp = new OnePoleLP(P.turb[1], RS);
  const wanderG = new Wander(rand, 1.5, RS), wanderP = new Wander(rand, 0.7, RS);
  const vibDepth = vibrato === undefined ? (duration > 0.6 ? P.vib : 0) : vibrato;
  const vibRate = P.vibRate + 0.6 * rand();
  const vibDelay = Math.min(0.45, duration * 0.3);

  const formants = P.formant.map(([fc, q, db]) => Biquad.peak(fc, q, db, RS));
  const outHp = new OnePoleHP(P.radHp, RS), outLp = new OnePoleLP(P.lp, RS), outLp2 = new OnePoleLP(P.lp * 1.6, RS);
  const dynLp = P.dynLp ? new OnePoleLP(P.dynLp[0], RS) : null;
  const dynLp2 = P.dynLp ? new OnePoleLP(P.dynLp[0] * 1.3, RS) : null;
  const breathMod = P.breathMod || 0;
  const breathRate = 1.6 + 0.6 * rand(), breathPhase = 2 * Math.PI * rand();
  const breathLp = new OnePoleLP(3500, RS), breathHp = new OnePoleHP(900, RS);
  const apexLp = new OnePoleLP(P.apexFc, RS);
  const endHp = new OnePoleHP(P.endHp, RS);
  const endLp = new OnePoleLP(1000, RS);
  let reed = Biquad.lowpass(segs[0].rr * f0, P.reedQ, RS);
  const g = P.wallLoss;

  // Fingering changes glide over `slide` seconds: lengths follow a smoothstep, the reed resonance
  // and the end filter jump when the new fingering is half way there.
  const slideN = Math.max(1, Math.round(P.slide * RS));
  let si = 0, cur = segs[0].L, prev = cur, segStart = 0, switched = true;
  endLp.a = cur.endFc.a;
  const out = new Float64Array(n);
  let prevVel = 0, dpPrev = 0, envBloom = 0;
  const bloomAlpha = 1 - Math.exp(-1 / (0.065 * RS));
  for (let i = 0; i < n; i++) {
    const t = i / RS;
    if (si + 1 < segs.length && t >= segs[si + 1].t) {
      prev = { ...cur }; si++; segStart = i; switched = false;
    }
    const target = segs[si].L;
    const x = smooth((i - segStart) / slideN);
    if (x < 1) {
      cur = {
        ta: prev.ta + (target.ta - prev.ta) * x, d1: prev.d1 + (target.d1 - prev.d1) * x,
        d2: prev.d2 + (target.d2 - prev.d2) * x, holeK: prev.holeK + (target.holeK - prev.holeK) * x,
      };
      if (!switched && x >= 0.5) {
        switched = true;
        reed = retune(reed, segs[si].rr * segs[si].f, P.reedQ);
        endLp.a = target.endFc.a;
      }
    } else if (cur !== target) {
      cur = target;
      if (!switched) { switched = true; reed = retune(reed, segs[si].rr * segs[si].f, P.reedQ); endLp.a = target.endFc.a; }
    }
    const { ta, d1, d2, holeK } = cur;

    let env = i < atkN ? 0.5 - 0.5 * Math.cos(Math.PI * i / atkN) : 1;
    if (i >= noteEnd) env *= i - noteEnd >= relN ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (i - noteEnd) / relN);
    envBloom += ((i < noteEnd ? 1 : 0.5) - envBloom) * bloomAlpha;
    const vib = vibDepth ? vibDepth * smooth((t - vibDelay) / 0.5) * Math.sin(2 * Math.PI * vibRate * t) : 0;
    const nz = turbLp.tick(turbHp.tick(rand() * 2 - 1));
    const vNow = vFn(t);
    const gamma0 = gammaOf(vNow);
    const wg = wanderG.tick();
    const brMod = breathMod ? breathMod * Math.sin(2 * Math.PI * breathRate * t + breathPhase) * smooth(t / 0.2) : 0;
    const gamma = env * gamma0 * (1 + 0.012 * wg + 0.1 * vib + kick * Math.exp(-t / P.kickT));
    const open = smooth((i - tongueAt) / tongueN);
    const pitch = 1 + 0.0007 * wanderP.tick() + 0.016 * vib;

    const a1 = M1b.read(d1);
    const a2 = -P.apexLoss * apexLp.tick(A.read(2 * ta));
    // Reed blades with the lips on them: a damped mass-spring tuned a little above the note,
    // driven by the pressure difference of the previous sample. xr = 1 closes the slit.
    const xr = reed.tick(dpPrev);
    const h = Math.max(0, 1 - xr) * open;
    let u = reedFlow(gamma - a1 - a2, zeta0 * h, 0.5);
    u *= 1 + 0.06 * breath * nz * Math.min(1, 2 * gamma);
    const p = a1 + a2 + 0.5 * u;
    dpPrev = gamma - p;
    M1f.write(p - a1);
    A.write(p - a2);

    const b1 = M1f.read(d1), b2 = M2b.read(d2 / pitch);
    const pj = (b1 + b2 - 0.5 * uh) / (1 + 0.5 * holeK);
    uh = 0.9995 * uh + holeK * pj;
    M1b.write(pj - b1);
    M2f.write(pj - b2);

    const xe = M2f.read(d2 / pitch);
    const refl = -g * endHp.tick(endLp.tick(xe));
    M2b.write(refl);
    // Bell: flow leaving the end; tone holes: the part the lattice does not reflect.
    const vel = xe - refl + P.leak * (xe + refl / g);
    let o = vel - prevVel;
    prevVel = vel;
    o += 0.004 * breath * breathLp.tick(breathHp.tick(rand() * 2 - 1)) * env * Math.min(1, gamma0 * 2);
    for (const fm of formants) o = fm.tick(o);
    o = outLp2.tick(outLp.tick(outHp.tick(o)));
    if (dynLp) {
      if ((i & 31) === 0) {
        const [loFc, hiFc] = P.dynLp;
        const fc = Math.max(180, (loFc + (hiFc - loFc) * vNow ** 1.9) * (0.65 + 0.35 * envBloom) * (1 + 0.14 * wg + 0.12 * brMod));
        dynLp.set(fc);
        dynLp2.set(fc * 1.3);
      }
      o = dynLp2.tick(dynLp.tick(o));
    }
    if (breathMod) o *= 1 + brMod + 0.02 * wg;
    out[i] = o;
  }
  const y = decimate(out, OS);
  if (P.roomWet) {
    const erD1 = Math.round(0.012 * SR), erD2 = Math.round(0.022 * SR), erD3 = Math.round(0.035 * SR);
    const erLp = new OnePoleLP(P.roomDamp || 1700, SR);
    const dry = Float64Array.from(y);
    for (let i = 0; i < y.length; i++) {
      const r1 = i >= erD1 ? dry[i - erD1] : 0;
      const r2 = i >= erD2 ? dry[i - erD2] : 0;
      const r3 = i >= erD3 ? dry[i - erD3] : 0;
      y[i] = dry[i] + P.roomWet * erLp.tick(0.55 * r1 - 0.42 * r2 + 0.32 * r3);
    }
  }
  return y;
}

// Cylindrical pipe closed by a single beating cane reed: the bagpipe drone. The closed end makes
// a quarter-wave resonator with mostly odd harmonics, the reed beats against its bed every cycle.
export function droneVoice({ f, duration, seed, gamma, zeta, cents = 0, reedFc = 2500, endFc = 3000, outFc = 5000, loss = 0.96, attack = 0.25 }) {
  const n = Math.round((duration + 0.3) * RS);
  const endLp = new OnePoleLP(endFc, RS), endHp = new OnePoleHP(20, RS);
  const w = 2 * Math.PI * f / RS;
  const tau = phaseDelay([endLp, endHp], w);
  // Round trip of a closed-open pipe: 1 / (2f), and the reflection at the open end inverts.
  const len = Math.max(4, RS / (2 * f) * 2 ** (cents / 1200) - tau);
  const line = new Delay(Math.ceil(len) + 8);
  // The drone reed is light and stiff, its own resonance lies far above the pipe's: it follows
  // the pressure difference almost at once.
  const reed = new OnePoleLP(reedFc, RS);
  // The wide bush at the top of the drone smooths the sharpest edges of the beating reed.
  const outLp = new OnePoleLP(outFc, RS);
  const rand = rng(seed >>> 0 || 1);
  const wander = new Wander(rand, 0.8, RS);
  const turbHp = new OnePoleHP(500, RS), turbLp = new OnePoleLP(4000, RS);
  const atkN = Math.round(attack * RS), noteEnd = Math.round(duration * RS), relN = Math.round(0.12 * RS);
  const out = new Float64Array(n);
  let dpPrev = 0, prevT = 0;
  for (let i = 0; i < n; i++) {
    let env = i < atkN ? smooth(i / atkN) : 1;
    if (i >= noteEnd) env *= i - noteEnd >= relN ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (i - noteEnd) / relN);
    const g = env * gamma * (1 + 0.006 * wander.tick());
    const a = line.read(len);
    const xr = reed.tick(dpPrev);
    const h = Math.max(0, 1 - xr);
    let u = reedFlow(g - 2 * a, zeta * h, 1);
    u *= 1 + 0.03 * turbLp.tick(turbHp.tick(rand() * 2 - 1));
    const p = 2 * a + u;
    dpPrev = g - p;
    const b = p - a;
    const r = endHp.tick(endLp.tick(b));
    line.write(-loss * r);
    // What the open end does not reflect leaves the pipe; the radiated sound is its derivative.
    const tr = b - loss * r;
    out[i] = outLp.tick(tr - prevT);
    prevT = tr;
  }
  return decimate(out, OS);
}
