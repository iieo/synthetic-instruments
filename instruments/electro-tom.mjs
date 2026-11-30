import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Electro Tom',
  voices: ['high', 'mid', 'low', 'floor', 'laserTom'],
};

const VOICES = {
  high: {
    fStart: 420,
    fEnd: 175,
    pitchTau: 0.036,
    bodyTau: 0.16,
    noiseAmt: 0.46,
    noiseTau: 0.022,
    noiseCut: 2400,
    drive: 1.7,
    len: 0.48,
    gain: 0.56,
  },
  mid: {
    fStart: 310,
    fEnd: 128,
    pitchTau: 0.044,
    bodyTau: 0.21,
    noiseAmt: 0.44,
    noiseTau: 0.025,
    noiseCut: 1900,
    drive: 1.75,
    len: 0.56,
    gain: 0.58,
  },
  low: {
    fStart: 230,
    fEnd: 92,
    pitchTau: 0.052,
    bodyTau: 0.26,
    noiseAmt: 0.42,
    noiseTau: 0.028,
    noiseCut: 1500,
    drive: 1.8,
    len: 0.66,
    gain: 0.6,
  },
  floor: {
    fStart: 170,
    fEnd: 64,
    pitchTau: 0.062,
    bodyTau: 0.33,
    noiseAmt: 0.38,
    noiseTau: 0.032,
    noiseCut: 1200,
    drive: 1.9,
    len: 0.78,
    gain: 0.62,
  },
  laserTom: {
    fStart: 980,
    fEnd: 115,
    pitchTau: 0.075,
    bodyTau: 0.24,
    noiseAmt: 0.32,
    noiseTau: 0.018,
    noiseCut: 3600,
    drive: 2.1,
    len: 0.62,
    gain: 0.56,
  },
};

function clamp(x, lo, hi) {
  if (!Number.isFinite(x)) return lo;
  return x < lo ? lo : x > hi ? hi : x;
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
  voice = 'high',
  velocity = 0.8,
  seed = 1,
} = {}) {
  const voiceName = typeof voice === 'string' && Object.hasOwn(VOICES, voice) ? voice : 'high';
  const v = VOICES[voiceName];
  const vel = clamp(velocity, 0.02, 1.0);
  const rand = rng((seed * 73856093) ^ (voiceName.charCodeAt(0) * 19349663) ^ (voiceName.length * 83492791));

  // Nonlinear velocity dynamics (~10-12 dB) + velocity-driven slap brightness & pitch bend
  const velAmp = 0.05 + 0.95 * Math.pow(vel, 1.55);
  const velBright = Math.pow(vel, 1.5);

  const totalN = Math.ceil(v.len * SR);
  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  const fStart = v.fStart * (0.82 + 0.32 * velBright) * (0.985 + 0.03 * rand());
  const fEnd = v.fEnd * (0.985 + 0.03 * rand());

  let ph1 = 0;
  let ph2 = 0;

  // Noise bandpass SVF (Simmons white-noise slap filter)
  const nCut = clamp(v.noiseCut * (0.45 + 1.15 * velBright), 350, 8500);
  const nG = Math.tan((Math.PI * nCut) / SR);
  const nK = 1.15;
  const nA1 = 1 / (1 + nG * (nG + nK));
  const nA2 = nG * nA1;
  const nA3 = nG * nA2;
  let nIc1 = 0, nIc2 = 0;

  // Body velocity-coupled tone lowpass (so loud hits have punchier harmonic overtones)
  let bodyLp = 0;
  const bodyCut = clamp(v.fEnd * (2.6 + 11.0 * velBright), 280, 9000);
  const bodyLpA = 1 - Math.exp((-2 * Math.PI * bodyCut) / SR);

  // Subtle stereo room reflections
  const erLen = Math.ceil(0.028 * SR);
  const erBuf = new Float64Array(erLen);
  let erIdx = 0;
  const tapL = Math.round(0.009 * SR);
  const tapR = Math.round(0.015 * SR);

  const drive = v.drive * (0.65 + 0.65 * velBright);
  const atkSamples = Math.max(1, Math.round(0.0008 * SR));

  for (let i = 0; i < totalN; i++) {
    const t = i / SR;
    const atk = i < atkSamples ? i / atkSamples : 1.0;

    // Snappy exponential pitch drop (classic Simmons SDS-V)
    const fInst = fEnd + (fStart - fEnd) * Math.exp(-t / v.pitchTau);
    ph1 += (2 * Math.PI * fInst) / SR;
    ph2 += (2 * Math.PI * fInst * 1.503) / SR;

    // Triangle-tinted sine oscillator + subtle harmonic shell ring (velocity-brightened)
    const s1 =
      Math.sin(ph1) +
      (0.08 + 0.24 * velBright) * Math.sin(3 * ph1) * Math.exp(-t / (v.bodyTau * 0.75));
    const s2 =
      Math.sin(ph2) * (0.08 + 0.26 * velBright) * Math.exp(-t / (v.bodyTau * 0.85));
    const bodyEnv = Math.exp(-t / v.bodyTau);
    const bodyRaw = Math.tanh((s1 + s2) * drive) * bodyEnv;
    bodyLp += (bodyRaw - bodyLp) * bodyLpA;

    // Filtered white-noise slap transient
    const wNoise = rand() * 2 - 1;
    const v3 = wNoise - nIc2;
    const v1 = nA1 * nIc1 + nA2 * v3;
    const v2 = nIc2 + nA2 * nIc1 + nA3 * v3;
    nIc1 = 2 * v1 - nIc1;
    nIc2 = 2 * v2 - nIc2;
    const slapEnv = Math.exp(-t / v.noiseTau);
    const slap = (v1 * nK * 1.35 + v2 * 0.4) * slapEnv * v.noiseAmt * (0.35 + 0.95 * velBright);

    const dry = (bodyLp + slap) * atk * velAmp * v.gain;

    erBuf[erIdx] = dry;
    const rL = erBuf[(erIdx - tapL + erLen) % erLen];
    const rR = erBuf[(erIdx - tapR + erLen) % erLen];
    erIdx = (erIdx + 1) % erLen;

    L[i] = dry + rL * 0.16;
    R[i] = dry + rR * 0.16;
  }

  const fadeOutN = Math.min(Math.round(0.012 * SR), totalN);
  for (let i = 0; i < fadeOutN; i++) {
    const w = i / fadeOutN;
    L[totalN - 1 - i] *= w;
    R[totalN - 1 - i] *= w;
  }

  softCeiling(L, 0.86);
  softCeiling(R, 0.86);
  return [L, R];
}
