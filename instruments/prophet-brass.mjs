import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Prophet Brass',
  range: [36, 84],
  presets: ['classic', 'fanfare', 'soft'],
};

const PRESETS = {
  classic: {
    detune: [-9, 9, 0],
    mix: [0.48, 0.48, 0.16],
    baseCut: 260,
    envCut: 3400,
    res: 0.32,
    fAtk: 0.065,
    fDec: 0.42,
    fSus: 0.44,
    aAtk: 0.028,
    aRel: 0.24,
    pitchScoop: -14,
    scoopTau: 0.032,
    vibRate: 5.2,
    vibDepth: 4.5,
    drive: 1.35,
    gain: 0.64,
  },
  fanfare: {
    detune: [-13, 12, 3],
    mix: [0.45, 0.45, 0.34],
    baseCut: 340,
    envCut: 4800,
    res: 0.38,
    fAtk: 0.048,
    fDec: 0.36,
    fSus: 0.56,
    aAtk: 0.018,
    aRel: 0.28,
    pitchScoop: -18,
    scoopTau: 0.025,
    vibRate: 5.6,
    vibDepth: 5.5,
    drive: 1.6,
    gain: 0.62,
  },
  soft: {
    detune: [-6, 6, -1200],
    mix: [0.46, 0.46, 0.2],
    baseCut: 220,
    envCut: 1900,
    res: 0.2,
    fAtk: 0.11,
    fDec: 0.58,
    fSus: 0.42,
    aAtk: 0.055,
    aRel: 0.32,
    pitchScoop: -8,
    scoopTau: 0.045,
    vibRate: 4.6,
    vibDepth: 3.5,
    drive: 1.15,
    gain: 0.66,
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
  midi = 60,
  velocity = 0.8,
  duration = 1.0,
  seed = 1,
  preset = 'classic',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'classic';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.05, 20.0);

  const rand = rng((seed * 1664525) ^ (m * 1013904223) ^ (presetName.charCodeAt(0) * 69069));
  const f0 = midiToHz(m);

  const velAmp = 0.05 + 0.95 * Math.pow(vel, 1.55);
  const velBright = Math.pow(vel, 1.35);

  const totalN = Math.ceil((dur + p.aRel + 0.08) * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  const ph = [rand(), rand(), rand()];
  const drift = [0, 0, 0];
  const driftA = 1 - Math.exp(-2 * Math.PI * 1.1 / SR);
  const detMul = p.detune.map((c) => 2 ** (c / 1200));

  // Two cascaded SVFs for rich 24dB brassy lowpass (L and R slightly offset for analog stereo)
  let l1a = 0, l2a = 0, l1b = 0, l2b = 0;
  let r1a = 0, r2a = 0, r1b = 0, r2b = 0;

  let aEnv = 0;
  let fEnv = 0;
  let fStage = 0;
  const aAtkA = 1 - Math.exp(-1 / (p.aAtk * 0.45 * SR));
  const aRelA = 1 - Math.exp(-1 / (p.aRel * 0.34 * SR));
  const fAtkA = 1 - Math.exp(-1 / (p.fAtk * 0.5 * SR));
  const fDecA = 1 - Math.exp(-1 / (p.fDec * SR));

  let vibPh = rand();
  const keyTrack = Math.pow(f0 / 261.63, 0.5);
  const kRes = 2 - 1.55 * clamp(p.res * (0.85 + 0.2 * velBright), 0.05, 0.85);

  // Stereo early reflections
  const erLen = Math.ceil(0.036 * SR);
  const erL = new Float64Array(erLen);
  const erR = new Float64Array(erLen);
  let erIdx = 0;
  const tL1 = Math.round(0.011 * SR), tL2 = Math.round(0.023 * SR);
  const tR1 = Math.round(0.014 * SR), tR2 = Math.round(0.029 * SR);
  let erLpL = 0, erLpR = 0;
  const erLpA = 1 - Math.exp(-2 * Math.PI * 3000 / SR);

  let dcXL = 0, dcYL = 0, dcXR = 0, dcYR = 0;
  const dcR = 1 - (2 * Math.PI * 18) / SR;

  for (let i = 0; i < totalN; i++) {
    const t = i / SR;
    const gate = i < gateN;
    if (gate) {
      aEnv += (1 - aEnv) * aAtkA;
      if (fStage === 0) {
        fEnv += (1.03 - fEnv) * fAtkA;
        if (fEnv >= 0.995) {
          fEnv = 1.0;
          fStage = 1;
        }
      } else {
        fEnv += (p.fSus - fEnv) * fDecA;
      }
    } else {
      aEnv *= 1 - aRelA;
      fEnv *= 1 - aRelA * 1.1;
    }

    // Subtle analog vibrato blooming in after attack + brief brass pitch scoop
    vibPh += p.vibRate / SR;
    if (vibPh >= 1) vibPh -= 1;
    const vibFade = Math.min(1, Math.max(0, (t - 0.14) / 0.35));
    const vibCents = p.vibDepth * vibFade * Math.sin(2 * Math.PI * vibPh);
    const scoopCents = p.pitchScoop * Math.exp(-t / p.scoopTau);

    let sL = 0;
    let sR = 0;
    for (let o = 0; o < 3; o++) {
      drift[o] += ((rand() * 2 - 1) - drift[o]) * driftA;
      const cents = vibCents + scoopCents + drift[o] * 3.8;
      const freq = f0 * detMul[o] * (1 + cents * 0.0005776);
      const dt = clamp(freq / SR, 1e-6, 0.45);
      ph[o] += dt;
      if (ph[o] >= 1) ph[o] -= 1;
      const saw = 2 * ph[o] - 1 - polyBlep(ph[o], dt);
      const v = saw * p.mix[o];
      if (o === 0) {
        sL += v * 0.72;
        sR += v * 0.28;
      } else if (o === 1) {
        sL += v * 0.28;
        sR += v * 0.72;
      } else {
        sL += v * 0.5;
        sR += v * 0.5;
      }
    }

    const cutBase =
      (p.baseCut * (0.55 + 0.85 * velBright) +
        p.envCut * (0.18 + 1.25 * velBright) * fEnv) *
      keyTrack *
      (1 + 0.08 * vibFade * Math.sin(2 * Math.PI * vibPh));
    const fcL = clamp(cutBase * 0.985, 70, SR * 0.41);
    const fcR = clamp(cutBase * 1.015, 70, SR * 0.41);

    // 4-pole cascaded SVF L
    const gL = Math.tan((Math.PI * fcL) / SR);
    const a1L = 1 / (1 + gL * (gL + kRes));
    const a2L = gL * a1L;
    const a3L = gL * a2L;
    const inL = Math.tanh(sL * p.drive);
    const v3La = inL - l2a;
    const v1La = a1L * l1a + a2L * v3La;
    const v2La = l2a + a2L * l1a + a3L * v3La;
    l1a = 2 * v1La - l1a;
    l2a = 2 * v2La - l2a;

    const v3Lb = v2La - l2b;
    const v1Lb = a1L * l1b + a2L * v3Lb;
    const v2Lb = l2b + a2L * l1b + a3L * v3Lb;
    l1b = 2 * v1Lb - l1b;
    l2b = 2 * v2Lb - l2b;

    // 4-pole cascaded SVF R
    const gR = Math.tan((Math.PI * fcR) / SR);
    const a1R = 1 / (1 + gR * (gR + kRes));
    const a2R = gR * a1R;
    const a3R = gR * a2R;
    const inR = Math.tanh(sR * p.drive);
    const v3Ra = inR - r2a;
    const v1Ra = a1R * r1a + a2R * v3Ra;
    const v2Ra = r2a + a2R * r1a + a3R * v3Ra;
    r1a = 2 * v1Ra - r1a;
    r2a = 2 * v2Ra - r2a;

    const v3Rb = v2Ra - r2b;
    const v1Rb = a1R * r1b + a2R * v3Rb;
    const v2Rb = r2b + a2R * r1b + a3R * v3Rb;
    r1b = 2 * v1Rb - r1b;
    r2b = 2 * v2Rb - r2b;

    const oL = v2Lb - dcXL + dcR * dcYL;
    dcXL = v2Lb;
    dcYL = oL;
    const oR = v2Rb - dcXR + dcR * dcYR;
    dcXR = v2Rb;
    dcYR = oR;

    const dryL = oL * aEnv * velAmp * p.gain;
    const dryR = oR * aEnv * velAmp * p.gain;

    erL[erIdx] = dryL;
    erR[erIdx] = dryR;
    const refL =
      0.55 * erR[(erIdx - tL1 + erLen) % erLen] +
      0.45 * erL[(erIdx - tL2 + erLen) % erLen];
    const refR =
      0.55 * erL[(erIdx - tR1 + erLen) % erLen] +
      0.45 * erR[(erIdx - tR2 + erLen) % erLen];
    erIdx = (erIdx + 1) % erLen;

    erLpL += (refL - erLpL) * erLpA;
    erLpR += (refR - erLpR) * erLpA;

    L[i] = dryL + erLpL * 0.2;
    R[i] = dryR + erLpR * 0.2;
  }

  const fadeInN = Math.min(Math.round(0.002 * SR), totalN);
  const fadeOutN = Math.min(Math.round(0.01 * SR), totalN);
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
