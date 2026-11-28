import { SR, midiToHz, rng } from '../lib/audio.mjs';
import {
  clampedFreeRatios, clampedFreeShape, hertzPulse, addMode, resonate, decayLength, fadeTail,
  jitter, clamp, airRolloff, lerp, logInterp, noteMidi, finite,
} from './mallets/core.mjs';

export const meta = { name: 'Kalimba', range: [55, 91] };

// Fixed output scale: balanced around -24 dBFS at velocity 0.85 with soft-ceiling headroom at 1.0.
const OUT_GAIN = 0.66;

const FUND_T60 = [[196, 3.2], [262, 2.8], [523, 2.0], [1046, 1.3], [1568, 0.9]];

// Hollow wooden box: Helmholtz air resonance through the sound hole plus the first top-plate modes.
const BOX = [
  { f: 210, q: 9, g: 0.8 },
  { f: 455, q: 14, g: 0.45 },
  { f: 780, q: 16, g: 0.3 },
  { f: 1320, q: 18, g: 0.22 },
  { f: 2250, q: 20, g: 0.12 },
];

export function render({ midi, velocity = 0.8, duration = 1, seed = 1, buzz = 0.15 } = {}) {
  midi = noteMidi('kalimba', midi, meta.range);
  for (const [k, v] of Object.entries({ velocity, seed, buzz })) finite('kalimba', k, v);
  const rand = rng(seed * 15485863 + midi * 7243 + 11);
  const f1 = midiToHz(midi) * 2 ** (((rand() * 2 - 1) * 2) / 1200);
  const vel = clamp(velocity, 0.02, 1);

  // Clamped-free steel tine (cantilever); the thumb pushes the free end and slides off it.
  // Harder thumb-nail flicks excite brighter upper cantilever modes and stronger metallic shimmer.
  const weights = [1, 2.2, 1.0, 0.4];
  const upperVel = 0.16 + 2.0 * vel ** 1.75;
  const rollHz = 4500 + 6500 * vel;
  const modes = clampedFreeRatios.slice(0, 4).map((r, n) => {
    const f = f1 * r * (n === 0 ? 1 : jitter(rand, 0.006));
    const tau = n === 0 ? logInterp(FUND_T60, f1) / 6.91 : (2200 * (f / 2000) ** -0.2) / (Math.PI * f);
    const amp = (clampedFreeShape(n, 0.97) / 2) * weights[n] * (n === 0 ? 1 : upperVel) * jitter(rand, 0.1) * airRolloff(f, rollHz, 2);
    return { f, tau, amp };
  });
  // Second bending plane doublet and first torsional mode of the strip give living tine shimmer.
  modes.push({ f: f1 * (1 + 0.0034 + 0.0026 * rand()), tau: modes[0].tau * 0.84, amp: 0.36 * jitter(rand, 0.2) });
  const ft = f1 * 4.4 * jitter(rand, 0.03);
  modes.push({ f: ft, tau: 900 / (Math.PI * ft), amp: 0.1 * upperVel * jitter(rand, 0.3) * airRolloff(ft, rollHz, 2) });

  // Release time: soft thumb flesh ~3 ms, a firm flick with the nail well under 1 ms.
  const speed = 0.05 + 0.95 * vel ** 1.38;
  const release = lerp(1.8e-3, 0.26e-3, vel) * (262 / f1) ** 0.2;
  const force = hertzPulse(release, 1.2, speed);

  const len = Math.ceil(decayLength(modes.map((m) => m.tau), 65, 6) * SR);
  const tine = new Float64Array(len);
  for (const m of modes) addMode(tine, force, m);

  // Nail and tine clicking against the bridge: a short damped burst of high bridge/tine-end modes.
  const tick = new Float64Array(len);
  for (const [fr, a] of [[2900, 0.65], [4100, 0.55], [5300, 0.4]]) {
    const f = fr * jitter(rand, 0.08);
    addMode(tick, force, { f, tau: 0.0045, amp: a * 0.3 * vel ** 1.4 });
  }

  const out = new Float64Array(len);
  for (let i = 0; i < len; i++) out[i] = 0.55 * tine[i] + tick[i];
  for (const b of BOX) {
    const body = resonate(tine, b.f, b.q, b.g * 1.45);
    for (let i = 0; i < len; i++) out[i] += body[i];
  }
  // Subtle nonlinear bridge-saddle overtone shimmer on firmer thumb plucks.
  const bridgeHarm = 0.28 * vel ** 1.9;
  const hpB = Math.exp(-2 * Math.PI * Math.min(2000, f1 * 1.6) / SR);
  let bx1 = 0, by1 = 0;
  for (let i = 0; i < len; i++) {
    const nl = Math.tanh(tine[i] * 2.2);
    const raw = nl * nl * 0.7 + nl * nl * nl * 0.3;
    const y = hpB * (by1 + raw - bx1);
    bx1 = raw; by1 = y;
    out[i] += y * bridgeHarm;
  }

  // Slight rattle: the tine touching the bridge saddle on large excursions, amplitude-gated.
  if (buzz > 0) {
    const thr = 0.5;
    let env = 0;
    const a = Math.exp(-1 / (0.002 * SR));
    const rattle = new Float64Array(len);
    for (let i = 0; i < len; i++) {
      env = Math.max(Math.abs(tine[i]), env * a);
      const over = Math.max(0, tine[i] - thr * env);
      rattle[i] = over * over;
    }
    const hp = resonate(rattle, 3400, 3, buzz * 0.25 * vel);
    for (let i = 0; i < len; i++) out[i] += hp[i];
  }
  for (let i = 0; i < out.length; i++) {
    const s = out[i] * OUT_GAIN;
    out[i] = Math.abs(s) > 0.84 ? Math.sign(s) * (0.84 + 0.1 * Math.tanh((Math.abs(s) - 0.84) / 0.1)) : s;
  }
  return fadeTail(out, 0.05);
}
