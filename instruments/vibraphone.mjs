import { SR, midiToHz, rng } from '../lib/audio.mjs';
import {
  freeFreeShape, hertzPulse, contactTime, addMode, resonate, decayLength, fadeTail,
  contactNoise, jitter, clamp, airRolloff, lerp, logInterp, strikeGain, noteMidi, finite,
} from './mallets/core.mjs';

export const meta = { name: 'Vibraphone', range: [53, 89] };

// Fixed output scale: the loudest note of the range at velocity 1 peaks near -3 dBFS over all options.
const OUT_GAIN = 0.18;

// Fundamental T60 of an aluminium bar over its tube with the pedal down (seconds).
const FUND_T60 = [[175, 12], [349, 11], [698, 9.5], [1397, 5.5]];

// `duration`: how long the damper stays off (pedal held). `motor`: disc rotation rate in Hz, 0 = off.
export function render({
  midi, velocity = 0.8, duration = 1, seed = 1, motor = 0, hardness = 0.5, position = 0.42, motorPhase = 0,
} = {}) {
  midi = noteMidi('vibraphone', midi, meta.range);
  for (const [k, v] of Object.entries({ velocity, seed, motor, hardness, position, motorPhase })) finite('vibraphone', k, v);
  if (typeof duration !== 'number' || Number.isNaN(duration)) throw new Error(`vibraphone: duration must be a number, got ${duration}`);
  const rand = rng(seed * 104729 + midi * 977 + 3);
  const f1 = midiToHz(midi) * 2 ** (((rand() * 2 - 1) * 1) / 1200);
  const vel = clamp(velocity, 0.02, 1);
  const hard = clamp(hardness + (midi - 71) / 100 + 0.35 * (vel - 0.5), 0, 1);
  const hi = clamp((midi - 53) / 36, 0, 1);
  const lo = 1 - hi;

  // Undercut aluminium bar tuned 1 : 4 (and ~10 in the low register).
  const transverse = [1, 4.0, lerp(9.95, 8.6, hi), lerp(17.5, 15, hi), lerp(26, 22, hi)];
  const weights = [1, 2.3, 3.2, 1.8, 1.0];
  const xs = clamp(position + (rand() - 0.5) * 0.03, 0.02, 0.5);
  const damp = Number.isFinite(duration) ? Math.max(0.03, duration) : Infinity;
  const dampAt = Number.isFinite(damp) ? Math.round(damp * SR) : Infinity;
  const tauDamped = 0.42;

  const modes = transverse.map((r, n) => {
    const f = f1 * r * (n === 0 ? 1 : jitter(rand, 0.003));
    const tau = n === 0 ? logInterp(FUND_T60, f1) / 6.91 : (2200 * (f / 1000) ** -0.5) / (Math.PI * f);
    const amp = (freeFreeShape(n, xs) / 2) * weights[n] * jitter(rand, 0.06) * airRolloff(f, 10000, 2);
    return { f, tau, amp, tauDamped, dampAt };
  });
  // Slight bar-asymmetry doublet on the fundamental for natural acoustic shimmer/beating.
  modes.push({
    f: f1 * (1 + (0.0014 + 0.001 * rand()) * (rand() < 0.5 ? 1 : -1)),
    tau: modes[0].tau * 0.85,
    amp: modes[0].amp * (0.08 + 0.1 * lo),
    tauDamped,
    dampAt,
  });
  for (const [r, a] of [[2.0, 0.006], [3.0, 0.028], [5.0, 0.004], [6.0, 0.006], [7.0, 0.022]]) {
    const f = f1 * r * jitter(rand, 0.012);
    modes.push({ f, tau: 850 / (Math.PI * f), amp: a * jitter(rand, 0.25) * airRolloff(f, 9500, 2), tauDamped, dampAt });
  }

  // Velocity-to-momentum curve (~11.5-12 dB dynamic range between vel 0.35 and 0.85).
  const speed = 0.04 + 0.96 * vel ** 1.55;
  const p = lerp(2.1, 1.45, hard);
  const t0 = lerp(0.45e-3, 0.11e-3, hard) * (349 / f1) ** 0.25;
  const contact = Math.max(0.1e-3, contactTime(t0, p, speed));
  const force = hertzPulse(contact, p, speed);

  const natural = decayLength(modes.map((m) => m.tau), 55, 16);
  const lenSec = Math.min(natural, damp + 1.85);
  const len = Math.ceil(lenSec * SR);

  const out = new Float64Array(len);
  for (const m of modes.slice(1)) addMode(out, force, m);
  const fund = new Float64Array(len);
  addMode(fund, force, modes[0]);

  // Rotating discs at the top of the tubes open and close the resonator: the tube part of the
  // fundamental is amplitude modulated, the direct bar sound is not.
  let mod = null;
  if (motor > 0) {
    mod = new Float64Array(len);
    const w = (2 * Math.PI * motor) / SR;
    const depth = 0.85;
    for (let i = 0; i < len; i++) mod[i] = 1 - depth * (0.5 - 0.5 * Math.cos(w * i + motorPhase));
  }
  const tube = resonate(fund, f1 * 1.002, lerp(18, 12, hi), 1);
  const tubeGain = lerp(0.55, 0.35, hi);
  for (let i = 0; i < len; i++) out[i] += 0.85 * fund[i] + tubeGain * tube[i] * (mod ? mod[i] : 1);

  // Metallic cord-mallet impact transient: localized aluminium ping (~15-30ms) + contact click.
  const pingPulse = hertzPulse(0.09e-3, 1.5, speed);
  const pingAmp = (0.3 + 0.7 * hard) * (0.18 + 1.15 * lo * lo);
  for (const [fp, qp, ap] of [[2050, 105, 0.42], [3280, 125, 0.38], [4850, 140, 0.22]]) {
    const f = fp * jitter(rand, 0.05);
    addMode(out, pingPulse, { f, tau: qp / (Math.PI * f), amp: ap * pingAmp, tauDamped: 0.08, dampAt });
  }
  const tick = contactNoise(len, contact * 1.4, 0.22 * speed * (0.35 + 0.85 * hard), rand);
  for (let i = 0; i < tick.length; i++) out[i] += tick[i];
  const gain = OUT_GAIN * strikeGain(weights, xs);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return fadeTail(out, Number.isFinite(damp) ? 0.18 : 0.3);
}
