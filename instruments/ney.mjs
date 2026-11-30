import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Ney',
  range: [50, 86],
  presets: ['breathy', 'warm', 'intense'],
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
  breathy: {
    airAmt: 0.34,
    edgeAir: 0.28,
    h2Base: 0.42,
    h3Base: 0.3,
    edgeSpan: 0.95,
    lpLo: 1.05,
    lpHi: 4.8,
    bendCents: -24,
    vibCents: 11,
    vibRate: 4.8,
    gain: 0.17,
  },
  warm: {
    airAmt: 0.24,
    edgeAir: 0.18,
    h2Base: 0.44,
    h3Base: 0.26,
    edgeSpan: 0.78,
    lpLo: 0.98,
    lpHi: 3.9,
    bendCents: -18,
    vibCents: 9.5,
    vibRate: 4.5,
    gain: 0.175,
  },
  intense: {
    airAmt: 0.3,
    edgeAir: 0.34,
    h2Base: 0.56,
    h3Base: 0.42,
    edgeSpan: 1.18,
    lpLo: 1.15,
    lpHi: 5.8,
    bendCents: -28,
    vibCents: 16,
    vibRate: 5.3,
    gain: 0.155,
  },
};

export function render({ midi = 68, velocity = 0.8, duration = 1.5, preset = 'breathy', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.breathy;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  const release = 0.095;
  const tail = 0.2;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 82913 + Math.round(m * 37) + 31);
  const wanderP = makeWander(rand, 1.5);
  const wanderA = makeWander(rand, 1.3);

  const vibRate = P.vibRate + 0.4 * (rand() - 0.5);
  const vibDelay = Math.min(0.24, dur * 0.22);
  const breathRate = 1.3 + 0.45 * rand();
  const breathPh = TWO_PI * rand();

  // End-blown reed tube hollow resonance + unmistakable airy edge turbulence
  const reedHollow = makeBiquadPeak(clamp(f0 * 1.5, 320, 1200), 1.3, 3.0);
  const tubeAir1 = makeBiquadBP(clamp(f0 * 1.01, 140, 6500), 5.0);
  const tubeAir2 = makeBiquadBP(clamp(f0 * 2.02, 280, 10500), 3.2);
  const edgeNoiseBp = makeBiquadBP(clamp(1650 + f0 * 1.1, 1400, 7500), 1.2);
  const vBr = v ** 1.8;
  const radLp = makeBiquadLP(clamp(f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr), 420, 11500), 0.62);
  const silkyLp = makeOnePoleLP(6200);
  const outHp = makeOnePoleHP(95);

  const atkSec = 0.032 + 0.02 * (1 - v);
  const bloomSec = 0.115 * (1.15 - 0.25 * v);
  const velGain = (0.04 + 0.96 * v ** 1.28) * P.gain * (440 / f0) ** 0.18;

  const dry = new Float64Array(n);
  let phase = rand() * TWO_PI;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = smoothstep(t / atkSec);
    const rel = i < holdN ? 1 : i < holdN + relN ? 0.5 + 0.5 * Math.cos((Math.PI * (i - holdN)) / relN) : 0;
    const env = atk * rel;
    if (env <= 1e-6 && i >= holdN + relN) continue;

    const bloom = smoothstep(t / bloomSec);
    const vibEnv = i < holdN ? smoothstep((t - vibDelay) / 0.3) : 0;
    const vib = vibEnv * Math.sin(TWO_PI * vibRate * t);
    const wP = wanderP.tick();
    const wA = wanderA.tick();
    const breath = 0.065 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.16);

    // Subtle Middle Eastern micro-pitch bend rising into target pitch over ~70 ms
    const onsetBend = P.bendCents * Math.exp(-t / 0.022);
    const pitchCents = onsetBend + P.vibCents * vib + 1.4 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    // Haunting hollow partials: pure H1, hollow H2/H3, velocity-driven edge harmonics
    const edge = (0.1 + P.edgeSpan * vBr) * (0.42 + 0.58 * bloom) * (1 + 0.16 * vib + 0.1 * wA);
    const h1 = 1.05;
    const h2 = P.h2Base * edge;
    const h3 = P.h3Base * edge * (0.45 + 0.9 * v);
    const h4 = 0.12 * edge * v * v;
    const h5 = 0.065 * edge * v * v;
    const chiffHarm = 0.14 * Math.exp(-t / 0.03) * (0.4 + 0.6 * v) * Math.sin(2 * phase + 0.25);

    let tone =
      h1 * Math.sin(phase) +
      h2 * Math.sin(2 * phase + 0.2) +
      h3 * Math.sin(3 * phase) +
      h4 * Math.sin(4 * phase) +
      h5 * Math.sin(5 * phase) +
      chiffHarm;
    tone = Math.tanh(tone * (0.84 + 0.28 * v));

    // Unmistakable end-blown reed edge turbulence shaped by tube harmonics
    const nz = rand() * 2 - 1;
    const tunedAir = (tubeAir1.tick(nz) * 0.55 + tubeAir2.tick(nz) * (0.2 + 0.85 * vBr)) * P.airAmt;
    const edgeAir = edgeNoiseBp.tick(nz) * (P.edgeAir * (0.18 + 0.95 * vBr) + 0.42 * Math.exp(-t / 0.035) * (0.4 + 0.6 * v));
    const airSig = (tunedAir + edgeAir) * (0.35 + 0.65 * v) * (1 + 0.2 * wA + breath);

    if ((i & 31) === 0) {
      const dynFc = f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr * (0.42 + 0.58 * bloom) * (1 + 0.15 * vib + 0.08 * wA));
      radLp.set(clamp(dynFc, 420, 12500));
    }

    let o = (tone * (0.3 + 0.7 * bloom) + airSig) * env;
    o = silkyLp.tick(radLp.tick(reedHollow.tick(outHp.tick(o))));
    o *= 1 + 0.14 * vib + 0.08 * wA + breath;
    dry[i] = o * velGain;
  }

  // Warm stone courtyard / hall early reflections
  const d1 = Math.round(0.012 * SR);
  const d2 = Math.round(0.022 * SR);
  const d3 = Math.round(0.035 * SR);
  const d4 = Math.round(0.049 * SR);
  const erLp = makeOnePoleLP(2500);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.5 * r1 - 0.38 * r2 + 0.3 * r3 - 0.22 * r4);
    const s = dry[i] + 0.19 * wet;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(32, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.015 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
