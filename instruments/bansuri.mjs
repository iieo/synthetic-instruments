import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Bansuri',
  range: [53, 89],
  presets: ['bamboo', 'meend', 'breathy'],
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

function applyStereoER(L, R, wet = 0.18) {
  const n = L.length;
  const tL = [[Math.round(0.011 * SR), 0.35], [Math.round(0.023 * SR), -0.24], [Math.round(0.037 * SR), 0.16]];
  const tR = [[Math.round(0.014 * SR), 0.33], [Math.round(0.027 * SR), -0.23], [Math.round(0.042 * SR), 0.15]];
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
    lpL += 0.52 * (eL - lpL);
    lpR += 0.52 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 69,
  velocity = 0.8,
  duration = 1.6,
  preset = 'bamboo',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 69, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.6, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'bamboo';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 3266489917 + Math.round(m * 103) * 1597334677 + pr.charCodeAt(0) * 2654435761) >>> 0 || 1);

  const f0 = midiToHz(m);
  const relSec = 0.24;
  const n = Math.ceil((dur + relSec) * SR);

  // Nonlinear breath dynamics (~11 dB between v=0.35 and v=0.85)
  const velAmp = 0.04 + 0.96 * (vel ** 1.5);
  const regNorm = clamp((m - meta.range[0]) / (meta.range[1] - meta.range[0]), 0, 1);

  // Bamboo flute harmonic profile: warm fundamental + velocity-driven 2nd..6th harmonics
  const hWeights = [
    1.0,
    (0.14 + 0.52 * (vel ** 1.35)) * (1.0 - 0.35 * regNorm),
    (0.05 + 0.28 * (vel ** 1.55)) * (1.0 - 0.45 * regNorm),
    (0.02 + 0.14 * (vel ** 1.75)) * (1.0 - 0.55 * regNorm),
    (0.008 + 0.07 * (vel ** 1.9)) * (1.0 - 0.65 * regNorm),
    (0.003 + 0.035 * (vel ** 2.0)) * (1.0 - 0.7 * regNorm),
  ];

  // Breath halo & chiff filters
  const breathBp1 = makeBiquad('bp', clamp(f0 * 2.1, 500, 4200), 1.4);
  const breathBp2 = makeBiquad('bp', clamp(2400 + 2200 * vel, 1800, 6200), 1.1);
  const chiffBp = makeBiquad('bp', clamp(f0 * 2.8 + 400, 1200, 5800), 2.0);

  // Warm bamboo bore formant + velocity-coupled radiation LP
  const boreL = makeBiquad('peak', clamp(f0 * 1.05, 220, 1800), 1.8, 2.5);
  const boreR = makeBiquad('peak', clamp(f0 * 1.08, 220, 1800), 1.8, 2.4);
  const outFc = clamp(f0 * (1.6 + 2.8 * (vel ** 1.3)) + 500 + 1800 * vel, 900, 10500);
  const lpL = makeBiquad('lp', outFc, 0.68);
  const lpR = makeBiquad('lp', outFc * 1.03, 0.68);
  const hpL = makeBiquad('hp', 120, 0.7);
  const hpR = makeBiquad('hp', 120, 0.7);

  const breathGain = pr === 'breathy' ? 0.22 : pr === 'meend' ? 0.11 : 0.13;
  const vibRate = 4.6 + 0.5 * rand();
  const vibDepthSemis = pr === 'meend' ? 0.22 : 0.10;

  // Smooth slow breath-pressure random wander
  let wander = 0;
  let wanderTarget = 0;
  let wanderTimer = 0;

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const twoPiOverSr = (2 * Math.PI) / SR;
  let phase = 0;

  const atkTime = pr === 'breathy' ? 0.085 : 0.068;

  for (let i = 0; i < n; i++) {
    const t = i / SR;

    // Update organic breath wander every ~70 ms
    if (wanderTimer <= 0) {
      wanderTarget = (rand() * 2 - 1) * 0.045;
      wanderTimer = Math.round((0.055 + 0.04 * rand()) * SR);
    }
    wanderTimer--;
    wander += 0.0008 * (wanderTarget - wander);

    // Organic breath envelope: gentle chiff -> smooth bloom -> sustained breath -> soft release
    let env;
    if (t < atkTime) {
      const k = t / atkTime;
      env = 0.5 - 0.5 * Math.cos(Math.PI * k);
    } else if (t < dur) {
      env = 1.0;
    } else {
      const k = clamp((t - dur) / relSec, 0, 1);
      env = 0.5 + 0.5 * Math.cos(Math.PI * k);
    }

    // Bloom factor: harmonics open organically over first 140 ms
    const bloom = 0.45 + 0.55 * (1 - Math.exp(-t / 0.095));

    // Coupled pitch + amplitude + timbre vibrato
    const vibRise = clamp((t - 0.22) / 0.28, 0, 1);
    const vibOsc = Math.sin(2 * Math.PI * vibRate * t + 0.3 * Math.sin(2 * Math.PI * 1.1 * t));
    const vibSemis = vibOsc * vibDepthSemis * vibRise;
    const ampVib = 1 + 0.075 * vibOsc * vibRise + wander;

    // Expressive gentle meend pitch slide for 'meend' preset + tiny natural flat onset scoop
    let slideSemis = -0.14 * Math.exp(-t / 0.032);
    if (pr === 'meend') {
      const g = clamp(t / 0.26, 0, 1);
      slideSemis = -2.0 * (1 - (0.5 - 0.5 * Math.cos(Math.PI * g)));
    }

    const fInst = f0 * 2 ** ((slideSemis + vibSemis + wander * 0.25) / 12);
    phase += fInst * twoPiOverSr;

    // Harmonic tone synthesis with bloom- and vibrato-coupled upper partials
    const timbreMod = bloom * (1 + 0.18 * vibOsc * vibRise);
    let tone = 0;
    for (let h = 0; h < hWeights.length; h++) {
      const fh = fInst * (h + 1);
      if (fh >= SR * 0.44) break;
      const hm = h === 0 ? 1 : timbreMod;
      tone += Math.sin(phase * (h + 1)) * hWeights[h] * hm;
    }

    // Rich bamboo breath halo + attack chiff
    const n1 = rand() * 2 - 1;
    const n2 = rand() * 2 - 1;
    const chiffEnv = Math.exp(-t / 0.032) * (1 - Math.exp(-t / 0.004));
    const chiff = stepBiquad(chiffBp, n1) * chiffEnv * (0.35 + 0.55 * vel) * (pr === 'breathy' ? 1.4 : 1.0);
    const halo1 = stepBiquad(breathBp1, n1) * breathGain * (0.45 + 0.65 * vel) * env * ampVib;
    const halo2 = stepBiquad(breathBp2, n2) * breathGain * 0.55 * (0.35 + 0.75 * vel) * env * ampVib;

    const sig = tone * env * ampVib;
    const yL = stepBiquad(boreL, sig + halo1 * 0.95 + halo2 * 0.8 + chiff * 0.9) * velAmp;
    const yR = stepBiquad(boreR, sig * 0.98 + halo1 * 0.85 + halo2 * 1.05 + chiff * 1.05) * velAmp;

    rawL[i] = stepBiquad(hpL, stepBiquad(lpL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(lpR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.19);

  const gain = 0.145;
  for (let i = 0; i < n; i++) {
    outL[i] = softCeiling(outL[i] * gain);
    outR[i] = softCeiling(outR[i] * gain);
  }

  return [outL, outR];
}
