import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Zap Percussion',
  voices: ['zap', 'blip', 'metalHit', 'click', 'noiseSnap', 'fmBell'],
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
  voice = 'zap',
  velocity = 0.8,
  seed = 1,
} = {}) {
  const valid = meta.voices.includes(voice) ? voice : 'zap';
  const vel = clamp(velocity, 0.02, 1.0);
  const rand = rng((seed * 2654435761) ^ (valid.charCodeAt(0) * 1597334677) ^ (valid.length * 3266489917));

  const velAmp = 0.05 + 0.95 * Math.pow(vel, 1.55);
  const velBright = Math.pow(vel, 1.45);

  const lengths = {
    zap: 0.36,
    blip: 0.28,
    metalHit: 0.52,
    click: 0.14,
    noiseSnap: 0.26,
    fmBell: 0.72,
  };

  const totalN = Math.ceil(lengths[valid] * SR);
  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  const erLen = Math.ceil(0.026 * SR);
  const erBuf = new Float64Array(erLen);
  let erIdx = 0;
  const tapL = Math.round(0.007 * SR);
  const tapR = Math.round(0.013 * SR);

  let ph1 = 0, ph2 = 0, ph3 = 0, ph4 = 0;
  let ic1 = 0, ic2 = 0;

  for (let i = 0; i < totalN; i++) {
    const t = i / SR;
    const atk = Math.min(1, i / (0.0006 * SR));
    let s = 0;

    if (valid === 'zap') {
      // Fast exponential FM laser sweep + resonant chirp
      const fCar = 75 + (2400 * (0.65 + 0.55 * velBright)) * Math.exp(-t / 0.024);
      const fMod = fCar * 2.35;
      ph1 += (2 * Math.PI * fCar) / SR;
      ph2 += (2 * Math.PI * fMod) / SR;
      const idx = (0.4 + 3.4 * velBright) * Math.exp(-t / 0.075);
      const env = Math.exp(-t / 0.095);
      const fm = Math.sin(ph1 + idx * Math.sin(ph2));
      s = Math.tanh(fm * (1.05 + 0.9 * velBright)) * env * 0.62;
    } else if (valid === 'blip') {
      // Buchla resonant filter ping + pitch-modulated sine blip
      const fPing = 520 + (1150 * (0.55 + 0.7 * velBright)) * Math.exp(-t / 0.014);
      ph1 += (2 * Math.PI * fPing) / SR;
      ph2 += (2 * Math.PI * fPing * 1.498) / SR;
      const imp = i < 12 ? (1 - i / 12) * 1.6 : 0;
      const g = Math.tan((Math.PI * clamp(fPing * 1.4, 200, 9000)) / SR);
      const k = 0.18;
      const a1 = 1 / (1 + g * (g + k));
      const a2 = g * a1;
      const a3 = g * a2;
      const v3 = imp - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1;
      ic2 = 2 * v2 - ic2;
      const env = Math.exp(-t / 0.072);
      const osc = Math.sin(ph1 + (0.6 + 1.5 * velBright) * Math.exp(-t / 0.025) * Math.sin(ph2));
      s = (osc * env * 0.68 + v1 * 0.25) * 0.9;
    } else if (valid === 'metalHit') {
      // Inharmonic 4-op metallic FM clang + crisp highpassed burst
      const f0 = 310 * (0.97 + 0.06 * rand());
      ph1 += (2 * Math.PI * f0) / SR;
      ph2 += (2 * Math.PI * f0 * 1.4142) / SR;
      ph3 += (2 * Math.PI * f0 * 2.756) / SR;
      ph4 += (2 * Math.PI * f0 * 4.19) / SR;
      const idxA = (1.5 + 3.6 * velBright) * Math.exp(-t / 0.085);
      const idxB = (1.1 + 2.8 * velBright) * Math.exp(-t / 0.14);
      const m1 = Math.sin(ph1 + idxA * Math.sin(ph2));
      const m2 = Math.sin(ph3 + idxB * Math.sin(ph4));
      const noise = (rand() * 2 - 1) * Math.exp(-t / 0.016) * (0.25 + 0.65 * velBright);
      const env = Math.exp(-t / 0.15);
      s = Math.tanh((0.55 * m1 + 0.45 * m2) * env * 1.2 + noise * 0.45) * 0.8;
    } else if (valid === 'click') {
      // Modular micro-transient phase-modulated tick + resonant wood/metal ping
      const f0 = 950 + 1800 * velBright * Math.exp(-t / 0.004);
      ph1 += (2 * Math.PI * f0) / SR;
      ph2 += (2 * Math.PI * f0 * 3.17) / SR;
      const clickEnv = Math.exp(-t / 0.012);
      const pm = Math.sin(ph1 + (1.2 + 2.5 * velBright) * Math.exp(-t / 0.005) * Math.sin(ph2));
      const snap = (rand() * 2 - 1) * Math.exp(-t / 0.0035) * (0.35 + 0.75 * velBright);
      s = Math.tanh((pm * clickEnv + snap * 0.7) * 1.4) * 0.95;
    } else if (valid === 'noiseSnap') {
      // Sweeping resonant bandpass noise burst + tight pitch punch
      const fc = clamp(750 + (4800 * (0.4 + 0.9 * velBright)) * Math.exp(-t / 0.032), 250, 9500);
      const g = Math.tan((Math.PI * fc) / SR);
      const k = 0.55;
      const a1 = 1 / (1 + g * (g + k));
      const a2 = g * a1;
      const a3 = g * a2;
      const n = rand() * 2 - 1;
      const v3 = n - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1;
      ic2 = 2 * v2 - ic2;

      const fBody = 160 + 240 * Math.exp(-t / 0.015);
      ph1 += (2 * Math.PI * fBody) / SR;
      const body = Math.sin(ph1) * Math.exp(-t / 0.035) * 0.35;
      const nEnv = Math.exp(-t / 0.055);
      s = Math.tanh((v1 * k * 1.8 * nEnv + body) * 1.35) * 0.88;
    } else {
      // fmBell: Buchla-style inharmonic FM bell with shimmering tail
      const f0 = 660 * (0.98 + 0.04 * rand());
      ph1 += (2 * Math.PI * f0) / SR;
      ph2 += (2 * Math.PI * f0 * 2.414) / SR;
      ph3 += (2 * Math.PI * f0 * 1.0035) / SR;
      ph4 += (2 * Math.PI * f0 * 3.87) / SR;
      const idx1 = (0.9 + 3.1 * velBright) * Math.exp(-t / 0.16);
      const idx2 = (0.5 + 2.0 * velBright) * Math.exp(-t / 0.09);
      const env1 = Math.exp(-t / 0.24);
      const env2 = Math.exp(-t / 0.19);
      const b1 = Math.sin(ph1 + idx1 * Math.sin(ph2)) * env1;
      const b2 = Math.sin(ph3 + idx2 * Math.sin(ph4)) * env2;
      s = (0.58 * b1 + 0.42 * b2) * 0.82;
    }

    const dry = s * atk * velAmp;
    erBuf[erIdx] = dry;
    const rL = erBuf[(erIdx - tapL + erLen) % erLen];
    const rR = erBuf[(erIdx - tapR + erLen) % erLen];
    erIdx = (erIdx + 1) % erLen;

    L[i] = dry + rL * 0.18;
    R[i] = dry - rR * 0.14;
  }

  const fadeOutN = Math.min(Math.round(0.01 * SR), totalN);
  for (let i = 0; i < fadeOutN; i++) {
    const w = i / fadeOutN;
    L[totalN - 1 - i] *= w;
    R[totalN - 1 - i] *= w;
  }

  softCeiling(L, 0.86);
  softCeiling(R, 0.86);
  return [L, R];
}
