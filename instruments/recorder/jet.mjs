import { SR, rng } from '../../lib/audio.mjs';
import { DelayLine, Wander } from '../winds/dsp.mjs';
import { decimate, clamp } from '../synth/dsp.mjs';

// Shared air-jet engine for the edge-tone instruments (piccolo, recorder, pan flute, shakuhachi)
// and the Helmholtz voice of the ocarina. Everything runs at RS = 2 * SR and is decimated at the end.
export const OS = 2, RS = SR * OS;

const coef = (fc) => Math.exp(-2 * Math.PI * fc / RS);

export class LP {
  constructor(fc) { this.p = coef(fc); this.y = 0; }
  tick(x) { return (this.y = x + this.p * (this.y - x)); }
}
export class DC {
  constructor(fc) { this.r = coef(fc); this.x1 = 0; this.y1 = 0; }
  tick(x) { const y = x - this.x1 + this.r * this.y1; this.x1 = x; this.y1 = y; return y; }
}
// Two-pole bandpass with peak gain about 1.
export class BP {
  constructor(fc, q) {
    const w = 2 * Math.PI * Math.min(fc, 0.45 * RS) / RS, r = Math.exp(-w / (2 * q));
    this.a1 = 2 * r * Math.cos(w); this.a2 = -r * r; this.g = 1 - r; this.y1 = 0; this.y2 = 0;
  }
  tick(x) { const y = this.g * x + this.a1 * this.y1 + this.a2 * this.y2; this.y2 = this.y1; this.y1 = y; return y; }
}

// Phase delays in samples at angular frequency w (rad/sample at RS).
export const lpDelay = (p, w) => Math.atan2(p * Math.sin(w), 1 - p * Math.cos(w)) / w;
export function dcDelay(r, w) {
  return -(Math.atan2(Math.sin(w), 1 - Math.cos(w)) - Math.atan2(r * Math.sin(w), 1 - r * Math.cos(w))) / w;
}

// Wander ticks at RS but was built for SR, so its corner frequency is halved here.
export const wander = (seed, fc) => new Wander(seed, fc / OS);

// Breath curve at RS: raised-cosine attack, hold until `hold`, raised-cosine release.
export function breath(n, attack, hold, release) {
  const e = new Float64Array(n);
  const aN = Math.max(1, Math.round(attack * RS)), hN = Math.round(hold * RS), rN = Math.max(1, Math.round(release * RS));
  for (let i = 0; i < n; i++) {
    let v = i < aN ? 0.5 - 0.5 * Math.cos(Math.PI * i / aN) : 1;
    if (i >= hN) v *= i - hN >= rN ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (i - hN) / rN);
    e[i] = v;
  }
  return e;
}

/**
 * Jet-drive edge tone on a one-dimensional bore (after Verge and Fabre, as in flute.mjs).
 *
 * f: target frequency, mode: resonance the note sounds on, stopped: bore closed at the far end
 * (odd resonances only). pressure, chiff, puff, ratio: Float64Arrays at RS (blowing pressure,
 * extra turbulence factor, pulse into the bore, pitch ratio for bends). P0 sets the jet speed the
 * player aims for; tauRatio is the jet travel time in periods at that speed.
 */
export function edgeTone(o) {
  const { f, mode = 1, stopped = false, pressure, chiff, puff, ratio, P0, seed } = o;
  const n = pressure.length;
  const w = 2 * Math.PI * f / RS;
  const loopLp = new LP(o.loopFc);
  const dcIn = new DC(30);
  const period = RS / f;
  const D0 = (stopped ? period / 2 : mode * period) - lpDelay(loopLp.p, w) - dcDelay(dcIn.r, w);
  const sign = stopped ? -1 : 1;
  let rMin = 1;
  if (ratio) for (let i = 0; i < n; i++) rMin = Math.min(rMin, ratio[i]);
  const bore = new DelayLine(Math.ceil(D0 / rMin) + 16);

  const tau0 = o.tauRatio * period;
  const jet = new DelayLine(Math.ceil(tau0 * 1.6 / rMin) + 16);
  const jetLp = new LP(o.jetLpMul * f), jetLp2 = new LP(o.jetLpMul * f);
  const r = rng(seed);
  const turb = new BP(o.turbFc, o.turbQ);
  const br = new BP(o.breathFc, o.breathQ), br2 = new BP(o.breathFc2 || o.breathFc * 2.2, o.breathQ2 || o.breathQ);
  const wT = wander(seed * 31 + 7, 0.5);
  const outDc = new DC(25), outLp = new LP(o.outFc), outLp2 = new LP(o.outFc);
  const sqP0 = Math.sqrt(P0);
  const dqScale = o.dqAmt * RS / (2 * Math.PI * f);
  const { jetGain, jetSlope, jetBias, noiseAmt, breathAmt, edgeAmt = 0.5 } = o;

  const y = new Float64Array(n);
  let prevO = 0, qPrev = 0;
  for (let i = 0; i < n; i++) {
    const P = pressure[i];
    const U = Math.sqrt(Math.max(P, 1e-6));
    const rho = ratio ? ratio[i] : 1;
    const tau = tau0 / rho * Math.min(1.3, sqP0 / Math.max(U, 1e-3)) * (1 + 0.002 * wT.tick());
    const nz = r() * 2 - 1;
    const ch = chiff[i];
    const turbulence = turb.tick(nz) * P * ch;
    const e = sign * o.loopGain * loopLp.tick(bore.read(D0 / rho));
    const eta = jetLp2.tick(jetLp.tick(jet.read(tau)));
    const q = U * Math.tanh(jetSlope * (eta + noiseAmt * turbulence) + jetBias);
    const drive = -jetGain * (q + (q - qPrev) * dqScale);
    qPrev = q;
    const sb = dcIn.tick(e + drive + puff[i] * U);
    bore.write(sb);
    jet.write(e);
    const out = sb + edgeAmt * jetGain * q;
    y[i] = outDc.tick(outLp2.tick(outLp.tick(out - prevO))) + breathAmt * (br.tick(nz) + 0.5 * br2.tick(nz)) * P * ch;
    prevO = out;
  }
  return decimate(y, OS);
}

/**
 * Jet-drive edge tone on a Helmholtz resonator (ocarina). The cavity is a single mass-spring
 * resonance at fH with quality Q; the jet sees the flow through the window, delayed by tau.
 */
export function vesselTone(o) {
  const { f, pressure, chiff, puff, ratio, P0, seed, Q } = o;
  const n = pressure.length;
  const period = RS / f;
  const tau0 = o.tauRatio * period;
  let rMin = 1;
  if (ratio) for (let i = 0; i < n; i++) rMin = Math.min(rMin, ratio[i]);
  const jet = new DelayLine(Math.ceil(tau0 * 1.6 / rMin) + 16);
  const jetLp = new LP(o.jetLpMul * f);
  const r = rng(seed);
  const turb = new BP(o.turbFc, o.turbQ);
  const br = new BP(o.breathFc, o.breathQ), br2 = new BP(o.breathFc * 2.3, o.breathQ);
  const wT = wander(seed * 31 + 7, 0.5);
  const outDc = new DC(25), outLp = new LP(o.outFc);
  const sqP0 = Math.sqrt(P0);
  const { jetGain, jetSlope, jetBias, noiseAmt, breathAmt, edgeAmt } = o;
  // Cavity: x'' + (w0/Q) x' + w0^2 x = drive, semi-implicit (symplectic) Euler on velocity v.
  let x = 0, v = 0, qPrev = 0, prevO = 0;
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const rho = ratio ? ratio[i] : 1;
    const w0 = 2 * Math.PI * o.fH * rho / RS;
    const P = pressure[i];
    const U = Math.sqrt(Math.max(P, 1e-6));
    const tau = tau0 / rho * Math.min(1.3, sqP0 / Math.max(U, 1e-3)) * (1 + 0.002 * wT.tick());
    const nz = r() * 2 - 1;
    const ch = chiff[i];
    const turbulence = turb.tick(nz) * P * ch;
    const eta = jetLp.tick(jet.read(tau));
    const q = U * Math.tanh(jetSlope * (eta + noiseAmt * turbulence) + jetBias);
    const dq = (q - qPrev) * period / (2 * Math.PI);
    qPrev = q;
    // x: air compressed in the cavity, v: flow through the window, both scaled to the jet.
    v += w0 * (puff[i] * U - jetGain * (q + dq * o.dqAmt) - x - v / Q);
    x += w0 * v;
    jet.write(v);
    const out = v + edgeAmt * q;
    y[i] = outDc.tick(outLp.tick(out - prevO)) * period / (2 * Math.PI) + breathAmt * (br.tick(nz) + 0.5 * br2.tick(nz)) * P * ch;
    prevO = out;
  }
  return decimate(y, OS);
}

export const num = (inst) => (name, v, def, lo, hi) => {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${inst}: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
};

export function pick(inst, name, v, list, def) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'string' || !list.includes(v)) throw new Error(`${inst}: unknown ${name} ${v}, use one of ${list.join(', ')}`);
  return v;
}

// vibrato: true/'on' = preset depth, false/'off'/0 = none, a number scales the depth (0..2).
export function vibratoDepth(inst, v, def) {
  if (v === undefined || v === null || v === true || v === 'on') return def;
  if (v === false || v === 'off') return 0;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${inst}: vibrato must be on, off or a finite number, got ${v}`);
  return clamp(v, 0, 2) * (def || 1);
}
