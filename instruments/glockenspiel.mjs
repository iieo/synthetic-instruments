import { SR, midiToHz, rng } from '../lib/audio.mjs';
import {
  freeFreeRatios, freeFreeShape, hertzPulse, contactTime, addMode, decayLength, fadeTail,
  contactNoise, jitter, clamp, airRolloff, lerp, logInterp, strikeGain, noteMidi, finite,
} from './mallets/core.mjs';

export const meta = { name: 'Glockenspiel', range: [79, 108] };

// Fixed output scale: the loudest note of the range at velocity 1 peaks near -1.5 dBFS over all options.
const OUT_GAIN = 0.13;

const FUND_T60 = [[784, 7.2], [1568, 5.8], [3136, 2.5], [4186, 1.8]];

export function render({ midi, velocity = 0.8, duration = 1, seed = 1, hardness = 0.7, position = 0.47 } = {}) {
  midi = noteMidi('glockenspiel', midi, meta.range);
  for (const [k, v] of Object.entries({ velocity, seed, hardness, position })) finite('glockenspiel', k, v);
  const rand = rng(seed * 2654435761 + midi * 40503 + 5);
  const f1 = midiToHz(midi) * 2 ** (((rand() * 2 - 1) * 1.5) / 1200);
  const vel = clamp(velocity, 0.02, 1);
  const hard = clamp(hardness + 0.55 * (vel - 0.5), 0, 1);
  const xs = clamp(position + (rand() - 0.5) * 0.04, 0.02, 0.5);
  const lo = clamp((86 - midi) / 8, 0, 1);

  // Uniform rectangular steel bar (no undercut): free-free Euler-Bernoulli ratios 1 : 2.76 : 5.40 : 8.93 ...
  // Shear and rotary inertia (Timoshenko) pull the upper modes slightly flat on these thick, short bars.
  // Finite mallet head width excites odd modes even when striking near the center of the bar.
  const weights = [1, 2.1, 3.4, 2.6, 1.8, 1.1];
  const xsOff = clamp(xs - 0.09, 0.05, 0.45);
  const modes = freeFreeRatios.slice(0, 6).map((r, n) => {
    const timo = 1 - 0.005 * n * n;
    const f = f1 * r * timo * (n === 0 ? 1 : jitter(rand, 0.004));
    // Upper steel modes shine brightly in the attack and decay faster with frequency so mid/high notes settle cleanly.
    const qUp = (2600 + 2600 * lo) * (f / 2200) ** -0.95;
    const tau = n === 0 ? logInterp(FUND_T60, f1) / 6.91 : qUp / (Math.PI * f);
    const shape = n === 0
      ? freeFreeShape(n, xs) / 2
      : Math.hypot(freeFreeShape(n, xs), 0.38 * freeFreeShape(n, xsOff)) / 2;
    const amp = shape * weights[n] * jitter(rand, 0.08) * airRolloff(f, 15000, 2);
    return { f, tau, amp };
  });
  // Subtle steel bar doublet on fundamental for natural metallic shimmer.
  modes.push({
    f: f1 * (1 + (0.0009 + 0.0007 * rand()) * (rand() < 0.5 ? 1 : -1)),
    tau: modes[0].tau * 0.85,
    amp: modes[0].amp * (0.05 + 0.05 * lo),
  });
  // Torsional & lateral steel bar modes excited by strikes off the bar's centre line.
  const reg = (midi - 79) / 29;
  for (const [r, a, q] of [[lerp(3.4, 2.9, reg), 0.28, 1200], [lerp(6.8, 5.9, reg), 0.42, 1600], [lerp(11.1, 9.8, reg), 0.3, 1400]]) {
    const f = f1 * r * jitter(rand, 0.02);
    modes.push({ f, tau: q / (Math.PI * f), amp: a * jitter(rand, 0.25) * airRolloff(f, 15000, 2) });
  }

  // Velocity-to-momentum curve (~11.5 dB dynamic range) and fast brass/acrylic-on-steel contact time.
  const speed = 0.04 + 0.96 * vel ** 1.52;
  const p = lerp(1.9, 1.4, hard);
  const contact = Math.max(0.025e-3, contactTime(lerp(0.22e-3, 0.03e-3, hard), p, speed));
  const force = hertzPulse(contact, p, speed);

  const len = Math.ceil(decayLength(modes.map((m) => m.tau), 44, 2.02) * SR);
  const out = new Float64Array(len);
  for (const m of modes) addMode(out, force, m);

  // Sparkling mallet-on-steel strike ping (high-frequency metallic cluster ~15-35ms + crisp click).
  const pingAmp = speed * (0.25 + 1.15 * hard);
  for (const [fp, qp, ap] of [[4800, 220, 0.55], [7150, 280, 0.72], [9600, 310, 0.52], [12400, 260, 0.32]]) {
    const f = fp * jitter(rand, 0.05);
    addMode(out, force, { f, tau: qp / (Math.PI * f), amp: ap * pingAmp });
  }
  const tick = contactNoise(len, Math.max(0.05e-3, contact), 0.32 * speed * (0.25 + 0.95 * hard), rand);
  for (let i = 0; i < tick.length; i++) out[i] += tick[i];
  const gain = OUT_GAIN * strikeGain(weights.slice(0, 5), xs);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return fadeTail(out, 0.12);
}
