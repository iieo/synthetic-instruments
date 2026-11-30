import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Irish Wooden Flute',
  range: [58, 91],
  presets: ['wood', 'breathy', 'hard'],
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

function makeBiquadBP(fc, q) {
  let ib0 = 0;
  let ib2 = 0;
  let ia1 = 0;
  let ia2 = 0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  function set(f) {
    const w0 = (TWO_PI * clamp(f, 40, SR * 0.45)) / SR;
    const cosw = Math.cos(w0);
    const sinw = Math.sin(w0);
    const alpha = sinw / (2 * q);
    const a0 = 1 + alpha;
    ib0 = alpha / a0;
    ib2 = -alpha / a0;
    ia1 = (-2 * cosw) / a0;
    ia2 = (1 - alpha) / a0;
  }
  set(fc);
  return {
    set,
    tick(x) {
      const y = ib0 * x + ib2 * x2 - ia1 * y1 - ia2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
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
    const w0 = (TWO_PI * clamp(f, 40, SR * 0.45)) / SR;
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
  wood: {
    woodHz: 780,
    woodDb: 3.4,
    airAmt: 0.16,
    chiffAmt: 0.55,
    h2Base: 0.55,
    h3Base: 0.28,
    edgeSpan: 0.95,
    lpLo: 1.05,
    lpHi: 4.4,
    vibCents: 10.5,
    gain: 0.165,
  },
  breathy: {
    woodHz: 700,
    woodDb: 3.0,
    airAmt: 0.28,
    chiffAmt: 0.65,
    h2Base: 0.44,
    h3Base: 0.22,
    edgeSpan: 0.78,
    lpLo: 1.0,
    lpHi: 3.8,
    vibCents: 11.5,
    gain: 0.17,
  },
  hard: {
    woodHz: 920,
    woodDb: 4.0,
    airAmt: 0.19,
    chiffAmt: 0.72,
    h2Base: 0.68,
    h3Base: 0.4,
    edgeSpan: 1.15,
    lpLo: 1.15,
    lpHi: 5.4,
    vibCents: 12.0,
    gain: 0.155,
  },
};

export function render({ midi = 74, velocity = 0.8, duration = 1.5, preset = 'wood', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.wood;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  // Conical wooden flute has strong, earthy low-register H2/H3 presence
  const lowReg = clamp((72 - m) / 14, 0, 1);

  const release = 0.075;
  const tail = 0.15;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 61231 + Math.round(m * 23) + 13);
  const wanderP = makeWander(rand, 1.9);
  const wanderA = makeWander(rand, 1.5);

  const vibRate = 5.1 + 0.45 * (rand() - 0.5);
  const vibDelay = Math.min(0.22, dur * 0.2);
  const breathRate = 1.7 + 0.5 * rand();
  const breathPh = TWO_PI * rand();

  // Wooden bore formant + dual-band woody breath turbulence
  const woodFormant = makeBiquadPeak(P.woodHz, 1.1, P.woodDb);
  const airWoodBp = makeBiquadBP(clamp(f0 * 1.05, 220, 6500), 3.4);
  const airEdgeBp = makeBiquadBP(clamp(f0 * 2.1 + 650, 800, 9500), 1.5);
  const chiffBp = makeBiquadBP(clamp(f0 * 1.7 + 500, 750, 8500), 2.0);
  const vBr = v ** 1.8;
  const radLp = makeBiquadLP(clamp(f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr), 480, 12500), 0.62);
  const warmLp = makeOnePoleLP(5600);
  const outHp = makeOnePoleHP(120);

  const atkSec = 0.022 + 0.016 * (1 - v);
  const bloomSec = 0.095 * (1.15 - 0.28 * v);
  const velGain = (0.04 + 0.96 * v ** 1.3) * P.gain * (587 / f0) ** 0.18;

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
    const wA = wanderA.tick();
    const breath = 0.05 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.14);

    const onsetCents = -11 * Math.exp(-t / 0.018);
    const pitchCents = onsetCents + P.vibCents * vib + 2.0 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    // Earthy conical wooden flute harmonic structure
    const edge = (0.12 + P.edgeSpan * vBr) * (0.45 + 0.55 * bloom) * (1 + 0.16 * vib + 0.09 * wA);
    const h1 = 1.0;
    const h2 = (P.h2Base + 0.24 * lowReg) * edge;
    const h3 = (P.h3Base + 0.16 * lowReg) * edge * (0.45 + 0.85 * v);
    const h4 = (0.1 + 0.07 * lowReg) * edge * v * v;
    const h5 = 0.055 * edge * v * v;
    const h6 = 0.03 * edge * v * v;
    const chiffTone = 0.18 * Math.exp(-t / 0.024) * (0.4 + 0.6 * v) * Math.sin(2 * phase + 0.4);

    let tone =
      h1 * Math.sin(phase) +
      h2 * Math.sin(2 * phase + 0.1) +
      h3 * Math.sin(3 * phase) +
      h4 * Math.sin(4 * phase) +
      h5 * Math.sin(5 * phase) +
      h6 * Math.sin(6 * phase) +
      chiffTone;
    tone = Math.tanh(tone * (0.82 + 0.35 * v));

    const nz = rand() * 2 - 1;
    const breathSig =
      (airWoodBp.tick(nz) * 0.55 + airEdgeBp.tick(nz) * (0.2 + 0.9 * vBr)) * P.airAmt * (0.35 + 0.65 * v) * (1 + 0.18 * wA);
    const chiffSig = chiffBp.tick(nz) * Math.exp(-t / 0.026) * P.chiffAmt * (0.4 + 0.6 * v);

    if ((i & 31) === 0) {
      const dynFc = f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr * (0.45 + 0.55 * bloom) * (1 + 0.14 * vib + 0.06 * wA));
      radLp.set(clamp(dynFc, 480, 12500));
    }

    let o = (tone * (0.32 + 0.68 * bloom) + breathSig + chiffSig) * env;
    o = warmLp.tick(radLp.tick(woodFormant.tick(outHp.tick(o))));
    o *= 1 + 0.13 * vib + 0.07 * wA + breath;
    dry[i] = o * velGain;
  }

  // Cozy wooden session room early reflections
  const d1 = Math.round(0.008 * SR);
  const d2 = Math.round(0.015 * SR);
  const d3 = Math.round(0.024 * SR);
  const d4 = Math.round(0.034 * SR);
  const erLp = makeOnePoleLP(2800);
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

  const fadeIn = Math.min(28, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.012 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
