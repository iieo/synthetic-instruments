import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Suona',
  range: [55, 88],
  presets: ['festive', 'vibrato', 'soft'],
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

function applyStereoER(L, R, wet = 0.16) {
  const n = L.length;
  const tL = [[Math.round(0.010 * SR), 0.35], [Math.round(0.021 * SR), -0.24], [Math.round(0.034 * SR), 0.15]];
  const tR = [[Math.round(0.012 * SR), 0.33], [Math.round(0.025 * SR), -0.22], [Math.round(0.039 * SR), 0.14]];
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
    lpL += 0.56 * (eL - lpL);
    lpR += 0.56 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 72,
  velocity = 0.8,
  duration = 1.5,
  preset = 'festive',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 72, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'festive';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 2654435761 + Math.round(m * 109) * 3266489917 + pr.charCodeAt(0) * 1597334677) >>> 0 || 1);

  const f0 = midiToHz(m);
  const relSec = 0.16;
  const n = Math.ceil((dur + relSec) * SR);

  const velAmp = 0.04 + 0.96 * (vel ** 1.5);
  const softMul = pr === 'soft' ? 0.72 : 1.0;

  // Conical double-reed harmonic spectrum (all harmonics present, strong upper reed energy controlled by velocity)
  const maxHarm = Math.min(18, Math.floor((SR * 0.42) / f0));
  const hRoll = clamp(1.35 - 0.62 * (vel ** 1.2) * softMul, 0.65, 1.45);
  const hAmp = new Float64Array(maxHarm);
  for (let h = 1; h <= maxHarm; h++) {
    // Double-reed nasal prominence around 2nd..5th harmonic
    const reedBoost = h >= 2 && h <= 5 ? 1.18 : 1.0;
    hAmp[h - 1] = (reedBoost / (h ** hRoll));
  }

  // Iconic vocal double-reed & flaring brass bell formants (900 Hz, 2300 Hz, 3800 Hz)
  const f1L = makeBiquad('peak', 900 + (rand() - 0.5) * 35, 3.2, 6.2);
  const f2L = makeBiquad('peak', 2300 + (rand() - 0.5) * 70, 3.6, pr === 'soft' ? 3.5 : 6.8);
  const f3L = makeBiquad('peak', 3850, 2.8, pr === 'soft' ? 1.0 : 3.2);

  const f1R = makeBiquad('peak', 925 + (rand() - 0.5) * 35, 3.2, 6.0);
  const f2R = makeBiquad('peak', 2360 + (rand() - 0.5) * 70, 3.6, pr === 'soft' ? 3.4 : 6.5);
  const f3R = makeBiquad('peak', 3960, 2.8, pr === 'soft' ? 1.0 : 3.0);

  // Reed buzz / air pressure turbulence noise
  const reedNoiseBp = makeBiquad('bp', 2350, 1.4);

  // Velocity-coupled brass bell radiation LP (ensures strong velBr and avoids harshness at low vel)
  const bellFc = clamp((pr === 'soft' ? 1400 : 1800) + 5600 * (vel ** 1.45) + f0 * 0.8, 1300, 9800);
  const lpL = makeBiquad('lp', bellFc, 0.72);
  const lpR = makeBiquad('lp', bellFc * 1.03, 0.72);
  const hpL = makeBiquad('hp', 180, 0.72);
  const hpR = makeBiquad('hp', 180, 0.72);

  const vibRate = pr === 'vibrato' ? 5.8 + 0.5 * rand() : pr === 'soft' ? 4.8 + 0.4 * rand() : 5.4 + 0.5 * rand();
  const vibDepthSemis = pr === 'vibrato' ? 0.52 : pr === 'soft' ? 0.18 : 0.28;
  const scoopSemis = pr === 'vibrato' ? -1.2 : pr === 'soft' ? -0.35 : -0.75;
  const scoopTime = pr === 'vibrato' ? 0.055 : 0.028;

  let wander = 0, wanderTarget = 0, wanderTimer = 0;
  let phase = 0;
  const twoPiOverSr = (2 * Math.PI) / SR;

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const atkTime = pr === 'soft' ? 0.048 : 0.032;

  for (let i = 0; i < n; i++) {
    const t = i / SR;

    if (wanderTimer <= 0) {
      wanderTarget = (rand() * 2 - 1) * 0.035;
      wanderTimer = Math.round((0.05 + 0.04 * rand()) * SR);
    }
    wanderTimer--;
    wander += 0.001 * (wanderTarget - wander);

    // Crisp double-reed onset + sustain + clean release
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

    // Reed harmonic bloom over first 80 ms
    const bloom = 0.52 + 0.48 * (1 - Math.exp(-t / 0.06));

    // Wide expressive Chinese folk vibrato (pitch + amplitude + timbre coupled)
    const vibRise = clamp((t - 0.09) / 0.22, 0, 1);
    const vibOsc = Math.sin(2 * Math.PI * vibRate * t + 0.25 * Math.sin(2 * Math.PI * 1.3 * t));
    const vibSemis = vibOsc * vibDepthSemis * vibRise;
    const ampVib = 1 + 0.10 * vibOsc * vibRise + wander;

    // Expressive pitch-scoop attack into target note
    const scoop = scoopSemis * Math.exp(-t / scoopTime);
    const fInst = f0 * 2 ** ((scoop + vibSemis + wander * 0.5) / 12);
    phase += fInst * twoPiOverSr;

    const upperMod = bloom * (1 + 0.22 * vibOsc * vibRise);
    let reed = 0;
    for (let h = 1; h <= maxHarm; h++) {
      if (fInst * h >= SR * 0.44) break;
      const hm = h === 1 ? 1 : upperMod;
      reed += Math.sin(phase * h) * hAmp[h - 1] * hm;
    }

    // Subtle reed saturation + breath/reed rasp
    reed = Math.tanh(reed * (1.1 + 0.9 * vel * softMul));
    const rasp = stepBiquad(reedNoiseBp, rand() * 2 - 1) * (0.045 + 0.055 * vel) * env;

    const sig = (reed * env * ampVib + rasp) * velAmp;

    let yL = stepBiquad(f3L, stepBiquad(f2L, stepBiquad(f1L, sig)));
    let yR = stepBiquad(f3R, stepBiquad(f2R, stepBiquad(f1R, sig * 0.97)));

    rawL[i] = stepBiquad(hpL, stepBiquad(lpL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(lpR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.17);

  const gain = pr === 'soft' ? 0.24 : 0.18;
  for (let i = 0; i < n; i++) {
    outL[i] = softCeiling(outL[i] * gain);
    outR[i] = softCeiling(outR[i] * gain);
  }

  return [outL, outR];
}
