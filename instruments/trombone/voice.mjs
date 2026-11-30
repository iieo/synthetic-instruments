import { SR, rng } from '../../lib/audio.mjs';
import { OnePoleLP, OnePoleHP, Biquad, Delay, Wander, decimate } from '../trumpet/dsp.mjs';
import { NonlinearSlice } from '../trumpet/bore.mjs';
import { tuningCents } from './tuning.mjs';
import { PEDAL, slideMetres } from './slide.mjs';

const RHO = 1.2, C = 343;
const BORE_R = 0.0069;                         // slide tube radius in metres
const ZC = RHO * C / (Math.PI * BORE_R ** 2);
const LIP_W = 0.012;
const NL_BASE = 1.5;                           // cylindrical length with the slide closed
const SLICES = 8, SLICE_LEN = 12;
export const OS = 2, RS = SR * OS;
const F1 = 440 * 2 ** ((PEDAL - 69) / 12);
const BLOCK = 16;

export const tune = {
  lam: 0.88, qLip: 5, mu: 3, fRef: 262, muExp: 1.5,
  gR: 0.94, bellFc: 800, bellQ: 0.5,
  p0: 600, p0Exp: 1.2, p1: 11000, pExp: 0.2,
  kick: 0.85, over: 0.1,
  noise: 0.016,
  correct: true,
};

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// One-pole high-pass whose corner can move (it follows the pedal resonance as the slide moves).
class MovingHP {
  constructor() { this.a = 0; this.x1 = 0; this.y = 0; }
  set(fc) { this.a = Math.exp(-2 * Math.PI * fc / RS); }
  tick(x) { this.y = 0.5 * (1 + this.a) * (x - this.x1) + this.a * this.y; this.x1 = x; return this.y; }
  phase(w) {
    const a = this.a, nr = 1 - Math.cos(w), ni = Math.sin(w), dr = 1 - a * Math.cos(w), di = a * Math.sin(w);
    return Math.atan2(ni * dr - nr * di, nr * dr + ni * di);
  }
}

const biquadPhase = (f, w) => { const [re, im] = f.resp(w); return Math.atan2(im, re); };

/**
 * Core lip/bore simulation. plan.s(t): slide in semitones, plan.n(t): lip partial.
 * v0/v1: velocity at start and end of the note. Returns mono at SR, unscaled.
 */
export function play({ plan, v0, v1, duration, seed, vibrato, tongue, muteFilters = [], correct = tune.correct }) {
  const T = tune;
  const clampV = (v) => Math.max(0.05, Math.min(1, v));
  const rand = rng(seed);
  const tg = tongue;
  const release = 0.04 + 0.03 * (1 - tg), tail = 0.3;
  const total = Math.round((duration + tail) * RS);
  const noteEnd = Math.round(duration * RS);

  const bellLp = Biquad.lowpass(T.bellFc, T.bellQ, RS);
  const pedalHp = new MovingHP();
  const slices = Array.from({ length: SLICES }, () => new NonlinearSlice(SLICE_LEN, 0));
  const fwd = SLICES * SLICE_LEN;
  const ret = new Delay(Math.ceil(RS / (F1 * 2 ** (-6.6 / 12)) * 1.05) + 16);

  const wanderP = new Wander(rand, 2.2, RS), wanderL = new Wander(rand, 1.4, RS);
  const turbHp = new OnePoleHP(260, RS), turbLp = new OnePoleLP(2100, RS);
  const vibDepth = vibrato === undefined ? (duration > 0.6 ? 0.55 : 0) : vibrato;
  const vibRate = 4.8 + 0.6 * (rand() - 0.5);
  const vibDelay = Math.min(0.4, duration * 0.28);
  const breathRate = 1.7 + 0.7 * rand();
  const breathPhase = 2 * Math.PI * rand();
  const outHp = new OnePoleHP(170, RS);
  const bodyPeak = Biquad.peak(500, 0.8, 6.0, RS);
  const radDyn = new OnePoleLP(800, RS);
  const outLp = new OnePoleLP(4500, RS);
  const out = new Float64Array(total);
  const lowRad = 0.0;

  // Block-rate control values, linearly interpolated per sample.
  const ctl = (t, v) => {
    const s = plan.s(t), n = plan.n(t);
    const F = F1 * 2 ** (-s / 12);
    const f = n * F;
    const corr = correct ? tuningCents(n, s, v) : 0;
    const k = 2 ** (-corr / 1200);
    pedalHp.set(F * 0.5);
    const w = 2 * Math.PI * f / RS;
    const fd = -(biquadPhase(bellLp, w) + pedalHp.phase(w)) / w;
    const len = Math.max(fwd + 4, RS / (F * k) - fd - fwd);
    return { len, logN: Math.log(n), F: F * k, s, f };
  };

  const p0 = ctl(0, clampV(v0));
  const radLp2 = Biquad.lowpass(Math.min(1800, Math.max(920, p0.f * 3.8 + 200)), 0.6, RS);
  const pressure = (v, f) => T.p0 * (f / 116.5) ** T.p0Exp + T.p1 * v ** 2.2 * (f / 116.5) ** T.pExp;
  const muOf = (f) => T.mu * (T.fRef / f) ** T.muExp;
  let logN = p0.logN, pm = 0, y = 0, yv = 0, envBloom = 0;
  const attackTc = (0.026 * (175 / p0.f) ** 0.35) + 0.028 * (1 - tg);
  const bloomAlpha = 1 - Math.exp(-1 / (Math.max(0.055, attackTc * 1.8) * RS));
  {
    const f = p0.f, wl = 2 * Math.PI * f * T.lam;
    y = (0.35 + (T.kick - 0.35) * tg) * pressure(clampV(v0), f) / (muOf(f) * wl * wl);
  }
  let cA = p0, cB = p0;
  const nAlpha = 1 - Math.exp(-1 / (0.012 * RS));
  for (let i = 0; i < total; i++) {
    const t = i / RS;
    const vNow = clampV(v0 + (v1 - v0) * (duration > 0 ? smooth(t / duration) : 1));
    if (i % BLOCK === 0) {
      cA = cB;
      cB = ctl((i + BLOCK) / RS, vNow);
      if (i === 0) cA = ctl(0, vNow);
      const nl = NL_BASE + 2 * slideMetres(cA.s);
      const beta = nl * 1.2 / (RHO * C ** 3) * RS / SLICES;
      for (const sl of slices) sl.beta = beta;
    }
    const fr = (i % BLOCK) / BLOCK;
    const len = cA.len + (cB.len - cA.len) * fr;
    const Fn = cA.F + (cB.F - cA.F) * fr;
    logN += (cA.logN + (cB.logN - cA.logN) * fr - logN) * nAlpha;
    const f = Math.exp(logN) * Fn;

    const sounding = i < noteEnd;
    const P = pressure(vNow, f);
    const target = sounding ? P * (1 + tg * T.over * Math.exp(-t / 0.04)) : 0;
    const vib = vibDepth ? vibDepth * smooth((t - vibDelay) / 0.35) * Math.sin(2 * Math.PI * vibRate * t) : 0;
    const breath = 0.055 * Math.sin(2 * Math.PI * breathRate * t + breathPhase) * smooth(t / 0.18);
    const wp = wanderP.tick();
    const tc = sounding ? attackTc : release;
    pm += (target * (1 + 0.045 * wp + 0.08 * vib + breath) - pm) * (1 - Math.exp(-1 / (tc * RS)));
    envBloom += ((sounding ? 1 : 0.4) - envBloom) * bloomAlpha;

    const pminus = ret.read(len);
    const h = y > 0 ? y : 0;
    const k = LIP_W * h * Math.sqrt(2 / RHO);
    const a = pm - 2 * pminus;
    let u = 0;
    if (k > 0) {
      const r = Math.sqrt(k * k * ZC * ZC + 4 * Math.abs(a));
      u = 2 * k * a / (k * ZC + r);
    }
    u *= 1 + T.noise * turbLp.tick(turbHp.tick(rand() * 2 - 1)) * 3;
    const p = 2 * pminus + ZC * u;
    const pplus = pminus + ZC * u;

    const wl = 2 * Math.PI * f * T.lam * (1 + 0.0014 * wanderL.tick() + 0.02 * vib);
    const mu = muOf(f);
    yv += ((pm - p) / mu - (wl / T.qLip) * yv - wl * wl * y) / RS;
    y += yv / RS;

    let s = pplus;
    for (let j = 0; j < SLICES; j++) s = slices[j].tick(s);
    const lp = bellLp.tick(s);
    ret.write(T.gR * pedalHp.tick(lp));
    if ((i & 31) === 0) {
      const dynFc = (260 + 820 * vNow ** 1.8) * (0.42 + 0.58 * envBloom) + f * 1.4;
      radDyn.set(Math.min(3400, dynFc));
    }
    let o = outHp.tick(s - lp + lowRad * lp);
    o = outLp.tick(radDyn.tick(radLp2.tick(bodyPeak.tick(o))));
    o *= 1 + 0.13 * vib + 0.095 * breath + 0.04 * wp;
    for (const mf of muteFilters) o = mf.tick(o);
    out[i] = o * (175 / f) ** 0.35;
  }
  const y48 = decimate(out, OS);
  // Subtle acoustic room early reflections (warm hall body).
  const erD1 = Math.round(0.013 * SR), erD2 = Math.round(0.023 * SR), erD3 = Math.round(0.036 * SR);
  const erLp = new OnePoleLP(1800, SR);
  const dryCopy = Float64Array.from(y48);
  for (let i = 0; i < y48.length; i++) {
    const r1 = i >= erD1 ? dryCopy[i - erD1] : 0;
    const r2 = i >= erD2 ? dryCopy[i - erD2] : 0;
    const r3 = i >= erD3 ? dryCopy[i - erD3] : 0;
    y48[i] = dryCopy[i] + 0.16 * erLp.tick(0.55 * r1 - 0.4 * r2 + 0.3 * r3);
  }
  return y48;
}
