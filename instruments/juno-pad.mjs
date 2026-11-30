import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Juno Pad',
  range: [36, 84],
  presets: ['warm', 'strings', 'shimmer'],
};

const PRESETS = {
  warm: {
    sawMix: 0.42,
    pwmMix: 0.46,
    subMix: 0.28,
    pwmRate: 0.85,
    pwmDepth: 0.32,
    baseCut: 420,
    envCut: 1650,
    res: 0.28,
    atk: 0.14,
    rel: 0.42,
    fAtk: 0.22,
    fDec: 0.85,
    fSus: 0.55,
    chorusRate1: 0.52,
    chorusRate2: 0.83,
    chorusDepth: 0.0028,
    chorusMix: 0.48,
    lfoCutRate: 0.65,
    lfoCutDepth: 0.18,
    gain: 0.56,
  },
  strings: {
    sawMix: 0.55,
    pwmMix: 0.42,
    subMix: 0.14,
    pwmRate: 1.35,
    pwmDepth: 0.36,
    baseCut: 620,
    envCut: 2600,
    res: 0.22,
    atk: 0.18,
    rel: 0.48,
    fAtk: 0.28,
    fDec: 0.9,
    fSus: 0.68,
    chorusRate1: 0.72,
    chorusRate2: 1.18,
    chorusDepth: 0.0034,
    chorusMix: 0.55,
    lfoCutRate: 0.95,
    lfoCutDepth: 0.16,
    gain: 0.54,
  },
  shimmer: {
    sawMix: 0.48,
    pwmMix: 0.5,
    subMix: 0.22,
    pwmRate: 1.85,
    pwmDepth: 0.4,
    baseCut: 780,
    envCut: 3600,
    res: 0.42,
    atk: 0.12,
    rel: 0.55,
    fAtk: 0.2,
    fDec: 0.75,
    fSus: 0.62,
    chorusRate1: 0.95,
    chorusRate2: 1.52,
    chorusDepth: 0.0038,
    chorusMix: 0.6,
    lfoCutRate: 1.45,
    lfoCutDepth: 0.24,
    gain: 0.52,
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
  preset = 'warm',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'warm';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.05, 20.0);

  const rand = rng((seed * 2654435761) ^ (m * 2246822519) ^ (presetName.charCodeAt(0) * 3266489917));
  const f0 = midiToHz(m);

  const velAmp = 0.05 + 0.95 * Math.pow(vel, 1.55);
  const velBright = Math.pow(vel, 1.4);

  const totalN = Math.ceil((dur + p.rel + 0.08) * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  // Osc phases (saw, PWM pulse, sub-octave square, slight shimmer detuned saw)
  let phSaw = rand();
  let phPwm = rand();
  let phSub = rand();
  let phDet = rand();

  let pwmLfoPh = rand();
  let cutLfoPh = rand();
  let ch1Ph = rand();
  let ch2Ph = rand();

  // Gentle analog pitch drift
  let drift = 0;
  const driftA = 1 - Math.exp(-2 * Math.PI * 0.9 / SR);

  // Warm 2-pole SVF + 1-pole post-warmth filter
  let svfIc1 = 0;
  let svfIc2 = 0;
  let warmLp = 0;
  const warmLpA = 1 - Math.exp(-2 * Math.PI * 5200 / SR);

  // Dual-voice stereo BBD chorus delay line
  const maxDelay = Math.ceil(0.025 * SR);
  const chBuf = new Float64Array(maxDelay);
  let chIdx = 0;
  let bbdLpL = 0;
  let bbdLpR = 0;
  const bbdLpA = 1 - Math.exp(-2 * Math.PI * 4400 / SR);

  // Envelopes
  let aEnv = 0;
  let fEnv = 0;
  let fStage = 0;
  const aAtkA = 1 - Math.exp(-1 / (p.atk * 0.45 * SR));
  const aRelA = 1 - Math.exp(-1 / (p.rel * 0.35 * SR));
  const fAtkA = 1 - Math.exp(-1 / (p.fAtk * 0.45 * SR));
  const fDecA = 1 - Math.exp(-1 / (p.fDec * SR));

  const keyTrack = Math.pow(f0 / 261.63, 0.45);
  const svfK = 2 - 1.65 * clamp(p.res * (0.85 + 0.2 * velBright), 0.05, 0.85);

  let dcX = 0, dcY = 0;
  const dcR = 1 - (2 * Math.PI * 16) / SR;

  for (let i = 0; i < totalN; i++) {
    const gate = i < gateN;
    if (gate) {
      aEnv += (1 - aEnv) * aAtkA;
      if (fStage === 0) {
        fEnv += (1.02 - fEnv) * fAtkA;
        if (fEnv >= 0.99) {
          fEnv = 1.0;
          fStage = 1;
        }
      } else {
        fEnv += (p.fSus - fEnv) * fDecA;
      }
    } else {
      aEnv *= 1 - aRelA;
      fEnv *= 1 - aRelA * 0.8;
    }

    drift += ((rand() * 2 - 1) - drift) * driftA;
    const fInst = f0 * (1 + drift * 0.0022);

    pwmLfoPh += p.pwmRate / SR;
    if (pwmLfoPh >= 1) pwmLfoPh -= 1;
    const pw = clamp(0.5 + p.pwmDepth * Math.sin(2 * Math.PI * pwmLfoPh), 0.1, 0.9);

    cutLfoPh += p.lfoCutRate / SR;
    if (cutLfoPh >= 1) cutLfoPh -= 1;
    const cutLfo = Math.sin(2 * Math.PI * cutLfoPh);

    const dt = clamp(fInst / SR, 1e-6, 0.45);
    phSaw += dt;
    if (phSaw >= 1) phSaw -= 1;
    const saw = 2 * phSaw - 1 - polyBlep(phSaw, dt);

    phPwm += dt * 1.0018;
    if (phPwm >= 1) phPwm -= 1;
    const pwm =
      (phPwm < pw ? 1 : -1) +
      polyBlep(phPwm, dt) -
      polyBlep((phPwm + 1 - pw) % 1, dt);

    const dtSub = dt * 0.5;
    phSub += dtSub;
    if (phSub >= 1) phSub -= 1;
    const sub =
      (phSub < 0.5 ? 1 : -1) +
      polyBlep(phSub, dtSub) -
      polyBlep((phSub + 0.5) % 1, dtSub);

    const dtDet = clamp(dt * (preset === 'shimmer' ? 2.004 : 0.9965), 1e-6, 0.45);
    phDet += dtDet;
    if (phDet >= 1) phDet -= 1;
    const detSaw = 2 * phDet - 1 - polyBlep(phDet, dtDet);

    const osc =
      saw * p.sawMix +
      pwm * p.pwmMix +
      sub * p.subMix +
      detSaw * (preset === 'shimmer' ? 0.24 : 0.2);

    // Resonant lowpass (Cytomic SVF)
    const cutRaw =
      (p.baseCut * (0.42 + 1.2 * velBright) +
        p.envCut * (0.12 + 1.55 * velBright) * fEnv) *
      keyTrack *
      (1 + p.lfoCutDepth * cutLfo);
    const fc = clamp(cutRaw, 70, SR * 0.4);
    const g = Math.tan((Math.PI * fc) / SR);
    const a1 = 1 / (1 + g * (g + svfK));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = osc - svfIc2;
    const v1 = a1 * svfIc1 + a2 * v3;
    const v2 = svfIc2 + a2 * svfIc1 + a3 * v3;
    svfIc1 = 2 * v1 - svfIc1;
    svfIc2 = 2 * v2 - svfIc2;

    const filt = Math.tanh(v2 * 1.15);
    warmLp += (filt - warmLp) * warmLpA;

    const dcOut = warmLp - dcX + dcR * dcY;
    dcX = warmLp;
    dcY = dcOut;

    const voice = dcOut * aEnv * velAmp * p.gain;

    // Dual-voice stereo BBD chorus
    chBuf[chIdx] = voice;

    ch1Ph += p.chorusRate1 / SR;
    if (ch1Ph >= 1) ch1Ph -= 1;
    ch2Ph += p.chorusRate2 / SR;
    if (ch2Ph >= 1) ch2Ph -= 1;

    const d1 = (0.0065 + p.chorusDepth * Math.sin(2 * Math.PI * ch1Ph)) * SR;
    const d2 = (0.0095 + p.chorusDepth * Math.cos(2 * Math.PI * ch2Ph)) * SR;

    const readDelay = (d) => {
      const pos = chIdx - d + maxDelay;
      const i0 = Math.floor(pos) % maxDelay;
      const i1 = (i0 + 1) % maxDelay;
      const frac = pos - Math.floor(pos);
      return chBuf[i0] * (1 - frac) + chBuf[i1] * frac;
    };

    const w1 = readDelay(d1);
    const w2 = readDelay(d2);
    chIdx = (chIdx + 1) % maxDelay;

    bbdLpL += (w1 - bbdLpL) * bbdLpA;
    bbdLpR += (w2 - bbdLpR) * bbdLpA;

    const dryAmt = 1 - p.chorusMix * 0.45;
    L[i] = voice * dryAmt + (bbdLpL * 0.72 + bbdLpR * 0.28) * p.chorusMix;
    R[i] = voice * dryAmt + (bbdLpR * 0.72 + bbdLpL * 0.28) * p.chorusMix;
  }

  const fadeInN = Math.min(Math.round(0.004 * SR), totalN);
  const fadeOutN = Math.min(Math.round(0.012 * SR), totalN);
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
