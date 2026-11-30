import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Tin Whistle',
  range: [62, 98],
  presets: ['high-d', 'low-d', 'ornament'],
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
  'high-d': {
    airAmt: 0.14,
    chiffAmt: 0.48,
    edgeBase: 0.08,
    edgeSpan: 0.95,
    lpLo: 1.05,
    lpHi: 4.4,
    vibCents: 8.5,
    ornament: false,
    gain: 0.21,
  },
  'low-d': {
    airAmt: 0.19,
    chiffAmt: 0.42,
    edgeBase: 0.07,
    edgeSpan: 0.78,
    lpLo: 0.98,
    lpHi: 3.4,
    vibCents: 9.5,
    ornament: false,
    gain: 0.22,
  },
  ornament: {
    airAmt: 0.15,
    chiffAmt: 0.52,
    edgeBase: 0.09,
    edgeSpan: 0.98,
    lpLo: 1.05,
    lpHi: 4.5,
    vibCents: 9.0,
    ornament: true,
    gain: 0.21,
  },
};

export function render({ midi = 80, velocity = 0.8, duration = 1.5, preset = 'high-d', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS['high-d'];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  // Overblown second octave above D5 (MIDI 74)
  const oct2 = clamp((m - 73) / 10, 0, 1);

  const release = 0.065;
  const tail = 0.14;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 99991 + Math.round(m * 19) + 7);
  const wanderP = makeWander(rand, 2.1);
  const wanderA = makeWander(rand, 1.8);

  const vibRate = 5.4 + 0.5 * (rand() - 0.5);
  const vibDelay = Math.min(0.2, dur * 0.18);
  const breathRate = 1.9 + 0.6 * rand();
  const breathPh = TWO_PI * rand();

  // Fipple labium air-jet turbulence bands
  const jetBp1 = makeBiquadBP(clamp(f0 * 1.02, 200, 9000), 4.5);
  const jetBp2 = makeBiquadBP(clamp(f0 * 2.35, 600, 12000), 1.8);
  const chiffBp = makeBiquadBP(clamp(f0 * 1.95 + 700, 900, 10500), 2.2);
  const vBr = v ** 1.8;
  const radLp = makeBiquadLP(clamp(f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr), 650, 14500), 0.65);
  const outHp = makeOnePoleHP(180);

  const atkSec = 0.016 + 0.014 * (1 - v);
  const bloomSec = 0.075 * (1.15 - 0.28 * v);
  const velGain = (0.04 + 0.96 * v ** 1.32) * P.gain * (880 / f0) ** 0.14;

  const dry = new Float64Array(n);
  let phase = rand() * TWO_PI;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = smoothstep(t / atkSec);
    const rel = i < holdN ? 1 : i < holdN + relN ? 0.5 + 0.5 * Math.cos((Math.PI * (i - holdN)) / relN) : 0;
    const env = atk * rel;
    if (env <= 1e-6 && i >= holdN + relN) continue;

    const bloom = smoothstep(t / bloomSec);
    const vibEnv = i < holdN ? smoothstep((t - vibDelay) / 0.25) : 0;
    const vib = vibEnv * Math.sin(TWO_PI * vibRate * t);
    const wP = wanderP.tick();
    const wA = wanderA.tick();
    const breath = 0.045 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.12);

    // Optional Irish grace-note "cut" (+2 semitones for 26ms) before settling cleanly on target pitch
    let ornCents = 0;
    if (P.ornament && t < 0.042) {
      const cutEnv = 1 - smoothstep((t - 0.022) / 0.016);
      ornCents = 200 * cutEnv;
    }
    const onsetCents = -7 * Math.exp(-t / 0.014);
    const pitchCents = ornCents + onsetCents + P.vibCents * vib + 2.0 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    // Fipple whistle spectrum: sweet fundamental + velocity-driven H2/H3/H4 overblow edge
    const edge = (P.edgeBase + P.edgeSpan * vBr) * (0.45 + 0.55 * bloom) * (1 + 0.18 * vib + 0.1 * wA);
    const h1 = 1.0;
    const h2 = (0.32 + 0.24 * oct2) * edge;
    const h3 = (0.16 + 0.15 * oct2) * edge * (0.4 + 0.9 * v);
    const h4 = 0.08 * edge * v * v;
    const h5 = 0.04 * edge * v * v;
    // Brief octave-chiff harmonic blip right at attack
    const chiffHarm = 0.16 * Math.exp(-t / 0.022) * (0.4 + 0.6 * v) * Math.sin(2 * phase + 0.3);

    let tone = h1 * Math.sin(phase) + h2 * Math.sin(2 * phase) + h3 * Math.sin(3 * phase) + h4 * Math.sin(4 * phase) + h5 * Math.sin(5 * phase) + chiffHarm;
    tone = Math.tanh(tone * (0.85 + 0.28 * v));

    // Airy labium edge noise & crisp fipple chiff burst
    const nz = rand() * 2 - 1;
    const airBody = jetBp1.tick(nz) * 0.5 + jetBp2.tick(nz) * (0.2 + 0.95 * vBr);
    const chiffBurst = chiffBp.tick(nz) * Math.exp(-t / 0.024) * P.chiffAmt * (0.4 + 0.6 * v);
    const airSig = airBody * P.airAmt * (0.3 + 0.7 * v + 0.25 * oct2) * (1 + 0.15 * wA) + chiffBurst;

    if ((i & 31) === 0) {
      const dynFc = f0 * (P.lpLo + (P.lpHi - P.lpLo) * vBr * (0.45 + 0.55 * bloom) * (1 + 0.14 * vib));
      radLp.set(clamp(dynFc, 650, 14500));
    }

    let o = (tone * (0.35 + 0.65 * bloom) + airSig) * env;
    o = radLp.tick(outHp.tick(o));
    o *= 1 + 0.11 * vib + 0.06 * wA + breath;
    dry[i] = o * velGain;
  }

  const d1 = Math.round(0.008 * SR);
  const d2 = Math.round(0.015 * SR);
  const d3 = Math.round(0.023 * SR);
  const d4 = Math.round(0.032 * SR);
  const erLp = makeOnePoleLP(3400);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.48 * r1 - 0.36 * r2 + 0.28 * r3 - 0.2 * r4);
    const s = dry[i] + 0.16 * wet;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(24, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.01 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
