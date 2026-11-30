import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Sub Drone',
  range: [24, 60],
  presets: ['abyss', 'metal', 'pulse'],
};

const PRESETS = {
  abyss: {
    subMix: 0.48,
    overtoneMix: 0.56,
    ratios: [2.0, 2.996, 4.012, 5.41, 7.03],
    amps: [0.46, 0.36, 0.3, 0.24, 0.18],
    lfoRate: 0.55,
    lfoDepth: 0.45,
    baseCut: 140,
    velCut: 2400,
    res: 0.4,
    atk: 0.18,
    rel: 0.55,
    pulseDepth: 0.14,
    gain: 0.52,
  },
  metal: {
    subMix: 0.42,
    overtoneMix: 0.64,
    ratios: [1.5, 2.76, 4.07, 5.43, 6.89],
    amps: [0.44, 0.38, 0.32, 0.26, 0.2],
    lfoRate: 0.85,
    lfoDepth: 0.5,
    baseCut: 200,
    velCut: 3000,
    res: 0.52,
    atk: 0.14,
    rel: 0.6,
    pulseDepth: 0.16,
    gain: 0.5,
  },
  pulse: {
    subMix: 0.46,
    overtoneMix: 0.56,
    ratios: [2.0, 3.01, 4.0, 6.02, 8.05],
    amps: [0.48, 0.36, 0.3, 0.22, 0.16],
    lfoRate: 2.2,
    lfoDepth: 0.58,
    baseCut: 160,
    velCut: 2600,
    res: 0.48,
    atk: 0.1,
    rel: 0.45,
    pulseDepth: 0.32,
    gain: 0.52,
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
  midi = 36,
  velocity = 0.8,
  duration = 1.0,
  seed = 1,
  preset = 'abyss',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'abyss';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.05, 20.0);

  const rand = rng((seed * 374761393) ^ (m * 668265263) ^ (presetName.charCodeAt(0) * 1274126177));
  const f0 = midiToHz(m);

  const velAmp = 0.05 + 0.95 * Math.pow(vel, 1.55);
  const velBright = Math.pow(vel, 1.5);

  const totalN = Math.ceil((dur + p.rel + 0.08) * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  // Sub-bass foundation phases + 5 metallic overtone pairs (L/R detuned)
  let phSub1 = rand() * 2 * Math.PI;
  let phSub2 = rand() * 2 * Math.PI;
  const nPart = p.ratios.length;
  const phL = new Float64Array(nPart);
  const phR = new Float64Array(nPart);
  const wL = new Float64Array(nPart);
  const wR = new Float64Array(nPart);
  const modPh = new Float64Array(nPart);
  const modW = new Float64Array(nPart);

  for (let k = 0; k < nPart; k++) {
    phL[k] = rand() * 2 * Math.PI;
    phR[k] = rand() * 2 * Math.PI;
    const det = 1 + (0.0022 + 0.0012 * k);
    wL[k] = (2 * Math.PI * f0 * p.ratios[k]) / SR;
    wR[k] = (2 * Math.PI * f0 * p.ratios[k] * det) / SR;
    modPh[k] = rand() * 2 * Math.PI;
    modW[k] = (2 * Math.PI * (0.28 + 0.23 * k)) / SR;
  }

  const wSub1 = (2 * Math.PI * f0) / SR;
  const wSub2 = (2 * Math.PI * f0 * 1.003) / SR;

  let env = 0;
  const atkA = 1 - Math.exp(-1 / (p.atk * 0.42 * SR));
  const relA = 1 - Math.exp(-1 / (p.rel * 0.34 * SR));

  let lfoPh = rand() * 2 * Math.PI;
  const lfoW = (2 * Math.PI * p.lfoRate) / SR;

  // Resonant SVF on the metallic overtone layer (keeps sub foundation clean and massive)
  let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
  const kRes = 2 - 1.6 * p.res;

  // Subtle dark rumble noise filtered low
  let nLp = 0;
  const nLpA = 1 - Math.exp((-2 * Math.PI * 180) / SR);

  // Stereo diffusion taps
  const erLen = Math.ceil(0.052 * SR);
  const erL = new Float64Array(erLen);
  const erR = new Float64Array(erLen);
  let erIdx = 0;
  const t1 = Math.round(0.019 * SR), t2 = Math.round(0.037 * SR);
  const t3 = Math.round(0.023 * SR), t4 = Math.round(0.047 * SR);

  for (let i = 0; i < totalN; i++) {
    if (i < gateN) {
      env += (1 - env) * atkA;
    } else {
      env *= 1 - relA;
    }

    lfoPh += lfoW;
    const lfo = Math.sin(lfoPh);
    const pulseMod = 1 - p.pulseDepth * 0.5 + p.pulseDepth * 0.5 * lfo;

    // Sub foundation (clean sine + warm 2nd harmonic saturation)
    phSub1 += wSub1;
    phSub2 += wSub2;
    const subCore = Math.sin(phSub1) + 0.22 * Math.sin(phSub2 * 2);
    const subSig = Math.tanh(subCore * (1.05 + 0.45 * velBright)) * p.subMix;

    // Metallic evolving overtone cloud
    let ovL = 0;
    let ovR = 0;
    for (let k = 0; k < nPart; k++) {
      phL[k] += wL[k];
      phR[k] += wR[k];
      modPh[k] += modW[k];
      const mAmp = p.amps[k] * (0.55 + 0.45 * Math.sin(modPh[k]));
      const fmAmt = (0.15 + 1.35 * velBright) * (1 + 0.15 * k);
      const sL = Math.sin(phL[k] + fmAmt * Math.sin(phR[k] * 0.5));
      const sR = Math.sin(phR[k] + fmAmt * Math.sin(phL[k] * 0.5));
      ovL += sL * mAmp;
      ovR += sR * mAmp;
    }

    // Subtle dark air/rumble
    nLp += ((rand() * 2 - 1) - nLp) * nLpA;
    const ovGain = p.overtoneMix * (0.12 + 1.45 * velBright);
    const inL = ovL * ovGain + nLp * 0.08;
    const inR = ovR * ovGain - nLp * 0.08;

    // Sweeping resonant lowpass on overtones
    const cut = clamp(
      (p.baseCut * (0.6 + 0.4 * velBright) + p.velCut * Math.pow(vel, 2.0)) * (1 + p.lfoDepth * lfo),
      75,
      SR * 0.38
    );
    const g = Math.tan((Math.PI * cut) / SR);
    const a1 = 1 / (1 + g * (g + kRes));
    const a2 = g * a1;
    const a3 = g * a2;

    const v3L = inL - l2;
    const v1L = a1 * l1 + a2 * v3L;
    const v2L = l2 + a2 * l1 + a3 * v3L;
    l1 = 2 * v1L - l1;
    l2 = 2 * v2L - l2;

    const v3R = inR - r2;
    const v1R = a1 * r1 + a2 * v3R;
    const v2R = r2 + a2 * r1 + a3 * v3R;
    r1 = 2 * v1R - r1;
    r2 = 2 * v2R - r2;

    // Stereo space on overtones only (keep sub centered)
    erL[erIdx] = v2L;
    erR[erIdx] = v2R;
    const spL = 0.55 * erR[(erIdx - t1 + erLen) % erLen] + 0.45 * erL[(erIdx - t2 + erLen) % erLen];
    const spR = 0.55 * erL[(erIdx - t3 + erLen) % erLen] + 0.45 * erR[(erIdx - t4 + erLen) % erLen];
    erIdx = (erIdx + 1) % erLen;

    const outL = (subSig + v2L + spL * 0.32) * pulseMod * env * velAmp * p.gain;
    const outR = (subSig + v2R + spR * 0.32) * pulseMod * env * velAmp * p.gain;

    L[i] = outL;
    R[i] = outR;
  }

  const fadeInN = Math.min(Math.round(0.005 * SR), totalN);
  const fadeOutN = Math.min(Math.round(0.015 * SR), totalN);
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
