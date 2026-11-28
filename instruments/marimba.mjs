import { SR, midiToHz, rng } from '../lib/audio.mjs';
import {
  freeFreeShape, hertzPulse, contactTime, addMode, resonate, decayLength, fadeTail,
  contactNoise, jitter, clamp, airRolloff, lerp, logInterp, strikeGain, noteMidi, finite,
} from './mallets/core.mjs';

export const meta = { name: 'Marimba', range: [36, 96] };

// Fixed output scale: the loudest note of the range at velocity 1 peaks near -3 dBFS over all options.
const OUT_GAIN = 0.27;

// Fundamental T60 of a rosewood bar over its resonator (seconds), fitted to acoustic measurements.
const FUND_T60 = [[65, 7.2], [130, 5.6], [262, 3.2], [523, 1.4], [1046, 0.78], [2093, 0.4]];

export function render({ midi, velocity = 0.8, duration = 1, seed = 1, hardness = 0.5, position = 0.42 } = {}) {
  midi = noteMidi('marimba', midi, meta.range);
  for (const [k, v] of Object.entries({ velocity, seed, hardness, position })) finite('marimba', k, v);
  const rand = rng(seed * 7919 + midi * 131 + 17);
  const f1 = midiToHz(midi) * 2 ** (((rand() * 2 - 1) * 1.5) / 1200);
  const vel = clamp(velocity, 0.02, 1);
  // A hard stroke compresses the yarn wrap so the mallet core takes part in the contact.
  const hard = clamp(hardness + (midi - 66) / 120 + 0.35 * (vel - 0.5), 0, 1);

  // Undercut bar: modes 2 and 3 are tuned to two octaves and ~ two octaves plus a major third in the
  // low register; above about C6 only the second mode stays tuned and the third drifts flat.
  const hi = clamp((midi - 72) / 24, 0, 1);
  const lo = clamp((60 - midi) / 24, 0, 1);
  const r3 = lerp(9.88, 8.2, hi);
  const transverse = [1, 3.99, r3, lerp(17.2, 14.5, hi), lerp(26.5, 21, hi), lerp(37, 29, hi)];
  const xs = clamp(position + (rand() - 0.5) * 0.03, 0.02, 0.5);
  const weights = [1, 2.0, 2.6, 1.35, 0.8, 0.45];

  const modes = transverse.map((r, n) => {
    const f = f1 * r * (n === 0 ? 1 : jitter(rand, 0.003));
    const q = n === 0 ? null : 240 * (f / 1000) ** -0.18;
    const tau = n === 0 ? logInterp(FUND_T60, f1) / 6.91 : q / (Math.PI * f);
    const amp = (freeFreeShape(n, xs) / 2) * weights[n] * jitter(rand, 0.08) * airRolloff(f, 6500, 2);
    return { f, tau, amp };
  });
  // Slight coupling doublet on the fundamental (bar + resonator + mounting cord asymmetry) for natural beating.
  modes.push({
    f: f1 * (1 + (0.0016 + 0.0012 * rand()) * (rand() < 0.5 ? 1 : -1)),
    tau: modes[0].tau * 0.72,
    amp: modes[0].amp * (0.09 + 0.06 * lo),
  });
  // Weak torsional & resonator-coupled harmonic modes excited by off-center strikes and air nonlinearity.
  for (const [r, a] of [[2.0, 0.005], [3.02, 0.018], [5.0, 0.004], [6.25, 0.012], [7.0, 0.003], [9.0, 0.003]]) {
    const f = f1 * r * jitter(rand, 0.008);
    modes.push({ f, tau: 140 / (Math.PI * f), amp: a * jitter(rand, 0.25) * airRolloff(f, 6000, 2) });
  }

  // Velocity-to-momentum curve (~11-12 dB dynamic range between vel 0.35 and 0.85).
  const speed = 0.04 + 0.96 * vel ** 1.55;
  const p = lerp(2.3, 1.55, hard);
  const t0 = lerp(0.7e-3, 0.16e-3, hard) * (262 / f1) ** 0.22;
  const contact = Math.max(0.2e-3, contactTime(t0, p, speed));
  const force = hertzPulse(contact, p, speed);

  const len = Math.ceil(decayLength(modes.map((m) => m.tau), 52, 2.2) * SR);
  const bar = new Float64Array(len);
  for (const m of modes.slice(1)) addMode(bar, force, m);

  const fund = new Float64Array(len);
  addMode(fund, force, modes[0]);
  // Quarter-wave tube under the bar, tuned slightly sharp, radiating part of the fundamental.
  const tubeQ = lerp(18, 11, hi);
  const tube = resonate(fund, f1 * 1.003, tubeQ, 1);
  const tubeGain = lerp(0.7, 0.35, hi) + 0.55 * lo;
  const out = new Float64Array(len);
  for (let i = 0; i < len; i++) out[i] = bar[i] + 0.78 * fund[i] + tubeGain * tube[i];

  // Rosewood/yarn mallet impact transient: localized surface knock (~15-25ms) + band-limited contact click.
  const knockPulse = hertzPulse(0.12e-3, 1.5, speed);
  const knockAmp = (0.3 + 0.7 * hard) * (0.25 + 1.15 * lo);
  for (const [fk, qk, ak] of [[1250, 35, 0.24], [2150, 45, 0.22], [3400, 52, 0.12]]) {
    const f = fk * jitter(rand, 0.06);
    addMode(out, knockPulse, { f, tau: qk / (Math.PI * f), amp: ak * knockAmp });
  }
  const tick = contactNoise(len, contact * 1.4, 0.36 * speed * (0.35 + 0.9 * hard), rand);
  for (let i = 0; i < tick.length; i++) out[i] += tick[i];
  const gain = OUT_GAIN * strikeGain(weights, xs);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return fadeTail(out, 0.05);
}
