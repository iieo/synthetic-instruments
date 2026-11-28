import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Udu',
  voices: ['bass', 'side', 'slap', 'pitchBend', 'finger', 'rim'],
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
  const tL = [[Math.round(0.008 * SR), 0.35], [Math.round(0.017 * SR), -0.23], [Math.round(0.029 * SR), 0.15]];
  const tR = [[Math.round(0.010 * SR), 0.33], [Math.round(0.021 * SR), -0.22], [Math.round(0.033 * SR), 0.14]];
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

const VOICE_CFG = {
  // Iconic watery Helmholtz bass boom: palm strikes & covers side hole -> liquid pitch drop
  bass: {
    len: 0.95,
    hStart: 174, hEnd: 78, hTau: 0.25, hSweepTau: 0.082, hAmp: 1.0,
    bendUp: 0,
    clayGain: 0.26,
    slapGain: 0.38, slapFc: 650,
    outGain: 0.70,
  },
  // Open side-hole resonant pop: higher Helmholtz chamber ring
  side: {
    len: 0.75,
    hStart: 152, hEnd: 112, hTau: 0.18, hSweepTau: 0.032, hAmp: 0.92,
    bendUp: 0,
    clayGain: 0.38,
    slapGain: 0.42, slapFc: 920,
    outGain: 0.72,
  },
  // Crisp palm/finger slap on clay shoulder
  slap: {
    len: 0.45,
    hStart: 195, hEnd: 128, hTau: 0.085, hSweepTau: 0.018, hAmp: 0.48,
    bendUp: 0,
    clayGain: 0.85,
    slapGain: 1.05, slapFc: 1850,
    outGain: 0.75,
  },
  // Expressive water-drop pitchBend: palm seals side hole (drop) then lifts (liquid upward swoop!)
  pitchBend: {
    len: 1.05,
    hStart: 175, hEnd: 82, hTau: 0.30, hSweepTau: 0.042, hAmp: 1.0,
    bendUp: 56,
    clayGain: 0.24,
    slapGain: 0.35, slapFc: 680,
    outGain: 0.72,
  },
  // Light articulate fingertip tap on terracotta belly
  finger: {
    len: 0.42,
    hStart: 148, hEnd: 125, hTau: 0.11, hSweepTau: 0.025, hAmp: 0.32,
    bendUp: 0,
    clayGain: 1.0,
    slapGain: 0.65, slapFc: 2300,
    outGain: 0.78,
  },
  // Crisp tap on ceramic mouth/neck rim
  rim: {
    len: 0.36,
    hStart: 165, hEnd: 145, hTau: 0.075, hSweepTau: 0.018, hAmp: 0.20,
    bendUp: 0,
    clayGain: 1.15,
    slapGain: 0.95, slapFc: 3100,
    outGain: 0.76,
  },
};

export function render({
  voice = 'bass',
  velocity = 0.8,
  seed = 1,
} = {}) {
  const vc = meta.voices.includes(voice) ? voice : 'bass';
  const cfg = VOICE_CFG[vc];
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 2654435761 + vc.charCodeAt(0) * 1597334677 + vc.length * 2246822519) >>> 0 || 1);

  const n = Math.ceil(cfg.len * SR);
  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const jit = 0.97 + 0.06 * rand();

  // Terracotta ceramic pot shell modes (paired doublets for authentic hollow clay ring)
  const clayModes = [
    { f: 340 * jit, amp: 0.42, tau: 0.095, pan: -0.15 },
    { f: 344 * jit, amp: 0.22, tau: 0.085, pan: 0.16 },
    { f: 615 * jit, amp: 0.48 * (0.4 + 0.8 * vel), tau: 0.072, pan: 0.20 },
    { f: 1120 * jit, amp: 0.42 * (0.3 + 0.95 * vel), tau: 0.048, pan: -0.22 },
    { f: 1940 * jit, amp: 0.34 * (0.2 + 1.1 * (vel ** 1.3)), tau: 0.032, pan: 0.24 },
    { f: 3080 * jit, amp: 0.24 * (0.15 + 1.2 * (vel ** 1.5)), tau: 0.018, pan: -0.26 },
  ];
  const cPh = new Float64Array(clayModes.length);
  const cEnv = new Float64Array(clayModes.length).fill(1);
  const cDec = clayModes.map((md) => Math.exp(-1 / (md.tau * SR)));

  // Hand-on-clay impact & air-puff filters
  const slapBp = makeBiquad('bp', clamp(cfg.slapFc * (0.75 + 0.55 * vel), 350, 5600), 1.4);
  const airBp = makeBiquad('bp', 280 + 180 * vel, 1.8);
  const potPeakL = makeBiquad('peak', 420, 3.0, 2.8);
  const potPeakR = makeBiquad('peak', 445, 3.0, 2.6);
  const toneFc = clamp(900 + 5200 * (vel ** 1.5), 750, 8800);
  const lpL = makeBiquad('lp', toneFc, 0.72);
  const lpR = makeBiquad('lp', toneFc * 1.04, 0.72);
  const hpL = makeBiquad('hp', 38, 0.72);
  const hpR = makeBiquad('hp', 38, 0.72);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const twoPiOverSr = (2 * Math.PI) / SR;
  let hPhase1 = 0;
  let hPhase2 = 0;

  const atkSamples = Math.max(8, Math.round((0.0022 - 0.0012 * vel) * SR));

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = i < atkSamples ? 0.5 - 0.5 * Math.cos((Math.PI * i) / atkSamples) : 1;

    // Watery Helmholtz air-chamber frequency trajectory + subtle hand-rocking liquid motion
    const sweep = Math.exp(-t / cfg.hSweepTau);
    const liquidRock = 4.2 * Math.sin(2 * Math.PI * 3.1 * t) * Math.exp(-t * 2.2);
    let hFreq = (cfg.hEnd + (cfg.hStart - cfg.hEnd) * sweep * (0.82 + 0.36 * vel) + liquidRock) * jit;
    if (cfg.bendUp > 0 && t > 0.14) {
      // Hand lifts off side hole -> smooth liquid upward pitch swoop
      const lift = clamp((t - 0.14) / 0.28, 0, 1);
      hFreq += cfg.bendUp * (0.5 - 0.5 * Math.cos(Math.PI * lift));
    }

    hPhase1 += hFreq * twoPiOverSr;
    hPhase2 += hFreq * 1.008 * twoPiOverSr;
    const hEnv = Math.exp(-t / cfg.hTau) * atk;
    // Velocity-driven 2nd & 3rd cavity harmonic warmth
    const hWave1 = Math.sin(hPhase1)
      + (0.04 + 0.34 * (vel ** 1.6)) * Math.sin(hPhase1 * 2) * Math.exp(-t / (cfg.hTau * 0.85))
      + (0.01 + 0.14 * (vel ** 1.9)) * Math.sin(hPhase1 * 3) * Math.exp(-t / (cfg.hTau * 0.55));
    const hWave2 = Math.sin(hPhase2);
    const helm = (0.76 * hWave1 + 0.24 * hWave2) * hEnv * cfg.hAmp;

    // Terracotta ceramic wall modes
    let cL = 0, cR = 0;
    for (let k = 0; k < clayModes.length; k++) {
      const md = clayModes[k];
      cPh[k] += md.f * twoPiOverSr;
      cEnv[k] *= cDec[k];
      const v = Math.sin(cPh[k]) * md.amp * cEnv[k] * atk;
      cL += v * (0.5 - 0.5 * md.pan);
      cR += v * (0.5 + 0.5 * md.pan);
    }

    // Palm/finger slap transient + hollow air puff
    let trans = 0;
    if (i < 340) {
      const nVal = rand() * 2 - 1;
      const eSlap = Math.exp(-t / 0.0038) * atk;
      const eAir = Math.sin((Math.PI * i) / 340) ** 1.5;
      trans = stepBiquad(slapBp, nVal) * eSlap * cfg.slapGain * (0.35 + 0.65 * vel)
        + stepBiquad(airBp, nVal * eAir) * 0.35 * cfg.hAmp;
    }

    let yL = (helm * 0.85 + cL * cfg.clayGain + trans * 0.45) * velAmp;
    let yR = (helm * 0.85 + cR * cfg.clayGain + trans * 0.42) * velAmp;

    yL = stepBiquad(potPeakL, yL);
    yR = stepBiquad(potPeakR, yR);

    rawL[i] = stepBiquad(hpL, stepBiquad(lpL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(lpR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.16);

  const fadeOut = Math.max(1, Math.round(0.03 * SR));
  for (let i = 0; i < n; i++) {
    const env = i >= n - fadeOut ? (n - 1 - i) / fadeOut : 1;
    outL[i] = softCeiling(outL[i] * cfg.outGain * env);
    outR[i] = softCeiling(outR[i] * cfg.outGain * env);
  }

  return [outL, outR];
}
