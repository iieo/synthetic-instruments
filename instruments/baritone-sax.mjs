import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Baritone Saxophone',
  range: [36, 69],
  presets: ['full', 'subtone', 'growl'],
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
  full: {
    bellHz: 290,
    bellDb: 4.0,
    bodyHz: 680,
    bodyDb: 3.0,
    fcLo: 1.05,
    fcHi: 6.2,
    driveBase: 0.82,
    driveSpan: 2.85,
    airAmt: 0.025,
    growl: 0,
    vibCents: 10,
    gain: 0.135,
  },
  subtone: {
    bellHz: 250,
    bellDb: 4.5,
    bodyHz: 560,
    bodyDb: 1.8,
    fcLo: 0.95,
    fcHi: 4.0,
    driveBase: 0.62,
    driveSpan: 1.85,
    airAmt: 0.085,
    growl: 0,
    vibCents: 9,
    gain: 0.145,
  },
  growl: {
    bellHz: 310,
    bellDb: 3.8,
    bodyHz: 760,
    bodyDb: 3.4,
    fcLo: 1.15,
    fcHi: 7.0,
    driveBase: 0.95,
    driveSpan: 3.1,
    airAmt: 0.032,
    growl: 0.85,
    vibCents: 8,
    gain: 0.125,
  },
};

export function render({ midi = 52, velocity = 0.8, duration = 1.5, preset = 'full', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.full;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  const release = 0.09;
  const tail = 0.17;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 51427 + Math.round(m * 43) + 17);
  const wanderP = makeWander(rand, 1.3);
  const wanderB = makeWander(rand, 1.1);
  const wanderG = makeWander(rand, 2.5);

  const vibRate = 4.6 + 0.35 * (rand() - 0.5);
  const vibDelay = Math.min(0.28, dur * 0.24);
  const breathRate = 1.4 + 0.45 * rand();
  const breathPh = TWO_PI * rand();
  const growlHz = 86 + 24 * rand();

  // Deep baritone sax bell & body formants
  const bellFormant = makeBiquadPeak(P.bellHz, 1.0, P.bellDb);
  const bodyFormant = makeBiquadPeak(P.bodyHz, 1.25, P.bodyDb);
  const reedEdge = makeBiquadPeak(1650, 1.4, 2.2);
  const vBr = v ** 1.75;
  const radLp = makeBiquadLP(clamp(f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr), 165, 7200), 0.62);
  const outLp = makeOnePoleLP(4000);
  const outHp = makeOnePoleHP(32);
  const airLp = makeOnePoleLP(3200);
  const airHp = makeOnePoleHP(750);

  const maxH = Math.min(16, Math.floor((SR * 0.42) / f0));
  const atkSec = 0.03 + 0.018 * (1 - v);
  const bloomSec = 0.105 * (1.15 - 0.3 * v);
  const velGain = (0.04 + 0.96 * v ** 0.78) * P.gain * (165 / f0) ** 0.2;

  const dry = new Float64Array(n);
  let phase = rand() * TWO_PI;
  let gPh = rand() * TWO_PI;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = smoothstep(t / atkSec);
    const rel = i < holdN ? 1 : i < holdN + relN ? 0.5 + 0.5 * Math.cos((Math.PI * (i - holdN)) / relN) : 0;
    const env = atk * rel;
    if (env <= 1e-6 && i >= holdN + relN) continue;

    const bloom = smoothstep(t / bloomSec);
    const vibEnv = i < holdN ? smoothstep((t - vibDelay) / 0.32) : 0;
    const vib = vibEnv * Math.sin(TWO_PI * vibRate * t);
    const wP = wanderP.tick();
    const wB = wanderB.tick();
    const breath = 0.05 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.16);

    let growlSig = 0;
    if (P.growl > 0) {
      const gf = growlHz * (1 + 0.015 * wanderG.tick());
      gPh += (TWO_PI * gf) / SR;
      if (gPh >= TWO_PI) gPh -= TWO_PI;
      growlSig = (Math.sin(gPh) + 0.45 * Math.sin(2 * gPh) + 0.2 * Math.sin(3 * gPh)) * P.growl * (0.45 + 0.55 * v);
    }

    const onsetCents = -12 * Math.exp(-t / 0.022);
    const pitchCents = onsetCents + P.vibCents * vib + 1.8 * wP + 7 * growlSig;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    const drive = (P.driveBase + P.driveSpan * vBr) * (0.42 + 0.58 * bloom) * (1 + 0.12 * vib + 0.08 * wB + breath + 0.24 * growlSig);
    const c1 = Math.cos(phase);
    const s1 = Math.sin(phase);
    let sPrev2 = 0;
    let sPrev1 = s1;
    let sig = 1.1 * s1;
    const bright = (0.15 + 0.85 * vBr) * (0.42 + 0.58 * bloom);
    let decay = bright * 1.08;
    const step = 0.58 + 0.26 * v;
    for (let h = 2; h <= maxH; h++) {
      const sh = 2 * c1 * sPrev1 - sPrev2;
      sPrev2 = sPrev1;
      sPrev1 = sh;
      sig += decay * sh;
      decay *= step;
    }
    const reed = Math.tanh(sig * 0.46 * drive) + 0.16 * Math.tanh((sig + 0.3) * 0.35 * drive) - 0.04;

    const nz = rand() * 2 - 1;
    const air = airLp.tick(airHp.tick(nz)) * (P.airAmt * (0.45 + 0.55 * v) + 0.16 * Math.exp(-t / 0.024));

    if ((i & 31) === 0) {
      const dynFc = f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr * (0.38 + 0.62 * bloom)) * (1 + 0.14 * vib + 0.08 * wB);
      radLp.set(clamp(dynFc, 165, 7200));
    }

    let o = (reed * (1 + 0.18 * growlSig) + air) * env * (0.3 + 0.7 * bloom);
    o = reedEdge.tick(bodyFormant.tick(bellFormant.tick(o)));
    o = outLp.tick(radLp.tick(outHp.tick(o)));
    o *= 1 + 0.11 * vib + 0.07 * wB + breath;
    dry[i] = o * velGain;
  }

  const d1 = Math.round(0.011 * SR);
  const d2 = Math.round(0.021 * SR);
  const d3 = Math.round(0.032 * SR);
  const d4 = Math.round(0.044 * SR);
  const erLp = makeOnePoleLP(2200);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.5 * r1 - 0.38 * r2 + 0.3 * r3 - 0.22 * r4);
    const s = dry[i] + 0.17 * wet;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(32, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.014 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
