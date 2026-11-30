import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Duduk',
  range: [50, 77],
  presets: ['velvet', 'mournful', 'vibrato'],
};

const TWO_PI = 2 * Math.PI;

function clamp(x, lo, hi) {
  if (!Number.isFinite(x)) return lo;
  return x < lo ? lo : x > hi ? hi : x;
}

function smoothstep(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function makeOnePoleLP(fc) {
  let y = 0;
  let a = 1 - Math.exp((-TWO_PI * clamp(fc, 20, SR * 0.45)) / SR);
  return {
    set(f) {
      a = 1 - Math.exp((-TWO_PI * clamp(f, 20, SR * 0.45)) / SR);
    },
    tick(x) {
      y += (x - y) * a;
      return y;
    },
  };
}

function makeOnePoleHP(fc) {
  let x1 = 0;
  let y1 = 0;
  const r = Math.exp((-TWO_PI * clamp(fc, 5, SR * 0.45)) / SR);
  return {
    tick(x) {
      const y = r * (y1 + x - x1);
      x1 = x;
      y1 = y;
      return y;
    },
  };
}

function makeBiquadPeak(fc, q, gainDb) {
  const w0 = (TWO_PI * clamp(fc, 20, SR * 0.45)) / SR;
  const cosw = Math.cos(w0);
  const sinw = Math.sin(w0);
  const A = 10 ** (gainDb / 40);
  const alpha = sinw / (2 * q);
  const a0 = 1 + alpha / A;
  const ib0 = (1 + alpha * A) / a0;
  const ib1 = (-2 * cosw) / a0;
  const ib2 = (1 - alpha * A) / a0;
  const ia1 = (-2 * cosw) / a0;
  const ia2 = (1 - alpha / A) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return {
    tick(x) {
      const y = ib0 * x + ib1 * x1 + ib2 * x2 - ia1 * y1 - ia2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}

function makeBiquadLP(fc, q) {
  let ib0 = 1;
  let ib1 = 0;
  let ib2 = 0;
  let ia1 = 0;
  let ia2 = 0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  function set(f) {
    const w0 = (TWO_PI * clamp(f, 30, SR * 0.45)) / SR;
    const cosw = Math.cos(w0);
    const sinw = Math.sin(w0);
    const alpha = sinw / (2 * q);
    const a0 = 1 + alpha;
    ib0 = ((1 - cosw) * 0.5) / a0;
    ib1 = (1 - cosw) / a0;
    ib2 = ib0;
    ia1 = (-2 * cosw) / a0;
    ia2 = (1 - alpha) / a0;
  }
  set(fc);
  return {
    set,
    tick(x) {
      const y = ib0 * x + ib1 * x1 + ib2 * x2 - ia1 * y1 - ia2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}

function makeWander(rand, rateHz) {
  let y = 0;
  let v = 0;
  const a = Math.exp((-TWO_PI * rateHz) / SR);
  const g = Math.sqrt(1 - a * a) * 1.4;
  return {
    tick() {
      const n = (rand() + rand() + rand() - 1.5) * 1.15;
      v = a * v + g * n;
      y = a * y + (1 - a) * v;
      return clamp(y * 2.2, -1, 1);
    },
  };
}

const PRESETS = {
  velvet: {
    f1Hz: 450,
    f1Db: 5.0,
    f2Hz: 1100,
    f2Db: 4.0,
    fcLo: 0.95,
    fcHi: 4.4,
    driveBase: 0.72,
    driveSpan: 2.35,
    scoopCents: -14,
    vibCents: 12,
    vibRate: 4.5,
    bloomSec: 0.13,
    gain: 0.135,
  },
  mournful: {
    f1Hz: 430,
    f1Db: 5.5,
    f2Hz: 1020,
    f2Db: 3.4,
    fcLo: 0.9,
    fcHi: 3.8,
    driveBase: 0.65,
    driveSpan: 2.1,
    scoopCents: -32,
    vibCents: 15,
    vibRate: 4.2,
    bloomSec: 0.165,
    gain: 0.14,
  },
  vibrato: {
    f1Hz: 470,
    f1Db: 4.8,
    f2Hz: 1160,
    f2Db: 4.4,
    fcLo: 1.0,
    fcHi: 4.8,
    driveBase: 0.78,
    driveSpan: 2.55,
    scoopCents: -18,
    vibCents: 22,
    vibRate: 4.9,
    bloomSec: 0.12,
    gain: 0.13,
  },
};

export function render({ midi = 64, velocity = 0.8, duration = 1.5, preset = 'velvet', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.velvet;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  const release = 0.105;
  const tail = 0.2;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 38923 + Math.round(m * 29) + 23);
  const wanderP = makeWander(rand, 1.2);
  const wanderB = makeWander(rand, 1.0);

  const vibRate = P.vibRate + 0.3 * (rand() - 0.5);
  const vibDelay = Math.min(0.24, dur * 0.22);
  const breathRate = 1.25 + 0.4 * rand();
  const breathPh = TWO_PI * rand();

  // Apricot-wood cylindrical bore with wide soft double-reed formants (450 & 1100 Hz)
  const formant1 = makeBiquadPeak(P.f1Hz, 1.25, P.f1Db);
  const formant2 = makeBiquadPeak(P.f2Hz, 1.65, P.f2Db);
  const darkShelf = makeBiquadPeak(2400, 0.9, -5.5);
  const vBr = v ** 1.8;
  const radLp = makeBiquadLP(clamp(f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr), 220, 4800), 0.58);
  const velvetLp = makeOnePoleLP(2400);
  const outHp = makeOnePoleHP(65);
  const reedAirLp = makeOnePoleLP(1800);
  const reedAirHp = makeOnePoleHP(350);

  const maxH = Math.min(12, Math.floor((SR * 0.42) / f0));
  const atkSec = 0.036 + 0.02 * (1 - v);
  const bloomSec = P.bloomSec * (1.15 - 0.25 * v);
  const velGain = (0.04 + 0.96 * v ** 0.72) * P.gain * (330 / f0) ** 0.2;

  const dry = new Float64Array(n);
  let phase = rand() * TWO_PI;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = smoothstep(t / atkSec);
    const rel = i < holdN ? 1 : i < holdN + relN ? 0.5 + 0.5 * Math.cos((Math.PI * (i - holdN)) / relN) : 0;
    const env = atk * rel;
    if (env <= 1e-6 && i >= holdN + relN) continue;

    const bloom = smoothstep(t / bloomSec);
    const vibEnv = i < holdN ? smoothstep((t - vibDelay) / 0.34) : 0;
    const vib = vibEnv * Math.sin(TWO_PI * vibRate * t);
    const wP = wanderP.tick();
    const wB = wanderB.tick();
    const breath = 0.055 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.16);

    // Expressive mournful scoop settling cleanly to exact pitch by ~90 ms
    const scoop = P.scoopCents * Math.exp(-t / 0.032);
    const pitchCents = scoop + P.vibCents * vib + 2.0 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    // Wide soft double-reed via fast Chebyshev recurrence
    const drive = (P.driveBase + P.driveSpan * vBr) * (0.4 + 0.6 * bloom) * (1 + 0.14 * vib + 0.09 * wB + breath);
    const c1 = Math.cos(phase);
    const s1 = Math.sin(phase);
    let sPrev2 = 0;
    let sPrev1 = s1;
    let sig = 1.15 * s1;
    const bright = (0.12 + 0.88 * vBr) * (0.42 + 0.58 * bloom);
    let decay = bright * 0.92;
    const step = 0.56 + 0.25 * v;
    for (let h = 2; h <= maxH; h++) {
      const sh = 2 * c1 * sPrev1 - sPrev2;
      sPrev2 = sPrev1;
      sPrev1 = sh;
      const oddBoost = (h & 1) === 1 ? 1.18 : 0.84;
      sig += decay * oddBoost * sh;
      decay *= step;
    }
    const reed = Math.tanh(sig * 0.46 * drive);

    const nz = rand() * 2 - 1;
    const reedAir = reedAirLp.tick(reedAirHp.tick(nz)) * (0.025 * (0.5 + 0.5 * v) + 0.11 * Math.exp(-t / 0.03));

    if ((i & 31) === 0) {
      const dynFc = f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr * (0.38 + 0.62 * bloom)) * (1 + 0.15 * vib + 0.08 * wB);
      radLp.set(clamp(dynFc, 220, 4800));
    }

    let o = (reed + reedAir) * env * (0.28 + 0.72 * bloom);
    o = darkShelf.tick(formant2.tick(formant1.tick(o)));
    o = velvetLp.tick(radLp.tick(outHp.tick(o)));
    o *= 1 + 0.13 * vib + 0.08 * wB + breath;
    dry[i] = o * velGain;
  }

  // Warm resonant stone monastery early reflections
  const d1 = Math.round(0.012 * SR);
  const d2 = Math.round(0.023 * SR);
  const d3 = Math.round(0.036 * SR);
  const d4 = Math.round(0.051 * SR);
  const erLp = makeOnePoleLP(1850);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.52 * r1 - 0.38 * r2 + 0.3 * r3 - 0.24 * r4);
    const s = dry[i] + 0.2 * wet;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(32, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.016 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
