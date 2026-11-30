import { SR, rng } from '../../lib/audio.mjs';
import { OnePoleLP, OnePoleHP, Biquad, Delay, Wander, phaseDelay, decimate } from '../trumpet/dsp.mjs';
import { NonlinearSlice } from '../trumpet/bore.mjs';

// Lip-valve brass voice shared by horn, flugelhorn and alphorn. The bore is a delay loop whose
// round trip lasts `partial / f`, so its resonances sit at multiples of the pedal F = f / partial.
// The bell reflects below its cutoff (low-pass) and radiates the rest (complementary high-pass).
// A chain of slices with amplitude-dependent sound speed steepens loud waves into shocks.

const RHO = 1.2, C = 343;
const SLICES = 8, SLICE_LEN = 12;
export const OS = 2, RS = SR * OS;

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function makeFilter([kind, fc, q, db], sr = RS) {
  if (kind === 'lp1') return new OnePoleLP(fc, sr);
  if (kind === 'hp1') return new OnePoleHP(fc, sr);
  if (kind === 'lp') return Biquad.lowpass(fc, q, sr);
  if (kind === 'peak') return Biquad.peak(fc, q, db, sr);
  throw new Error(`unknown filter ${kind}`);
}

/**
 * P: bore and lip data (see the instrument presets). f: played frequency in Hz, partial: index of
 * the bore resonance the lips lock to, corr(v): measured pitch offset in cents to undo.
 * v0/v1: velocity at start and end. tongue 0..1. Returns mono at SR, unscaled except for P.gain.
 */
export function lipVoice({ P, f, partial, v0, v1, duration, seed, vibrato, tongue, corr, fTop }) {
  const F = f / partial;
  const w = 2 * Math.PI * f / RS;
  const ZC = RHO * C / (Math.PI * P.boreR ** 2);
  const bellLp = Biquad.lowpass(P.bellFc, P.bellQ, RS);
  const pedalHp = new OnePoleHP(F * 0.5, RS);
  const filterDelay = phaseDelay([bellLp, pedalHp], w);
  const baseLoop = partial * RS / f;

  const beta = P.nlLen * 1.2 / (RHO * C ** 3) * RS / SLICES;
  const slices = Array.from({ length: SLICES }, () => new NonlinearSlice(SLICE_LEN, beta));
  const fwd = SLICES * SLICE_LEN;
  const ret = new Delay(Math.ceil(baseLoop * 1.1) + 16);

  // On high partials the resonances crowd together; a lip tuned well below the note would sit
  // closer to the partial beneath. `lamN` moves the lip resonance towards the note there.
  const lam = P.lamN ? Math.max(P.lam, 1 - P.lamN / partial) : P.lam;
  const wl0 = 2 * Math.PI * f * lam;
  const mu = P.stiff / (wl0 * wl0);
  const qLip = P.qLip + (P.qHi || 0) * Math.max(0, partial - 4) / 8;

  const tg = tongue;
  const release = 0.045 + 0.03 * (1 - tg);
  const tail = 0.3 + 8 / f;
  const total = Math.round((duration + tail) * RS);
  const noteEnd = Math.round(duration * RS);
  const pitchScale = 1 + P.pSlope * Math.log2(f / P.fRef) * 12;
  const pressure = (v) => (P.p0 + P.p1 * v ** 2.2) * Math.max(0.3, pitchScale);
  const rand = rng(seed >>> 0 || 1);
  const wanderP = new Wander(rand, 2.5, RS), wanderL = new Wander(rand, 1.2, RS);
  const turbHp = new OnePoleHP(P.noiseLo, RS), turbLp = new OnePoleLP(P.noiseHi, RS);
  const vibDepth = vibrato === undefined ? (duration > 0.8 ? P.vib : 0) : vibrato;
  const vibRate = P.vibRate + 0.5 * (rand() - 0.5);
  const vibDelay = Math.min(0.6, duration * 0.4);

  const hp1 = new OnePoleHP(14, RS), hp2 = new OnePoleHP(14, RS), outLp = new OnePoleLP(P.outLp || 9000, RS);
  const rad = (P.rad || []).map((d) => makeFilter(d));
  const dynLp = P.dynLp ? new OnePoleLP(P.dynLp[0], RS) : null;
  const wanderPAmt = P.wanderP ?? 0.01;
  const wanderLAmt = P.wanderL ?? 0.0012;
  const boreDrift = P.boreDrift ?? 0;
  const breathMod = P.breathMod ?? 0;
  const breathRate = 1.7 + 0.7 * rand();
  const breathPhase = 2 * Math.PI * rand();
  const out = new Float64Array(total);

  let pm = 0, damp = 1, yv = 0, envBloom = 0;
  const attackTc = P.attack + 0.03 * (1 - tg);
  const bloomAlpha = 1 - Math.exp(-1 / (Math.max(0.05, attackTc * 1.8) * RS));
  let y = (0.5 + (P.kick - 0.5) * tg) * pressure(v0) / P.stiff;
  const kOut = P.gain * 1e-4 * (fTop / f) ** P.tilt;
  const clampV = (v) => Math.max(0.05, Math.min(1, v));
  let corrV = -1, scale = 1;
  for (let i = 0; i < total; i++) {
    const t = i / RS;
    const vNow = clampV(v0 + (v1 - v0) * (duration > 0 ? smooth(t / duration) : 1));
    if ((i & 63) === 0 && vNow !== corrV) { corrV = vNow; scale = 2 ** (-corr(vNow) / 1200); }
    const sounding = i < noteEnd;
    const target = sounding ? pressure(vNow) * (1 + tg * P.over * Math.exp(-t / 0.035)) : 0;
    const vib = vibDepth ? vibDepth * smooth((t - vibDelay) / 0.5) * Math.sin(2 * Math.PI * vibRate * t) : 0;
    const breath = breathMod ? breathMod * Math.sin(2 * Math.PI * breathRate * t + breathPhase) * smooth(t / 0.2) : 0;
    const wp = wanderP.tick();
    const wlDrift = wanderL.tick();
    pm += (target * (1 + wanderPAmt * wp + 0.03 * vib + breath) - pm) * (1 - Math.exp(-1 / ((sounding ? attackTc : release) * RS)));
    envBloom += ((sounding ? 1 : 0.45) - envBloom) * bloomAlpha;
    // After the release the closed, relaxed lips absorb part of each returning wave.
    if (!sounding) damp += (0.6 - damp) * (1 - Math.exp(-1 / (0.05 * RS)));

    const effScale = boreDrift ? scale * (1 + boreDrift * wlDrift) : scale;
    const pminus = damp * ret.read(Math.max(2, baseLoop / effScale - filterDelay - fwd));
    const h = y > 0 ? y : 0;
    const k = P.lipW * h * Math.sqrt(2 / RHO);
    const a = pm - 2 * pminus;
    let u = 0;
    if (k > 0) {
      const r = Math.sqrt(k * k * ZC * ZC + 4 * Math.abs(a));
      u = 2 * k * a / (k * ZC + r);
    }
    u *= 1 + P.noise * turbLp.tick(turbHp.tick(rand() * 2 - 1)) * 3;
    const p = 2 * pminus + ZC * u;
    const pplus = pminus + ZC * u;

    const wl = wl0 * effScale * (1 + wanderLAmt * wlDrift + 0.05 * vib);
    yv += ((pm - p) / mu - (wl / qLip) * yv - wl * wl * y) / RS;
    y += yv / RS;

    let s = pplus;
    for (let j = 0; j < SLICES; j++) s = slices[j].tick(s);
    const lp = bellLp.tick(s);
    ret.write(P.gR * pedalHp.tick(lp));
    let o = hp2.tick(hp1.tick(s - lp + P.lowRad * lp));
    for (const r of rad) o = r.tick(o);
    if (dynLp) {
      if ((i & 31) === 0) {
        const [loFc, hiFc] = P.dynLp;
        const track = (P.dynLpTrack || 0) * f;
        const mod = 1 + 0.18 * wp + 0.12 * breath;
        const fc = Math.max(220, (loFc + (hiFc + track - loFc) * vNow ** 1.9) * (0.55 + 0.45 * envBloom) * mod);
        dynLp.set(fc);
      }
      o = dynLp.tick(o);
    }
    if (breathMod) o *= 1 + 1.1 * breath + 0.03 * wp;
    out[i] = outLp.tick(o) * kOut;
  }
  const y48 = decimate(out, OS);
  if (P.roomWet) {
    const erD1 = Math.round(0.014 * SR), erD2 = Math.round(0.024 * SR), erD3 = Math.round(0.037 * SR);
    const erLp = new OnePoleLP(P.roomDamp || 1600, SR);
    const dryCopy = Float64Array.from(y48);
    for (let i = 0; i < y48.length; i++) {
      const r1 = i >= erD1 ? dryCopy[i - erD1] : 0;
      const r2 = i >= erD2 ? dryCopy[i - erD2] : 0;
      const r3 = i >= erD3 ? dryCopy[i - erD3] : 0;
      y48[i] = dryCopy[i] + P.roomWet * erLp.tick(0.55 * r1 - 0.42 * r2 + 0.32 * r3);
    }
  }
  const fin = Math.min(y48.length, 24), fout = Math.min(y48.length, Math.round(0.006 * SR));
  for (let i = 0; i < fin; i++) y48[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / fin);
  for (let i = 0; i < fout; i++) y48[y48.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / fout);
  y48[0] = 0; y48[y48.length - 1] = 0;
  return y48;
}

// Shared input checks in the style of the other instruments.
export function checker(name) {
  const num = (key, x, def, lo, hi) => {
    if (x === undefined || x === null) return def;
    if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error(`${name}: ${key} must be a finite number, got ${x}`);
    return Math.max(lo, Math.min(hi, x));
  };
  const velocity = (x) => {
    if (Array.isArray(x)) {
      const vs = x.length ? x : [0.8];
      const a = num('velocity start', vs[0], 0.8, 0.05, 1);
      return [a, num('velocity end', vs[vs.length - 1], a, 0.05, 1)];
    }
    const v = num('velocity', x, 0.8, 0.05, 1);
    return [v, v];
  };
  const tongue = (x) => {
    if (x === undefined || x === null || x === true) return 1;
    if (x === false) return 0;
    return num('tongue', x, 1, 0, 1);
  };
  const choice = (key, x, list, def) => {
    if (x === undefined || x === null) return def;
    if (typeof x !== 'string' || !list.includes(x)) throw new Error(`${name}: unknown ${key} ${x}, use one of ${list.join(', ')}`);
    return x;
  };
  return { num, velocity, tongue, choice };
}

// Generic tuning table: rows per preset and note, columns per velocity in VS.
export function tableLookup(TABLE, VS) {
  return (preset, midi, v) => {
    const t = TABLE[preset];
    if (!t) return 0;
    const row = t.cents[Math.max(t.lo, Math.min(t.hi, Math.round(midi))) - t.lo];
    if (!row) return 0;
    if (v <= VS[0]) return row[0];
    for (let i = 1; i < VS.length; i++) if (v <= VS[i]) return row[i - 1] + (v - VS[i - 1]) / (VS[i] - VS[i - 1]) * (row[i] - row[i - 1]);
    return row[VS.length - 1];
  };
}
