import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { noteSeed } from './synth/dsp.mjs';
import {
  freeFreeShape, hertzPulse, contactTime, addMode, resonate, decayLength, fadeTail,
  contactNoise, jitter, clamp, airRolloff, lerp, logInterp, strikeGain,
} from './mallets/core.mjs';

export const meta = { name: 'Xylophone', range: [60, 108], presets: ['hard', 'rubber', 'yarn'] };

// Contact time at full speed for a bar at C5 (s), Hertz exponent, loudness of the click.
const MALLETS = {
  hard: { t0: 0.2e-3, p: 1.5, tick: 0.16 },
  rubber: { t0: 0.42e-3, p: 1.8, tick: 0.07 },
  yarn: { t0: 0.85e-3, p: 2.3, tick: 0.025 },
};

// Fixed output scale: balanced around -22 dBFS at velocity 0.85 with soft-ceiling headroom at 1.0.
const OUT_GAIN = 0.4;

// Fundamental T60 of a rosewood bar over its resonator (seconds): much shorter than on the marimba,
// because the bars are thicker, narrower and pitched an octave or two higher.
const FUND_T60 = [[262, 1.5], [523, 1.05], [1046, 0.62], [2093, 0.36], [4186, 0.2]];
const WEIGHTS = [1, 1.25, 0.8, 0.45, 0.25];

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`xylophone: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

/**
 * One stroke on a xylophone bar. `preset` is the mallet ('hard' plastic, 'rubber', 'yarn'),
 * `position` the strike point as a fraction of the bar length (0.5 = centre), `hardness` shifts
 * the mallet within its kind (0..1, 0.5 = as the preset).
 */
export function render({ midi, velocity = 0.8, seed = 1, preset = 'hard', position = 0.38, hardness = 0.5 } = {}) {
  if (preset == null) preset = 'hard';
  const M = typeof preset === 'string' && Object.hasOwn(MALLETS, preset) ? MALLETS[preset] : null;
  if (!M) throw new Error(`xylophone: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  midi = num('midi', midi, 72, ...meta.range);
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const pos = num('position', position, 0.38, 0.02, 0.5);
  const hardAdj = num('hardness', hardness, 0.5, 0, 1);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [midi], `xylophone-${preset}`));

  const f1 = midiToHz(midi) * 2 ** (((rand() * 2 - 1) * 1) / 1200);
  // Undercut bar: mode 2 tuned to a twelfth (3 f1), which a quarter-wave tube also supports. Above
  // about C7 the bar is too short to undercut deeply and the twelfth drifts flat.
  const hi = clamp((midi - 96) / 12, 0, 1);
  const ratios = [1, lerp(3.0, 2.88, hi), lerp(6.15, 5.7, hi), lerp(9.9, 8.9, hi), lerp(14.4, 12.8, hi)];
  const xs = clamp(pos + (rand() - 0.5) * 0.03, 0.02, 0.5);

  const upperVel = 0.25 + 1.35 * vel ** 1.45;
  const rollHz = 4500 + 8500 * vel;
  const modes = ratios.map((r, n) => {
    const f = f1 * r * (n === 0 ? 1 : n === 1 ? jitter(rand, 0.0015) : jitter(rand, 0.005));
    const tau = n === 0
      ? logInterp(FUND_T60, f1) / 6.91
      : n === 1
        ? (920 * (f / 1000) ** -0.2) / (Math.PI * f)
        : (320 * (f / 1000) ** -0.2) / (Math.PI * f);
    const amp = (freeFreeShape(n, xs) / 2) * WEIGHTS[n] * (n === 0 ? 1 : upperVel) * jitter(rand, 0.06) * airRolloff(f, rollHz, 2);
    return { f, tau, amp };
  });
  // Secondary torsional/lateral bar modes and a subtle coupled doublet for organic wood resonance.
  for (const [r, a] of [[2.3, 0.055], [4.6, 0.035]]) {
    const f = f1 * r * jitter(rand, 0.02);
    modes.push({ f, tau: 160 / (Math.PI * f), amp: a * upperVel * jitter(rand, 0.3) * airRolloff(f, rollHz, 2) });
  }
  modes.push({ f: f1 * (1 + 0.0032 + 0.0022 * rand()), tau: modes[0].tau * 0.78, amp: 0.3 * modes[0].amp });

  const speed = 0.08 + 0.92 * vel ** 1.12;
  const hard = clamp(0.5 + (hardAdj - 0.5) + 0.3 * (vel - 0.5), 0, 1);
  const p = clamp(M.p + (0.5 - hard) * 0.4, 1.5, 2.6);
  const t0 = M.t0 * lerp(1.5, 0.65, hard) * (523 / f1) ** 0.2;
  const contact = Math.max(0.06e-3, contactTime(t0, p, speed));
  const force = hertzPulse(contact, p, speed);

  const len = Math.ceil(decayLength(modes.map((m) => m.tau), 70, 4) * SR);
  const bar = new Float64Array(len);
  for (const m of modes.slice(2)) addMode(bar, force, m);
  const fund = new Float64Array(len), second = new Float64Array(len);
  addMode(fund, force, modes[0]);
  addMode(second, force, modes[1]);

  // A closed tube resonates at its quarter wave and at three times that, so the short tube under
  // each bar reinforces both the fundamental and the tuned twelfth.
  const tube1 = resonate(fund, f1 * 1.002, 24, 1);
  const tube3 = resonate(second, f1 * 3 * 1.002, 40, 1);
  const out = new Float64Array(len);
  for (let i = 0; i < len; i++) out[i] = bar[i] + 1.15 * second[i] + 0.55 * fund[i] + 0.85 * tube1[i] + 0.55 * tube3[i];

  const tick = contactNoise(len, contact, M.tick * 1.25 * speed * (0.35 + hard), rand);
  for (let i = 0; i < tick.length; i++) out[i] += tick[i];
  const gain = OUT_GAIN * strikeGain(WEIGHTS, xs) * (f1 / 262) ** 0.12;
  for (let i = 0; i < len; i++) {
    const s = out[i] * gain;
    out[i] = Math.abs(s) > 0.84 ? Math.sign(s) * (0.84 + 0.1 * Math.tanh((Math.abs(s) - 0.84) / 0.1)) : s;
  }
  return fadeTail(out, 0.03);
}
