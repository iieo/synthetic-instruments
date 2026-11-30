import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Soprano Saxophone',
  range: [56, 89],
  presets: ['singing', 'warm', 'bright'],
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
  singing: {
    vocalHz: 1280,
    vocalDb: 4.5,
    edgeHz: 2550,
    edgeDb: 2.4,
    fcLo: 1.05,
    fcHi: 5.5,
    driveBase: 0.78,
    driveSpan: 2.65,
    vibCents: 14,
    vibRate: 5.5,
    airAmt: 0.022,
    gain: 0.145,
  },
  warm: {
    vocalHz: 1080,
    vocalDb: 3.6,
    edgeHz: 2100,
    edgeDb: 1.2,
    fcLo: 0.95,
    fcHi: 4.2,
    driveBase: 0.68,
    driveSpan: 2.15,
    vibCents: 12,
    vibRate: 5.1,
    airAmt: 0.028,
    gain: 0.155,
  },
  bright: {
    vocalHz: 1450,
    vocalDb: 5.0,
    edgeHz: 2950,
    edgeDb: 3.6,
    fcLo: 1.15,
    fcHi: 6.6,
    driveBase: 0.88,
    driveSpan: 3.0,
    vibCents: 15,
    vibRate: 5.7,
    airAmt: 0.02,
    gain: 0.135,
  },
};

export function render({ midi = 72, velocity = 0.8, duration = 1.5, preset = 'singing', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.singing;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  const release = 0.075;
  const tail = 0.15;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 73856 + Math.round(m * 41) + 3);
  const wanderP = makeWander(rand, 1.7);
  const wanderB = makeWander(rand, 1.4);

  const vibRate = P.vibRate + 0.4 * (rand() - 0.5);
  const vibDelay = Math.min(0.22, dur * 0.2);
  const breathRate = 1.7 + 0.5 * rand();
  const breathPh = TWO_PI * rand();

  // Straight conical brass sax vocal formant + reed edge
  const vocalFormant = makeBiquadPeak(P.vocalHz, 1.35, P.vocalDb);
  const edgeFormant = makeBiquadPeak(P.edgeHz, 1.5, P.edgeDb);
  const vBr = v ** 1.75;
  const radLp = makeBiquadLP(clamp(f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr), 320, 9800), 0.62);
  const outLp = makeOnePoleLP(5600);
  const outHp = makeOnePoleHP(110);
  const airLp = makeOnePoleLP(4200);
  const airHp = makeOnePoleHP(1200);

  const maxH = Math.min(13, Math.floor((SR * 0.42) / f0));
  const atkSec = 0.02 + 0.015 * (1 - v);
  const bloomSec = 0.08 * (1.15 - 0.28 * v);
  const velGain = (0.04 + 0.96 * v ** 0.75) * P.gain * (523 / f0) ** 0.25;

  const dry = new Float64Array(n);
  let phase = rand() * TWO_PI;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = smoothstep(t / atkSec);
    const rel = i < holdN ? 1 : i < holdN + relN ? 0.5 + 0.5 * Math.cos((Math.PI * (i - holdN)) / relN) : 0;
    const env = atk * rel;
    if (env <= 1e-6 && i >= holdN + relN) continue;

    const bloom = smoothstep(t / bloomSec);
    const vibEnv = i < holdN ? smoothstep((t - vibDelay) / 0.26) : 0;
    const vib = vibEnv * Math.sin(TWO_PI * vibRate * t);
    const wP = wanderP.tick();
    const wB = wanderB.tick();
    const breath = 0.045 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.14);

    // Expressive agile micro-scoop on onset (-10 cents settling in 18 ms)
    const onsetCents = -10 * Math.exp(-t / 0.018);
    const pitchCents = onsetCents + P.vibCents * vib + 1.6 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    const drive = (P.driveBase + P.driveSpan * vBr) * (0.45 + 0.55 * bloom) * (1 + 0.15 * vib + 0.08 * wB + breath);
    const c1 = Math.cos(phase);
    const s1 = Math.sin(phase);
    let sPrev2 = 0;
    let sPrev1 = s1;
    let sig = 0.95 * s1;
    const bright = (0.18 + 0.82 * vBr) * (0.45 + 0.55 * bloom);
    let decay = bright * 1.05;
    const step = 0.58 + 0.24 * v;
    for (let h = 2; h <= maxH; h++) {
      const sh = 2 * c1 * sPrev1 - sPrev2;
      sPrev2 = sPrev1;
      sPrev1 = sh;
      sig += decay * sh;
      decay *= step;
    }
    const reed = Math.tanh(sig * 0.46 * drive) + 0.14 * Math.tanh((sig + 0.25) * 0.35 * drive) - 0.035;

    const nz = rand() * 2 - 1;
    const air = airLp.tick(airHp.tick(nz)) * (P.airAmt * (0.5 + 0.5 * v) + 0.14 * Math.exp(-t / 0.018));

    if ((i & 31) === 0) {
      const dynFc = f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr * (0.42 + 0.58 * bloom)) * (1 + 0.16 * vib + 0.07 * wB);
      radLp.set(clamp(dynFc, 320, 9800));
    }

    let o = (reed + air) * env * (0.34 + 0.66 * bloom);
    o = edgeFormant.tick(vocalFormant.tick(o));
    o = outLp.tick(radLp.tick(outHp.tick(o)));
    o *= 1 + 0.13 * vib + 0.06 * wB + breath;
    dry[i] = o * velGain;
  }

  const d1 = Math.round(0.009 * SR);
  const d2 = Math.round(0.016 * SR);
  const d3 = Math.round(0.025 * SR);
  const d4 = Math.round(0.035 * SR);
  const erLp = makeOnePoleLP(2900);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.5 * r1 - 0.38 * r2 + 0.3 * r3 - 0.22 * r4);
    const s = dry[i] + 0.16 * wet;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(28, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.012 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
