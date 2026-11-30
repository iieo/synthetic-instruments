import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Granular Pad',
  range: [36, 84],
  presets: ['cloud', 'glass', 'dark'],
};

const PRESETS = {
  cloud: {
    density: 34,
    grainMin: 0.085,
    grainMax: 0.19,
    pitchRatios: [1.0, 1.0, 1.0, 1.5, 2.0, 0.5],
    detuneSpread: 16,
    harmRoll: 1.25,
    baseCut: 650,
    velCut: 3600,
    atk: 0.16,
    rel: 0.55,
    gain: 0.56,
  },
  glass: {
    density: 40,
    grainMin: 0.065,
    grainMax: 0.15,
    pitchRatios: [1.0, 1.5, 2.0, 2.0, 3.0, 1.0],
    detuneSpread: 12,
    harmRoll: 0.95,
    baseCut: 1100,
    velCut: 5200,
    atk: 0.12,
    rel: 0.62,
    gain: 0.52,
  },
  dark: {
    density: 30,
    grainMin: 0.11,
    grainMax: 0.24,
    pitchRatios: [0.5, 1.0, 1.0, 1.0, 1.5, 0.5],
    detuneSpread: 22,
    harmRoll: 1.75,
    baseCut: 320,
    velCut: 1950,
    atk: 0.2,
    rel: 0.65,
    gain: 0.64,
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
  midi = 60,
  velocity = 0.8,
  duration = 1.0,
  seed = 1,
  preset = 'cloud',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'cloud';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.05, 20.0);

  const rand = rng((seed * 2654435761) ^ (m * 40503) ^ (presetName.charCodeAt(0) * 1597334677));
  const f0 = midiToHz(m);

  const velAmp = 0.05 + 0.95 * Math.pow(vel, 1.55);
  const velBright = Math.pow(vel, 1.45);

  const totalSec = dur + p.rel + 0.08;
  const totalN = Math.ceil(totalSec * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  // Schedule overlapping Hann-windowed harmonic micro-grains
  const activeSpan = dur + p.rel * 0.6;
  const numGrains = Math.max(14, Math.round(activeSpan * p.density));
  const normGrain = 1 / Math.sqrt(Math.max(4, p.density * 0.13));

  for (let g = 0; g < numGrains; g++) {
    // Spread grains evenly with organic jitter so onset is smooth and alive
    const baseT = (g / numGrains) * activeSpan;
    const jitter = (rand() - 0.5) * (1.2 / p.density);
    const startSec = clamp(baseT + jitter, 0, Math.max(0, totalSec - 0.06));
    const startIdx = Math.floor(startSec * SR);

    const gLenSec = p.grainMin + rand() * (p.grainMax - p.grainMin);
    const gLen = Math.min(Math.round(gLenSec * SR), totalN - startIdx);
    if (gLen < 64) continue;

    // Velocity biases shimmer (higher ratios appear more strongly at higher velocity)
    let ratio = p.pitchRatios[Math.floor(rand() * p.pitchRatios.length)];
    if (ratio > 1.2 && rand() > 0.25 + 0.75 * velBright) {
      ratio = 1.0;
    }

    const detCents = (rand() * 2 - 1) * p.detuneSpread;
    const freq = f0 * ratio * (2 ** (detCents / 1200));
    if (freq > SR * 0.42) continue;

    // Stereo placement with slight velocity/ratio spread
    const pan = 0.15 + 0.7 * rand();
    const gL = Math.cos(pan * Math.PI * 0.5);
    const gR = Math.sin(pan * Math.PI * 0.5);

    // Subtle pitch glide inside each grain for organic cloud motion
    const glide = (rand() * 2 - 1) * 0.008;
    const amp = (0.55 + 0.45 * rand()) * normGrain * (ratio >= 2.0 ? 0.48 : ratio === 1.5 ? 0.62 : 1.0);

    // Build 4 harmonics per grain using fast recurrence or direct phase
    const h2Amp = Math.pow(2, -p.harmRoll) * (0.35 + 0.9 * velBright);
    const h3Amp = Math.pow(3, -p.harmRoll) * (0.2 + 1.05 * velBright);
    const h4Amp = Math.pow(4, -p.harmRoll) * (0.1 + 1.15 * velBright);

    let ph = rand() * 2 * Math.PI;
    const w0 = (2 * Math.PI * freq) / SR;
    const invLen = 1 / gLen;
    const twoPiInv = (2 * Math.PI) * invLen;

    const useH2 = freq * 2 < SR * 0.43;
    const useH3 = freq * 3 < SR * 0.43;
    const useH4 = freq * 4 < SR * 0.43;

    for (let k = 0; k < gLen; k++) {
      const u = k * invLen;
      const win = 0.5 * (1 - Math.cos(k * twoPiInv));
      ph += w0 * (1 + glide * (u - 0.5));
      let s = Math.sin(ph);
      if (useH2) s += h2Amp * Math.sin(2 * ph + 0.4);
      if (useH3) s += h3Amp * Math.sin(3 * ph + 1.1);
      if (useH4) s += h4Amp * Math.sin(4 * ph + 2.0);
      const v = s * win * amp;
      const idx = startIdx + k;
      L[idx] += v * gL;
      R[idx] += v * gR;
    }
  }

  // Apply smooth macro envelope + velocity-coupled resonant lowpass + slow LFO swell
  let env = 0;
  const atkA = 1 - Math.exp(-1 / (p.atk * 0.42 * SR));
  const relA = 1 - Math.exp(-1 / (p.rel * 0.34 * SR));

  let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
  let lfoPh = rand();
  const kRes = 1.45;
  const keyTrack = Math.pow(f0 / 261.63, 0.38);

  for (let i = 0; i < totalN; i++) {
    if (i < gateN) {
      env += (1 - env) * atkA;
    } else {
      env *= 1 - relA;
    }

    lfoPh += 0.42 / SR;
    if (lfoPh >= 1) lfoPh -= 1;
    const swell = 1 + 0.28 * Math.sin(2 * Math.PI * lfoPh);

    const cut = clamp(
      (p.baseCut * (0.55 + 0.7 * velBright) + p.velCut * velBright * (0.45 + 0.55 * env)) *
        keyTrack *
        swell,
      110,
      SR * 0.41
    );
    const g = Math.tan((Math.PI * cut) / SR);
    const a1 = 1 / (1 + g * (g + kRes));
    const a2 = g * a1;
    const a3 = g * a2;

    const inL = L[i];
    const v3L = inL - l2;
    const v1L = a1 * l1 + a2 * v3L;
    const v2L = l2 + a2 * l1 + a3 * v3L;
    l1 = 2 * v1L - l1;
    l2 = 2 * v2L - l2;

    const inR = R[i];
    const v3R = inR - r2;
    const v1R = a1 * r1 + a2 * v3R;
    const v2R = r2 + a2 * r1 + a3 * v3R;
    r1 = 2 * v1R - r1;
    r2 = 2 * v2R - r2;

    L[i] = v2L * env * velAmp * p.gain;
    R[i] = v2R * env * velAmp * p.gain;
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
