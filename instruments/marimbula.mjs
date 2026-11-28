import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Marimbula',
  range: [28, 60],
  presets: ['thumb', 'slap', 'warm'],
};

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

function makeBiquad(type, fc, q, gainDb = 0) {
  const f = clamp(fc, 20, SR * 0.45);
  const w0 = (2 * Math.PI * f) / SR;
  const c = Math.cos(w0);
  const s = Math.sin(w0);
  const alpha = s / (2 * Math.max(0.1, q));
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === 'lp') {
    b0 = (1 - c) * 0.5; b1 = 1 - c; b2 = (1 - c) * 0.5;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  } else if (type === 'hp') {
    b0 = (1 + c) * 0.5; b1 = -(1 + c); b2 = (1 + c) * 0.5;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  } else if (type === 'bp') {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  } else if (type === 'peak') {
    const A = 10 ** (gainDb / 40);
    b0 = 1 + alpha * A; b1 = -2 * c; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = -2 * c; a2 = 1 - alpha / A;
  }
  const inv = 1 / a0;
  return { b0: b0 * inv, b1: b1 * inv, b2: b2 * inv, a1: a1 * inv, a2: a2 * inv, z1: 0, z2: 0 };
}

function stepBiquad(f, x) {
  const y = f.b0 * x + f.z1;
  f.z1 = f.b1 * x - f.a1 * y + f.z2;
  f.z2 = f.b2 * x - f.a2 * y;
  return y;
}

function softCeiling(x, thresh = 0.84, maxVal = 0.91) {
  const a = Math.abs(x);
  if (a <= thresh) return x;
  const span = maxVal - thresh;
  return Math.sign(x) * (thresh + span * Math.tanh((a - thresh) / span));
}

function applyStereoER(L, R, wet = 0.14) {
  const n = L.length;
  const tL = [[Math.round(0.009 * SR), 0.34], [Math.round(0.019 * SR), -0.22], [Math.round(0.031 * SR), 0.14]];
  const tR = [[Math.round(0.011 * SR), 0.32], [Math.round(0.022 * SR), -0.21], [Math.round(0.035 * SR), 0.13]];
  const oL = new Float64Array(n), oR = new Float64Array(n);
  let lpL = 0, lpR = 0;
  for (let i = 0; i < n; i++) {
    let eL = 0, eR = 0;
    for (let t = 0; t < tL.length; t++) {
      const idx = i - tL[t][0];
      if (idx >= 0) eL += L[idx] * tL[t][1];
    }
    for (let t = 0; t < tR.length; t++) {
      const idx = i - tR[t][0];
      if (idx >= 0) eR += R[idx] * tR[t][1];
    }
    lpL += 0.48 * (eL - lpL);
    lpR += 0.48 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 44,
  velocity = 0.8,
  duration = 1.6,
  preset = 'thumb',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 44, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.6, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'thumb';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 2246822519 + Math.round(m * 79) * 2654435761 + pr.charCodeAt(0) * 1597334677) >>> 0 || 1);

  const f0 = midiToHz(m);
  const tail = clamp(1.25 * (110 / Math.max(40, f0)) ** 0.3, 0.65, 1.9);
  const n = Math.ceil((dur + tail) * SR);

  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const baseTau = clamp(0.95 * (110 / Math.max(40, f0)) ** 0.35, 0.45, 1.45);
  const brightMul = pr === 'slap' ? 1.45 : pr === 'warm' ? 0.68 : 1.0;

  // Wide spring-steel bass blade modes:
  // Deep fundamental + symmetrically detuned doublet + velocity-driven metallic/woody overtones
  const dSplit = 0.0012 + 0.0005 * rand();
  const modes = [
    { ratio: 1.0 - dSplit, amp: 0.66, tau: baseTau, pan: -0.08 },
    { ratio: 1.0 + dSplit, amp: 0.64, tau: baseTau * 0.94, pan: 0.10 },
    { ratio: 2.001, amp: (0.04 + 0.72 * (vel ** 1.9)) * brightMul, tau: baseTau * 0.78, pan: 0.14 },
    { ratio: 3.004 + (rand() - 0.5) * 0.02, amp: (0.02 + 0.58 * (vel ** 2.1)) * brightMul, tau: baseTau * 0.62, pan: -0.18 },
    { ratio: 4.84 + (rand() - 0.5) * 0.06, amp: (0.01 + 0.44 * (vel ** 2.2)) * brightMul, tau: baseTau * 0.44, pan: 0.20 },
    { ratio: 6.28 + (rand() - 0.5) * 0.10, amp: (0.005 + 0.32 * (vel ** 2.3)) * brightMul, tau: baseTau * 0.30, pan: -0.22 },
  ].filter((md) => f0 * md.ratio < SR * 0.42);

  const phases = new Float64Array(modes.length);
  const envs = new Float64Array(modes.length).fill(1);
  const decs = modes.map((md) => Math.exp(-1 / (md.tau * SR)));

  // Hollow wooden crate Helmholtz air cavity & plywood panel resonances
  const crateL = [
    makeBiquad('peak', 82, 2.2, pr === 'warm' ? 4.2 : 3.2),
    makeBiquad('peak', 162, 2.5, 2.8),
    makeBiquad('peak', 310, 2.8, 2.4),
    makeBiquad('peak', 640, 2.8, pr === 'slap' ? 3.5 : 2.0),
  ];
  const crateR = [
    makeBiquad('peak', 86, 2.2, pr === 'warm' ? 4.0 : 3.0),
    makeBiquad('peak', 170, 2.5, 2.6),
    makeBiquad('peak', 325, 2.8, 2.3),
    makeBiquad('peak', 670, 2.8, pr === 'slap' ? 3.3 : 1.9),
  ];

  // Helmholtz wooden crate thump + thumb/slap attack
  const thumpBp = makeBiquad('bp', 92, 2.4);
  const slapBp = makeBiquad('bp', pr === 'slap' ? 1850 + 1400 * vel : 950 + 900 * vel, 1.5);
  const toneFc = clamp((pr === 'warm' ? 220 : 280) + 2900 * (vel ** 1.75) * brightMul + f0 * 1.1, 220, 6800);
  const toneL = makeBiquad('lp', toneFc, 0.72);
  const toneR = makeBiquad('lp', toneFc * 1.04, 0.72);
  const hpL = makeBiquad('hp', 30, 0.72);
  const hpR = makeBiquad('hp', 30, 0.72);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const atkSamples = Math.max(10, Math.round(((pr === 'warm' ? 0.0045 : 0.0026) - 0.0015 * vel) * SR));
  const twoPiOverSr = (2 * Math.PI) / SR;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = i < atkSamples ? 0.5 - 0.5 * Math.cos((Math.PI * i) / atkSamples) : 1;
    // Slight large-amplitude pitch drop on hard bass blade pluck
    const pitchMul = 1 + (0.012 + 0.015 * (pr === 'slap' ? 1 : 0)) * vel * Math.exp(-t * 28);

    let sL = 0, sR = 0;
    for (let k = 0; k < modes.length; k++) {
      const md = modes[k];
      phases[k] += f0 * md.ratio * pitchMul * twoPiOverSr;
      envs[k] *= decs[k];
      const v = Math.sin(phases[k]) * md.amp * envs[k] * atk;
      sL += v * (0.5 - 0.5 * md.pan);
      sR += v * (0.5 + 0.5 * md.pan);
    }

    // Subtle bridge/blade warmth saturation at high velocity
    const satDrive = 1 + 1.4 * (vel ** 1.6) * (pr === 'slap' ? 1.4 : 1.0);
    sL = Math.tanh(sL * satDrive) / satDrive;
    sR = Math.tanh(sR * satDrive) / satDrive;

    // Hollow wooden crate Helmholtz thump + thumb/slap knock
    let knock = 0;
    if (i < 420) {
      const nVal = rand() * 2 - 1;
      const thumpEnv = Math.sin((Math.PI * i) / 420) ** 1.6;
      knock += stepBiquad(thumpBp, nVal * thumpEnv) * (0.75 + 0.45 * vel);
      if (i < 160) {
        const slEnv = Math.sin((Math.PI * i) / 160) ** 2;
        knock += stepBiquad(slapBp, nVal * slEnv) * (pr === 'slap' ? 0.85 : 0.28) * (0.3 + 0.7 * vel);
      }
    }

    let yL = (sL + knock * 0.42) * velAmp;
    let yR = (sR + knock * 0.40) * velAmp;

    for (let b = 0; b < crateL.length; b++) {
      yL = stepBiquad(crateL[b], yL);
      yR = stepBiquad(crateR[b], yR);
    }

    rawL[i] = stepBiquad(hpL, stepBiquad(toneL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(toneR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.14);

  const gain = 0.68;
  const fadeOut = Math.max(1, Math.round(0.04 * SR));
  for (let i = 0; i < n; i++) {
    const env = i >= n - fadeOut ? (n - 1 - i) / fadeOut : 1;
    outL[i] = softCeiling(outL[i] * gain * env);
    outR[i] = softCeiling(outR[i] * gain * env);
  }

  return [outL, outR];
}
