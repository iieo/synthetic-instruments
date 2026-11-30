import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Fujara',
  range: [43, 79],
  presets: ['overtone', 'breathy', 'call'],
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
  overtone: {
    rozfukAmt: 0.72,
    airAmt: 0.24,
    chiffAmt: 0.65,
    h2Base: 0.56,
    h3Base: 0.36,
    lpLo: 1.0,
    lpHi: 5.5,
    vibCents: 9.0,
    gain: 0.165,
  },
  breathy: {
    rozfukAmt: 0.32,
    airAmt: 0.34,
    chiffAmt: 0.55,
    h2Base: 0.36,
    h3Base: 0.2,
    lpLo: 0.98,
    lpHi: 3.8,
    vibCents: 10.5,
    gain: 0.175,
  },
  call: {
    rozfukAmt: 0.95,
    airAmt: 0.26,
    chiffAmt: 0.78,
    h2Base: 0.58,
    h3Base: 0.38,
    lpLo: 1.15,
    lpHi: 5.6,
    vibCents: 8.5,
    gain: 0.155,
  },
};

export function render({ midi = 61, velocity = 0.8, duration = 1.5, preset = 'overtone', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.overtone;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  const release = 0.11;
  const tail = 0.22;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 49157 + Math.round(m * 31) + 9);
  const wanderP = makeWander(rand, 1.3);
  const wanderA = makeWander(rand, 1.1);

  const vibRate = 4.3 + 0.4 * (rand() - 0.5);
  const vibDelay = Math.min(0.26, dur * 0.24);
  const breathRate = 1.2 + 0.45 * rand();
  const breathPh = TWO_PI * rand();

  // 1.7 m elder-wood hollow bore resonance + breathy air bands
  const hollowWood = makeBiquadPeak(clamp(f0 * 1.45, 220, 720), 1.25, 3.4);
  const airTubeBp = makeBiquadBP(clamp(f0 * 1.02, 110, 4000), 3.6);
  const airChiffBp = makeBiquadBP(clamp(f0 * 2.8 + 420, 650, 7500), 1.6);
  const vBr = v ** 1.8;
  const radLp = makeBiquadLP(clamp(f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr), 260, 9500), 0.62);
  const warmLp = makeOnePoleLP(4600);
  const outHp = makeOnePoleHP(55);

  const atkSec = 0.026 + 0.018 * (1 - v);
  const bloomSec = 0.125 * (1.15 - 0.25 * v);
  const velGain = (0.04 + 0.96 * v ** 1.28) * P.gain * (262 / f0) ** 0.18;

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
    const wA = wanderA.tick();
    const breath = 0.06 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.18);

    const onsetCents = -12 * Math.exp(-t / 0.025);
    const pitchCents = onsetCents + P.vibCents * vib + 2.4 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    // Iconic Slovak fujara "rozfuk" (high-overtone cascade H4 -> H3 -> H2 settling into deep H1)
    const rozfukScale = P.rozfukAmt * (0.45 + 0.55 * v);
    const r4 = rozfukScale * 0.52 * Math.exp(-t / 0.032) * smoothstep(t / 0.008);
    const r3 = rozfukScale * 0.46 * Math.exp(-Math.max(0, t - 0.016) / 0.042) * smoothstep(t / 0.016);
    const r2 = rozfukScale * 0.36 * Math.exp(-Math.max(0, t - 0.032) / 0.055) * smoothstep(t / 0.025);

    // Deep hollow wooden fundamental + velocity-driven sustain overtones
    const edge = (0.1 + 1.05 * vBr) * (0.45 + 0.55 * bloom) * (1 + 0.14 * vib + 0.1 * wA);
    const h1 = 1.05 * (0.28 + 0.72 * bloom);
    const h2 = P.h2Base * edge + r2;
    const h3 = P.h3Base * edge * (0.45 + 0.9 * v) + r3;
    const h4 = 0.12 * edge * v * v + r4;
    const h5 = 0.06 * edge * v * v;

    let tone =
      h1 * Math.sin(phase) +
      h2 * Math.sin(2 * phase + 0.15) +
      h3 * Math.sin(3 * phase) +
      h4 * Math.sin(4 * phase) +
      h5 * Math.sin(5 * phase);
    tone = Math.tanh(tone * (0.82 + 0.25 * v));

    // Rich breathy wood-flute turbulence + strong initial rozfuk air rush
    const nz = rand() * 2 - 1;
    const airTube = airTubeBp.tick(nz) * P.airAmt * (0.4 + 0.6 * v) * (1 + 0.2 * wA);
    const airRush = airChiffBp.tick(nz) * (P.chiffAmt * Math.exp(-t / 0.045) * (0.4 + 0.6 * v) + 0.095 * vBr);

    if ((i & 31) === 0) {
      // Allow rozfuk overtones through at attack, then settle to velocity-dependent warm sustain
      const rozOpen = 1 + 1.8 * rozfukScale * Math.exp(-t / 0.065);
      const dynFc = f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr * (0.42 + 0.58 * bloom) * (1 + 0.14 * vib + 0.08 * wA)) * rozOpen;
      radLp.set(clamp(dynFc, 260, 10500));
    }

    let o = (tone + airTube + airRush) * env;
    o = warmLp.tick(radLp.tick(hollowWood.tick(outHp.tick(o))));
    o *= 1 + 0.12 * vib + 0.08 * wA + breath;
    dry[i] = o * velGain;
  }

  // Open valley / wooden hall early reflections
  const d1 = Math.round(0.014 * SR);
  const d2 = Math.round(0.027 * SR);
  const d3 = Math.round(0.042 * SR);
  const d4 = Math.round(0.058 * SR);
  const erLp = makeOnePoleLP(2100);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.52 * r1 - 0.38 * r2 + 0.3 * r3 - 0.22 * r4);
    const s = dry[i] + 0.2 * wet;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(32, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.018 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
