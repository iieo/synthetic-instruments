import { SR, rng } from '../lib/audio.mjs';
import { clamp, noteSeed, ceilPeak } from './synth/dsp.mjs';
import { hertzPulse, contactTime, addMode } from './mallets/core.mjs';
import { biquad, edges } from './drums/dsp.mjs';

export const meta = {
  name: 'Castanets',
  voices: ['hembra', 'macho', 'golpe', 'carretilla', 'stick', 'stick-roll'],
  materials: ['granadilla', 'fiber'],
};

const C_AIR = 343, H_CHOKE = 3e-4, F_TOP = 16000;
// One half shell: radius a (m), mass m (kg), first bending mode f1 (Hz), volume of the closed cavity
// V (m³), leak area S (m²) and effective leak length L (m) at the hinge.
const SHELL = {
  hembra: { a: 0.024, m: 0.010, f1: 2950, V: 1.6e-6, S: 1.1e-5, L: 0.003 },
  macho: { a: 0.026, m: 0.012, f1: 2450, V: 2.0e-6, S: 1.1e-5, L: 0.003 },
  stick: { a: 0.027, m: 0.011, f1: 2700, V: 1.3e-6, S: 1.6e-5, L: 0.002 },
};
// Granadillo or similar hardwood against fibre-reinforced resin: stiffer, rings longer.
const MATERIAL = {
  granadilla: { fScale: 1, t60: 0.045, e: 0.45, Tc: 1.2e-4 },
  fiber: { fScale: 1.15, t60: 0.075, e: 0.55, Tc: 0.9e-4 },
};
// Shallow cupped shell: mode ratios, amplitude at the rim and net volume fraction of each mode.
const RATIOS = [1, 1.58, 2.21, 2.93, 3.71, 4.66, 5.62];
const RIM = [1, 0.8, 0.9, 0.7, 0.75, 0.6, 0.55];
const VOLF = [0.12, 0.18, 0.08, 0.14, 0.05, 0.08, 0.04];
// Wooden paddle of the stick castanets, 7 x 20 cm.
const BOARD = { f: [680, 1290, 1870, 2620, 3400], t60: 0.07, w: [1, 0.6, 0.45, 0.3, 0.2], m: 0.05 };
const LEN = { hembra: 0.16, macho: 0.16, golpe: 0.2, carretilla: 0.36, stick: 0.2, 'stick-roll': 1.05 };
// Fixed output scale: calibrated for clean headroom with ceilPeak protection across voices/materials.
const OUT_GAIN = 0.0115;

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`castanets: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

// Everything one shell needs over the whole render: impact forces on the shell modes, the
// collapsing air volume between the shells, and the flow that sets the closed cavity ringing.
function makeBody(n) {
  return { force: new Float64Array(n), flow: new Float64Array(n), cav: new Float64Array(n) };
}

// One clap at sample t0: the shell closes with speed v (m/s) onto its partner (or onto the paddle).
function clap(body, t0, v, shell, mat, rand, { board = null, boardSign = 1 } = {}) {
  const mu = shell.m / 2;
  const vNorm = clamp(v / 3, 0, 1);
  const T = contactTime(mat.Tc * (1.65 - 0.65 * vNorm), 1.5, Math.max(v, 0.05));
  const J = mu * v * (1 + mat.e) * (0.92 + 0.16 * rand());
  const pulse = hertzPulse(T, 1.5, J);
  const n = body.force.length;
  for (let i = 0; i < pulse.length && t0 + i < n; i++) body.force[t0 + i] += pulse[i];
  if (board) for (let i = 0; i < pulse.length && t0 + i < n; i++) board[t0 + i] += boardSign * pulse[i];
  // Air squeezed out of the closing gap: the flow builds up while the fingers accelerate the shell
  // over a few milliseconds. Below a gap of H_CHOKE the viscous resistance of the rim gap (∝ 1/h³)
  // chokes it, so it falls to zero at the moment of contact.
  const A = Math.PI * shell.a * shell.a, Q0 = 0.5 * A * v;
  const nA = Math.round((0.0025 + 0.0015 * rand()) * SR);
  const s = t0 - nA;
  for (let i = 0; i < nA; i++) {
    const u = i / nA, x = (v * (nA - i)) / SR / H_CHOKE;
    if (s + i >= 0 && s + i < n) body.flow[s + i] += Q0 * u * u * (3 - 2 * u) * (x * x * x) / (1 + x * x * x);
  }
  // Part of the moving air is trapped and rings in the cavity behind the leak.
  for (let i = 0; i < pulse.length && t0 + i < n; i++) body.cav[t0 + i] += 0.6 * Q0 * pulse[i] / J;
}

function sound(out, body, shell, mat, rand, vel = 0.8, cavityScale = 1) {
  const A = Math.PI * shell.a * shell.a, mk = shell.m / 4;
  RATIOS.forEach((ratio, k) => {
    const f = shell.f1 * mat.fScale * ratio * (1 + 0.012 * (2 * rand() - 1));
    if (f > F_TOP) return;
    const w = 2 * Math.PI * f;
    const vTilt = ratio ** (-1.15 * (1 - vel));
    addMode(out, body.force, { f, tau: (mat.t60 * (1 / ratio) ** 0.7) / 6.91, amp: (RIM[k] / mk) * VOLF[k] * A * w * vTilt });
  });
  // Pressure of the squeezed air is the time derivative of its volume flow.
  let prev = 0;
  for (let i = 0; i < out.length; i++) { const q = body.flow[i]; out[i] += (q - prev) * SR; prev = q; }
  const fH = (C_AIR / (2 * Math.PI)) * Math.sqrt(shell.S / (shell.V * cavityScale * shell.L)) * (1 + 0.02 * (2 * rand() - 1));
  addMode(out, body.cav, { f: fH, tau: 5 / (Math.PI * fH), amp: 2 * Math.PI * fH });
}

export function render({ voice = 'hembra', velocity = 0.8, seed = 1, material = 'granadilla' } = {}) {
  voice ??= 'hembra'; material ??= 'granadilla';
  if (typeof voice !== 'string' || !Object.hasOwn(LEN, voice)) throw new Error(`castanets: unknown voice "${String(voice)}" (${meta.voices.join(', ')})`);
  if (typeof material !== 'string' || !Object.hasOwn(MATERIAL, material)) throw new Error(`castanets: unknown material "${String(material)}" (${meta.materials.join(', ')})`);
  const vel = num('velocity', velocity, 0.8, 0.01, 1);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [], `castanets-${voice}-${material}`));
  const mat = MATERIAL[material];
  const speed = (x) => 0.22 + 2.78 * clamp(x, 0, 1) ** 1.2;
  const n = Math.round(LEN[voice] * SR);
  const out = new Float64Array(n);
  const at = (sec) => Math.round(sec * SR);
  const lead = 0.006;

  if (voice === 'hembra' || voice === 'macho') {
    const b = makeBody(n);
    clap(b, at(lead), speed(vel), SHELL[voice], mat, rand);
    sound(out, b, SHELL[voice], mat, rand, vel);
  } else if (voice === 'golpe') {
    // Both hands strike together; the left one is a few milliseconds late.
    const h = makeBody(n), m = makeBody(n);
    clap(h, at(lead), speed(vel), SHELL.hembra, mat, rand);
    clap(m, at(lead + 0.002 + 0.005 * rand()), speed(vel * 0.97), SHELL.macho, mat, rand);
    sound(out, h, SHELL.hembra, mat, rand, vel);
    sound(out, m, SHELL.macho, mat, rand, vel);
  } else if (voice === 'carretilla') {
    // Little, ring, middle and index finger of the right hand, then the left hand closes the roll.
    const h = makeBody(n), m = makeBody(n);
    const step = 0.034 - 0.008 * vel;
    let t = lead;
    for (const g of [0.62, 0.72, 0.8, 0.9]) {
      clap(h, at(t), speed(vel * g * (0.95 + 0.1 * rand())), SHELL.hembra, mat, rand);
      t += step * (0.9 + 0.2 * rand());
    }
    clap(m, at(t + 0.006), speed(vel), SHELL.macho, mat, rand);
    sound(out, h, SHELL.hembra, mat, rand, vel);
    sound(out, m, SHELL.macho, mat, rand, vel);
  } else {
    // Stick castanets: one shell on each side of a paddle. Each shell flaps onto the paddle, bounces
    // off with the restitution e and falls back; shells on opposite sides push the paddle in
    // opposite directions.
    const a = makeBody(n), b = makeBody(n), board = new Float64Array(n);
    const hit = (body, sign, t, v) => {
      let tt = t, vv = v;
      while (vv > 0.12 && tt < LEN[voice] - 0.03) {
        clap(body, at(tt), vv, SHELL.stick, mat, rand, { board, boardSign: sign });
        tt += (0.006 + 0.012 * vv) * (0.85 + 0.3 * rand());
        vv *= mat.e * (0.7 + 0.3 * rand());
      }
    };
    if (voice === 'stick') {
      hit(a, 1, lead, speed(vel));
      hit(b, -1, lead + 0.003 + 0.004 * rand(), speed(vel * 0.9));
    } else {
      // Shaken at about 9 Hz: every reversal of the paddle throws the shell on the trailing side.
      const f = 8.5 + 1.5 * vel + 0.4 * (2 * rand() - 1), span = 0.85;
      for (let k = 0, t = lead; t < span; k++, t = lead + k / (2 * f) + 0.004 * (2 * rand() - 1)) {
        const env = Math.sin(Math.PI * Math.min(1, (t + 0.08) / (span + 0.1))) ** 0.6;
        hit(k % 2 ? b : a, k % 2 ? -1 : 1, Math.max(0, t), speed(vel * env * (0.85 + 0.15 * rand())));
      }
    }
    sound(out, a, SHELL.stick, mat, rand, vel);
    sound(out, b, SHELL.stick, mat, rand, vel);
    BOARD.f.forEach((f0, k) => {
      const f = f0 * (1 + 0.02 * (2 * rand() - 1)), w = 2 * Math.PI * f;
      addMode(out, board, { f, tau: BOARD.t60 / 6.91 / Math.sqrt(1 + k), amp: (BOARD.w[k] / BOARD.m) * 1.2e-3 * w });
    });
  }

  let y = biquad(out, 'hp', 150, 0.7);
  y = biquad(y, 'lp', clamp(1700 + 12300 * vel ** 1.45, 1600, 14000), 0.7);
  // Short wooden-room early reflections to give the dry clicks natural body.
  const rm = new Float64Array(n);
  for (const [d, rg] of [[Math.round(0.0055 * SR), 0.55], [Math.round(0.0125 * SR), 0.34], [Math.round(0.0215 * SR), 0.2]]) {
    for (let i = d; i < n; i++) rm[i] += rg * y[i - d];
  }
  const rLp = biquad(rm, 'lp', 4500, 0.7);
  const vRef = Math.max(0.15, 0.06 + 0.94 * vel ** 1.35);
  for (let i = 0; i < n; i++) {
    const s = (y[i] + 0.22 * rLp[i]) * OUT_GAIN;
    y[i] = s / (1 + (0.45 * Math.abs(s)) / vRef);
  }
  return ceilPeak([edges(y, 6, Math.min(0.03 * SR, n * 0.2))], -1.2)[0];
}
