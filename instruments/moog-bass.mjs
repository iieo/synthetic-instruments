import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Moog Bass',
  range: [24, 67],
  presets: ['fat', 'punchy', 'acid'],
};

const PRESETS = {
  fat: {
    detune: [-7, 7, -1200], // cents: osc1, osc2, osc3 (sub -1 oct)
    waves: ['saw', 'saw', 'sqr'],
    mix: [0.46, 0.44, 0.34],
    baseCut: 140,
    envCut: 2400,
    res: 0.36,
    fAtk: 0.004,
    fDec: 0.28,
    fSus: 0.22,
    aAtk: 0.003,
    aRel: 0.14,
    drive: 1.55,
    lfoRate: 1.8,
    lfoDepth: 0.14,
    gain: 0.58,
  },
  punchy: {
    detune: [-5, 5, 0],
    waves: ['saw', 'sqr', 'saw'],
    mix: [0.5, 0.38, 0.32],
    baseCut: 160,
    envCut: 3600,
    res: 0.44,
    fAtk: 0.002,
    fDec: 0.15,
    fSus: 0.16,
    aAtk: 0.002,
    aRel: 0.11,
    drive: 1.85,
    lfoRate: 2.6,
    lfoDepth: 0.12,
    gain: 0.6,
  },
  acid: {
    detune: [-3, 4, -1200],
    waves: ['saw', 'saw', 'saw'],
    mix: [0.62, 0.28, 0.18],
    baseCut: 190,
    envCut: 4400,
    res: 0.72,
    fAtk: 0.002,
    fDec: 0.22,
    fSus: 0.14,
    aAtk: 0.002,
    aRel: 0.12,
    drive: 2.1,
    lfoRate: 3.4,
    lfoDepth: 0.2,
    gain: 0.56,
  },
};

function clamp(x, lo, hi) {
  if (!Number.isFinite(x)) return lo;
  return x < lo ? lo : x > hi ? hi : x;
}

function polyBlep(t, dt) {
  if (t < dt) {
    const u = t / dt;
    return u + u - u * u - 1;
  }
  if (t > 1 - dt) {
    const u = (t - 1) / dt;
    return u * u + u + u + 1;
  }
  return 0;
}

function softCeiling(buf, ceiling = 0.86) {
  const knee = ceiling * 0.85;
  const span = ceiling - knee;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const ax = Math.abs(x);
    if (ax > knee) {
      buf[i] = Math.sign(x) * (knee + span * Math.tanh((ax - knee) / span));
    }
  }
}

export function render({
  midi = 40,
  velocity = 0.8,
  duration = 1.0,
  seed = 1,
  preset = 'fat',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'fat';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.04, 20.0);

  const rand = rng((seed * 73856093) ^ (m * 19349663) ^ (presetName.charCodeAt(0) * 83492791));
  const f0 = midiToHz(m);

  // Nonlinear velocity dynamics (~10-12 dB between 0.35 and 0.85) + brightness coupling
  const velAmp = 0.06 + 0.94 * Math.pow(vel, 1.38);
  const velBright = Math.pow(vel, 1.65);

  const relSec = p.aRel;
  const totalN = Math.ceil((dur + relSec + 0.05) * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  // 3 oscillators with randomized initial phase and gentle analog drift
  const ph = [rand(), rand(), rand()];
  const driftState = [0, 0, 0];
  const driftMul = [
    2 ** (p.detune[0] / 1200),
    2 ** (p.detune[1] / 1200),
    2 ** (p.detune[2] / 1200),
  ];

  // 2x oversampled 4-pole nonlinear transistor ladder filter state
  const OS = 2;
  const fsOs = SR * OS;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0;

  let aEnv = 0;
  let fEnv = 0;
  const aAtkCoeff = 1 - Math.exp(-1 / (p.aAtk * SR));
  const aRelCoeff = 1 - Math.exp(-1 / (relSec * 0.32 * SR));
  const fAtkCoeff = 1 - Math.exp(-1 / (p.fAtk * SR));
  const fDecCoeff = 1 - Math.exp(-1 / (p.fDec * SR));
  const driftCoeff = 1 - Math.exp(-2 * Math.PI * 1.4 / SR);

  let lfoPh = rand();
  let fStage = 0; // 0 = attack, 1 = decay

  // DC blocker state
  let dcX = 0, dcY = 0;
  const dcR = 1 - (2 * Math.PI * 18) / SR;

  // Short stereo early reflection buffer
  const erLen = Math.ceil(0.032 * SR);
  const erBuf = new Float64Array(erLen);
  let erIdx = 0;
  const tapL1 = Math.round(0.0087 * SR);
  const tapL2 = Math.round(0.0193 * SR);
  const tapR1 = Math.round(0.0113 * SR);
  const tapR2 = Math.round(0.0241 * SR);
  let erLpL = 0, erLpR = 0;
  const erLpA = 1 - Math.exp(-2 * Math.PI * 2600 / SR);

  const keyTrack = Math.pow(f0 / 110, 0.55);
  const drive = p.drive * (0.7 + 0.6 * velBright);
  const resK = clamp(p.res * (0.85 + 0.25 * velBright), 0.05, 0.92) * 3.85;

  for (let i = 0; i < totalN; i++) {
    const gate = i < gateN;
    if (gate) {
      aEnv += (1 - aEnv) * aAtkCoeff;
      if (fStage === 0) {
        fEnv += (1.02 - fEnv) * fAtkCoeff;
        if (fEnv >= 0.995) {
          fEnv = 1.0;
          fStage = 1;
        }
      } else {
        fEnv += (p.fSus - fEnv) * fDecCoeff;
      }
    } else {
      aEnv *= 1 - aRelCoeff;
      fEnv *= 1 - fDecCoeff * 1.5;
    }

    // Subtle analog pitch wander per oscillator
    for (let o = 0; o < 3; o++) {
      driftState[o] += ((rand() * 2 - 1) - driftState[o]) * driftCoeff;
    }

    lfoPh += p.lfoRate / SR;
    if (lfoPh >= 1) lfoPh -= 1;
    const lfo = Math.sin(2 * Math.PI * lfoPh);

    // Filter cutoff with velocity + envelope + key-tracking + slow LFO
    const cutRaw =
      (p.baseCut * (0.45 + 1.4 * velBright) +
        p.envCut * (0.12 + 1.6 * velBright) * fEnv) *
      keyTrack *
      (1 + p.lfoDepth * lfo);
    const fc = clamp(cutRaw, 45, SR * 0.42);
    const g = Math.min(0.82, Math.tan((Math.PI * fc) / fsOs));
    const gNorm = g / (1 + g);

    let yOut = 0;
    for (let os = 0; os < OS; os++) {
      let oscSum = 0;
      for (let o = 0; o < 3; o++) {
        const centsDrift = driftState[o] * 3.2;
        const freq = f0 * driftMul[o] * (1 + centsDrift * 0.0005776);
        const dt = clamp(freq / fsOs, 1e-6, 0.45);
        ph[o] += dt;
        if (ph[o] >= 1) ph[o] -= 1;
        const t = ph[o];
        let s;
        if (p.waves[o] === 'saw') {
          s = 2 * t - 1 - polyBlep(t, dt);
        } else {
          const pw = 0.5 + 0.06 * lfo;
          s = (t < pw ? 1 : -1) + polyBlep(t, dt) - polyBlep((t + 1 - pw) % 1, dt);
        }
        oscSum += s * p.mix[o];
      }

      // Nonlinear Moog 4-pole ladder with tanh saturation
      const u = Math.tanh(oscSum * drive - resK * Math.tanh(s4));
      s1 += (Math.tanh(u) - Math.tanh(s1)) * gNorm;
      s2 += (Math.tanh(s1) - Math.tanh(s2)) * gNorm;
      s3 += (Math.tanh(s2) - Math.tanh(s3)) * gNorm;
      s4 += (Math.tanh(s3) - Math.tanh(s4)) * gNorm;
      yOut += s4;
    }
    yOut *= 0.5;

    // DC block
    const dcOut = yOut - dcX + dcR * dcY;
    dcX = yOut;
    dcY = dcOut;

    const dry = dcOut * aEnv * velAmp * p.gain;

    // Subtle stereo early reflections
    erBuf[erIdx] = dry;
    const rL =
      0.6 * erBuf[(erIdx - tapL1 + erLen) % erLen] +
      0.4 * erBuf[(erIdx - tapL2 + erLen) % erLen];
    const rR =
      0.6 * erBuf[(erIdx - tapR1 + erLen) % erLen] +
      0.4 * erBuf[(erIdx - tapR2 + erLen) % erLen];
    erIdx = (erIdx + 1) % erLen;

    erLpL += (rL - erLpL) * erLpA;
    erLpR += (rR - erLpR) * erLpA;

    L[i] = dry + erLpL * 0.14;
    R[i] = dry + erLpR * 0.14;
  }

  // Click-free edge fades
  const fadeInN = Math.min(Math.round(0.0015 * SR), totalN);
  const fadeOutN = Math.min(Math.round(0.008 * SR), totalN);
  for (let i = 0; i < fadeInN; i++) {
    const w = i / fadeInN;
    L[i] *= w;
    R[i] *= w;
  }
  for (let i = 0; i < fadeOutN; i++) {
    const w = i / fadeOutN;
    L[totalN - 1 - i] *= w;
    R[totalN - 1 - i] *= w;
  }

  softCeiling(L, 0.86);
  softCeiling(R, 0.86);
  return [L, R];
}
