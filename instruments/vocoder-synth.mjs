import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Vocoder Synth',
  range: [36, 84],
  presets: ['robot', 'choir', 'sweep'],
};

// 12 logarithmically spaced vocoder analysis/synthesis bands (Hz)
const BAND_FREQS = [180, 270, 400, 580, 820, 1150, 1580, 2150, 2850, 3650, 4600, 5800];

// Vowel formant targets (F1, F2, F3 in Hz)
const VOWELS = [
  [730, 1090, 2440], // A
  [530, 1840, 2480], // E
  [270, 2290, 3010], // I
  [570, 840, 2410],  // O
  [300, 870, 2240],  // U
];

const PRESETS = {
  robot: {
    detune: [-2, 2],
    pw: 0.38,
    morphRate: 1.4,
    vowelSeq: [0, 1, 3, 2],
    q: 7.5,
    atk: 0.015,
    rel: 0.18,
    noiseAmt: 0.06,
    gain: 1.05,
  },
  choir: {
    detune: [-9, 9],
    pw: 0.48,
    morphRate: 0.65,
    vowelSeq: [0, 3, 4, 1],
    q: 6.0,
    atk: 0.09,
    rel: 0.36,
    noiseAmt: 0.04,
    gain: 1.02,
  },
  sweep: {
    detune: [-6, 7],
    pw: 0.28,
    morphRate: 1.9,
    vowelSeq: [4, 3, 0, 1, 2],
    q: 8.5,
    atk: 0.025,
    rel: 0.26,
    noiseAmt: 0.08,
    gain: 1.0,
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

function formantResponse(bandFreq, f1, f2, f3) {
  const g1 = Math.exp(-0.5 * Math.pow((Math.log2(bandFreq / f1)) / 0.36, 2));
  const g2 = 0.85 * Math.exp(-0.5 * Math.pow((Math.log2(bandFreq / f2)) / 0.32, 2));
  const g3 = 0.58 * Math.exp(-0.5 * Math.pow((Math.log2(bandFreq / f3)) / 0.34, 2));
  return 0.06 + g1 + g2 + g3;
}

export function render({
  midi = 57,
  velocity = 0.8,
  duration = 1.0,
  seed = 1,
  preset = 'robot',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'robot';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.05, 20.0);

  const rand = rng((seed * 2246822519) ^ (m * 3266489917) ^ (presetName.charCodeAt(0) * 668265263));
  const f0 = midiToHz(m);

  const velAmp = 0.06 + 0.94 * Math.pow(vel, 1.25);
  const velBright = Math.pow(vel, 1.45);

  const totalN = Math.ceil((dur + p.rel + 0.06) * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  // Precompute 12 SVF bandpass coefficients
  const nBands = BAND_FREQS.length;
  const bG = new Float64Array(nBands);
  const bA1 = new Float64Array(nBands);
  const bA2 = new Float64Array(nBands);
  const bA3 = new Float64Array(nBands);
  const bK = new Float64Array(nBands);
  const ic1 = new Float64Array(nBands);
  const ic2 = new Float64Array(nBands);
  const bandGain = new Float64Array(nBands);
  const panL = new Float64Array(nBands);
  const panR = new Float64Array(nBands);

  for (let b = 0; b < nBands; b++) {
    const fc = BAND_FREQS[b];
    const g = Math.tan((Math.PI * fc) / SR);
    const k = 1 / p.q;
    bG[b] = g;
    bK[b] = k;
    bA1[b] = 1 / (1 + g * (g + k));
    bA2[b] = g * bA1[b];
    bA3[b] = g * bA2[b];
    // Alternate slight L/R pan across bands for stereo width while keeping mono full
    const side = (b % 2 === 0 ? -1 : 1) * (0.28 + 0.03 * b);
    panL[b] = 0.5 - side * 0.5;
    panR[b] = 0.5 + side * 0.5;
  }

  let ph1 = rand();
  let ph2 = rand();
  let phSub = rand();
  const det1 = 2 ** (p.detune[0] / 1200);
  const det2 = 2 ** (p.detune[1] / 1200);

  let env = 0;
  const atkA = 1 - Math.exp(-1 / (p.atk * 0.45 * SR));
  const relA = 1 - Math.exp(-1 / (p.rel * 0.34 * SR));

  let morphPos = rand() * p.vowelSeq.length;
  let vibPh = rand();

  // Carrier tilt filter controlled by velocity so low velocity is darker/warmer
  let tiltLp = 0;
  const tiltCut = clamp(900 + 7500 * velBright, 600, 10000);
  const tiltA = 1 - Math.exp((-2 * Math.PI * tiltCut) / SR);

  // Subtle stereo early reflections
  const erLen = Math.ceil(0.03 * SR);
  const erL = new Float64Array(erLen);
  const erR = new Float64Array(erLen);
  let erIdx = 0;
  const tap1 = Math.round(0.011 * SR);
  const tap2 = Math.round(0.023 * SR);

  for (let i = 0; i < totalN; i++) {
    if (i < gateN) {
      env += (1 - env) * atkA;
    } else {
      env *= 1 - relA;
    }

    // Update animated vowel formant weights every 16 samples
    if ((i & 15) === 0) {
      morphPos = (morphPos + (p.morphRate * 16) / SR) % p.vowelSeq.length;
      const idx0 = Math.floor(morphPos);
      const idx1 = (idx0 + 1) % p.vowelSeq.length;
      const frac = morphPos - idx0;
      const sm = frac * frac * (3 - 2 * frac);
      const v0 = VOWELS[p.vowelSeq[idx0]];
      const v1 = VOWELS[p.vowelSeq[idx1]];
      const f1 = v0[0] + (v1[0] - v0[0]) * sm;
      const f2 = v0[1] + (v1[1] - v0[1]) * sm;
      const f3 = v0[2] + (v1[2] - v0[2]) * sm;

      for (let b = 0; b < nBands; b++) {
        // Velocity opens upper formant bands (bands 5..11) for strong velBr
        const hiTilt = b >= 4 ? 0.25 + 1.15 * velBright : 0.82 + 0.25 * velBright;
        bandGain[b] = formantResponse(BAND_FREQS[b], f1, f2, f3) * hiTilt;
      }
    }

    vibPh += 4.8 / SR;
    if (vibPh >= 1) vibPh -= 1;
    const vib = 1 + (preset === 'choir' ? 0.0028 : 0.001) * Math.sin(2 * Math.PI * vibPh);

    const dt1 = clamp((f0 * det1 * vib) / SR, 1e-6, 0.45);
    const dt2 = clamp((f0 * det2 * vib) / SR, 1e-6, 0.45);
    const dtSub = dt1 * 0.5;

    ph1 += dt1;
    if (ph1 >= 1) ph1 -= 1;
    const saw = 2 * ph1 - 1 - polyBlep(ph1, dt1);

    ph2 += dt2;
    if (ph2 >= 1) ph2 -= 1;
    const pulse =
      (ph2 < p.pw ? 1 : -1) +
      polyBlep(ph2, dt2) -
      polyBlep((ph2 + 1 - p.pw) % 1, dt2);

    phSub += dtSub;
    if (phSub >= 1) phSub -= 1;
    const sub = 2 * phSub - 1 - polyBlep(phSub, dtSub);

    const breath = (rand() * 2 - 1) * p.noiseAmt * (0.4 + 0.9 * velBright);
    const carrierRaw = 0.48 * saw + 0.42 * pulse + 0.16 * sub + breath;
    tiltLp += (carrierRaw - tiltLp) * tiltA;
    const carrier = tiltLp;

    let sumL = 0;
    let sumR = 0;
    for (let b = 0; b < nBands; b++) {
      const v3 = carrier - ic2[b];
      const v1 = bA1[b] * ic1[b] + bA2[b] * v3;
      const v2 = ic2[b] + bA2[b] * ic1[b] + bA3[b] * v3;
      ic1[b] = 2 * v1 - ic1[b];
      ic2[b] = 2 * v2 - ic2[b];
      // Bandpass output is v1 * k
      const bp = v1 * bK[b] * bandGain[b];
      sumL += bp * panL[b];
      sumR += bp * panR[b];
    }

    const dryL = Math.tanh(sumL * 1.15) * env * velAmp * p.gain;
    const dryR = Math.tanh(sumR * 1.15) * env * velAmp * p.gain;

    erL[erIdx] = dryL;
    erR[erIdx] = dryR;
    const refL = erR[(erIdx - tap1 + erLen) % erLen] * 0.14 + erL[(erIdx - tap2 + erLen) % erLen] * 0.08;
    const refR = erL[(erIdx - tap1 + erLen) % erLen] * 0.14 + erR[(erIdx - tap2 + erLen) % erLen] * 0.08;
    erIdx = (erIdx + 1) % erLen;

    L[i] = dryL + refL;
    R[i] = dryR + refR;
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
