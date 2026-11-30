import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Cornet',
  range: [52, 84],
  presets: ['warm', 'bright', 'mute'],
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
  const b0 = 1 + alpha * A;
  const b1 = -2 * cosw;
  const b2 = 1 - alpha * A;
  const a0 = 1 + alpha / A;
  const a1 = -2 * cosw;
  const a2 = 1 - alpha / A;
  const ib0 = b0 / a0;
  const ib1 = b1 / a0;
  const ib2 = b2 / a0;
  const ia1 = a1 / a0;
  const ia2 = a2 / a0;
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
  warm: {
    formantHz: 860,
    formantDb: 3.4,
    presHz: 1950,
    presDb: 2.0,
    fcLo: 1.05,
    fcHi: 5.2,
    driveBase: 0.75,
    driveSpan: 2.65,
    bloomSec: 0.085,
    vibCents: 11,
    vibRate: 5.2,
    mute: false,
    gain: 0.165,
  },
  bright: {
    formantHz: 980,
    formantDb: 4.0,
    presHz: 2350,
    presDb: 3.4,
    fcLo: 1.15,
    fcHi: 6.4,
    driveBase: 0.85,
    driveSpan: 3.1,
    bloomSec: 0.068,
    vibCents: 12,
    vibRate: 5.4,
    mute: false,
    gain: 0.155,
  },
  mute: {
    formantHz: 1680,
    formantDb: 6.5,
    presHz: 2950,
    presDb: 3.2,
    fcLo: 1.3,
    fcHi: 5.8,
    driveBase: 0.85,
    driveSpan: 2.8,
    bloomSec: 0.06,
    vibCents: 10,
    vibRate: 5.3,
    mute: true,
    gain: 0.155,
  },
};

export function render({ midi = 67, velocity = 0.8, duration = 1.5, preset = 'warm', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.warm;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  const release = 0.075;
  const tail = 0.16;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 104729 + Math.round(m * 31) + 19);
  const wanderP = makeWander(rand, 1.8);
  const wanderB = makeWander(rand, 1.4);

  const vibRate = P.vibRate + 0.35 * (rand() - 0.5);
  const vibDelay = Math.min(0.24, dur * 0.22);
  const breathRate = 1.6 + 0.5 * rand();
  const breathPh = TWO_PI * rand();

  // Conical-bore brass radiation & bell formants
  const bellFormant = makeBiquadPeak(P.formantHz, 1.05, P.formantDb);
  const presFormant = makeBiquadPeak(P.presHz, 1.35, P.presDb);
  const muteCut = P.mute ? makeBiquadPeak(310, 1.1, -13) : null;
  const vBr = v ** 1.75;
  const radLp = makeBiquadLP(clamp(f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr), 260, 9500), 0.65);
  const warmLp = makeOnePoleLP(5200);
  const outHp = makeOnePoleHP(P.mute ? 140 : 55);
  const chiffLp = makeOnePoleLP(2400);
  const chiffHp = makeOnePoleHP(450);

  // Number of bandlimited partials safe below Nyquist
  const maxH = Math.min(14, Math.floor((SR * 0.42) / f0));
  const atkSec = 0.022 + 0.014 * (1 - v);
  const bloomSec = P.bloomSec * (1.15 - 0.3 * v);

  // Nonlinear velocity gain (~11 dB dynamic range between v=0.35 and v=0.85)
  const velGain = (0.04 + 0.96 * v ** 0.78) * P.gain * (392 / f0) ** 0.22;

  const dry = new Float64Array(n);
  let phase = rand() * TWO_PI;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = smoothstep(t / atkSec);
    const rel = i < holdN ? 1 : i < holdN + relN ? 0.5 + 0.5 * Math.cos((Math.PI * (i - holdN)) / relN) : 0;
    const env = atk * rel;
    if (env <= 1e-6 && i >= holdN + relN) continue;

    const bloom = smoothstep(t / bloomSec);
    const vibEnv = i < holdN ? smoothstep((t - vibDelay) / 0.28) : 0;
    const vib = vibEnv * Math.sin(TWO_PI * vibRate * t);
    const wP = wanderP.tick();
    const wB = wanderB.tick();
    const breath = 0.045 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.14);

    // Subtle onset lip-settle (15 ms micro-scoop of -8 cents into exact pitch)
    const onsetCents = -8 * Math.exp(-t / 0.015);
    const pitchCents = onsetCents + P.vibCents * vib + 1.6 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    // Brass lip-valve harmonic synthesis via fast Chebyshev recurrence
    const drive = (P.driveBase + P.driveSpan * vBr) * (0.42 + 0.58 * bloom) * (1 + 0.14 * vib + 0.08 * wB + breath);
    const c1 = Math.cos(phase);
    const s1 = Math.sin(phase);
    let sPrev2 = 0;
    let sPrev1 = s1;
    let sig = 1.05 * s1;
    const bright = (0.18 + 0.82 * vBr) * (0.45 + 0.55 * bloom);
    let decay = bright;
    const step = 0.56 + 0.26 * v;
    for (let h = 2; h <= maxH; h++) {
      const sh = 2 * c1 * sPrev1 - sPrev2;
      sPrev2 = sPrev1;
      sPrev1 = sh;
      sig += decay * sh;
      decay *= step;
    }
    const shaped = Math.tanh(sig * 0.45 * drive) + 0.12 * Math.tanh(sig * sig * 0.18 * drive);

    // Subtle tongued air-puff / lip-buzz chiff at onset
    const nz = rand() * 2 - 1;
    const chiffEnv = Math.exp(-t / 0.022) * (0.45 + 0.55 * v);
    const airEnv = 0.016 * (0.5 + 0.5 * v);
    const noise = chiffLp.tick(chiffHp.tick(nz)) * (0.28 * chiffEnv + airEnv);

    if ((i & 31) === 0) {
      const dynFc = f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr * (0.4 + 0.6 * bloom)) * (1 + 0.14 * vib + 0.06 * wB);
      radLp.set(clamp(dynFc, 240, 9500));
    }

    let o = (shaped + noise) * env * (0.32 + 0.68 * bloom);
    o = bellFormant.tick(o);
    o = presFormant.tick(o);
    if (muteCut) o = muteCut.tick(o);
    o = warmLp.tick(radLp.tick(outHp.tick(o)));
    o *= 1 + 0.11 * vib + 0.06 * wB + breath;
    dry[i] = o * velGain;
  }

  // Subtle acoustic hall early reflections
  const d1 = Math.round(0.009 * SR);
  const d2 = Math.round(0.017 * SR);
  const d3 = Math.round(0.026 * SR);
  const d4 = Math.round(0.037 * SR);
  const erLp = makeOnePoleLP(2600);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.52 * r1 - 0.4 * r2 + 0.32 * r3 - 0.24 * r4);
    const s = dry[i] + 0.17 * wet;
    // Transparent soft-ceiling limiter above 0.82
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(32, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.012 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
