import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Wurlitzer 200A',
  range: [33, 96],
  presets: ['classic', 'tremolo', 'bark'],
};

const PRESETS = {
  classic: { drive: 1.75, asym: 0.42, tremDepth: 0.06, tremRate: 5.6, bright: 1.05, out: 0.36 },
  tremolo: { drive: 1.68, asym: 0.38, tremDepth: 0.44, tremRate: 5.8, bright: 1.00, out: 0.40 },
  bark:    { drive: 2.55, asym: 0.62, tremDepth: 0.05, tremRate: 5.6, bright: 1.24, out: 0.34 },
};

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

function hashSeed(seed, midi, preset) {
  let h = (Math.imul(Math.round(seed) | 0, 2654435761) ^ Math.imul(Math.round(midi * 64), 2246822519)) >>> 0;
  for (let i = 0; i < preset.length; i++) {
    h = Math.imul(h ^ preset.charCodeAt(i), 16777619) >>> 0;
  }
  return h || 1;
}

function makeBiquad(type, fc, Q, gainDb = 0) {
  const f = clamp(fc, 20, SR * 0.45);
  const w0 = (2 * Math.PI * f) / SR;
  const cw = Math.cos(w0);
  const sw = Math.sin(w0);
  const alpha = sw / (2 * Math.max(0.1, Q));
  const A = 10 ** (gainDb / 40);
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === 'lp') {
    b0 = (1 - cw) * 0.5; b1 = 1 - cw; b2 = b0;
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (type === 'hp') {
    b0 = (1 + cw) * 0.5; b1 = -(1 + cw); b2 = b0;
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (type === 'bp') {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (type === 'peak') {
    b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A;
  }
  const st = { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
  return (x) => {
    const y = st.b0 * x + st.b1 * st.x1 + st.b2 * st.x2 - st.a1 * st.y1 - st.a2 * st.y2;
    st.x2 = st.x1; st.x1 = x; st.y2 = st.y1; st.y1 = y;
    return y;
  };
}

function softCeiling(x, thresh = 0.78, ceil = 0.91) {
  const ax = Math.abs(x);
  if (ax <= thresh) return x;
  const span = ceil - thresh;
  return Math.sign(x) * (thresh + span * Math.tanh((ax - thresh) / span));
}

function addEarlyReflections(buf, wet = 0.14) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0085 * SR), 0.45],
    [Math.round(0.0155 * SR), -0.34],
    [Math.round(0.0245 * SR), 0.26],
    [Math.round(0.0340 * SR), -0.18],
  ];
  const lp = makeBiquad('lp', 2800, 0.7);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let t = 0; t < taps.length; t++) {
      const idx = i - taps[t][0];
      if (idx >= 0) r += buf[idx] * taps[t][1];
    }
    out[i] = buf[i] + wet * lp(r);
  }
  return out;
}

export function render({ midi = 60, velocity = 0.8, duration = 1.5, preset = 'classic', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.classic;
  const m = clamp(Number.isFinite(midi) ? midi : 60, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 33) / 63; // 0 (bass) -> 1 (treble)

  // Reed decay time: warm longer sustain in bass, crisp decay in treble
  const t60 = (4.2 * (1 - 0.68 * regNorm) + 0.55) * (0.94 + 0.12 * r());
  const relTime = 0.065 + 0.045 * (1 - regNorm);
  const nHold = Math.round(dur * SR);
  const nTotal = nHold + Math.round((relTime * 2.5 + 0.08) * SR);

  // Struck metal reed modal partials:
  // Fundamental (two slightly coupled polarizations for living sustain) + harmonic overtones +
  // cantilever reed chime partial (~6.27*f0) that rings briefly on attack.
  const partials = [
    { ratio: 1.0,                    amp: 1.00,                  tMul: 1.00,  velPow: 0.0 },
    { ratio: 1.0 * 2 ** (1.8 / 1200), amp: 0.16,                 tMul: 0.82,  velPow: 0.2 },
    { ratio: 2.0005,                 amp: 0.14 + 0.34 * v * v,   tMul: 0.56,  velPow: 0.8 },
    { ratio: 3.0018,                 amp: 0.05 + 0.22 * v ** 2.2, tMul: 0.36, velPow: 1.2 },
    { ratio: 4.004,                  amp: 0.02 + 0.12 * v ** 2.5, tMul: 0.24, velPow: 1.5 },
    { ratio: 5.008,                  amp: 0.01 + 0.07 * v ** 2.6, tMul: 0.17, velPow: 1.6 },
    // Cantilever bar 2nd bending mode (metallic reed ping at strike)
    { ratio: 6.26 + 0.04 * r(),      amp: 0.04 + 0.16 * v ** 2.0, tMul: 0.055, velPow: 1.4 },
    { ratio: 10.8 + 0.1 * r(),       amp: 0.015 + 0.07 * v ** 2.2, tMul: 0.022, velPow: 1.5 },
  ];

  // Filter out partials above Nyquist * 0.85
  const active = [];
  for (let k = 0; k < partials.length; k++) {
    const p = partials[k];
    const fk = f0 * p.ratio;
    if (fk >= SR * 0.43) continue;
    const tk = Math.max(0.018, t60 * p.tMul / (1 + (fk / 3800) ** 1.15));
    const w = (2 * Math.PI * fk) / SR;
    const ph = (k === 0 ? 0 : r() * 0.4);
    active.push({
      cr: Math.cos(w),
      ci: Math.sin(w),
      zr: Math.cos(ph),
      zi: Math.sin(ph),
      dHold: Math.exp(-6.9078 / (tk * SR)),
      dRel: Math.exp(-6.9078 / (Math.min(tk, relTime) * SR)),
      amp: p.amp,
    });
  }

  // Hammer felt transient (velocity-brightened thump + key mechanism)
  const thumpBp = makeBiquad('bp', 320 + 900 * v + 400 * regNorm, 1.1);
  const clickBp = makeBiquad('bp', 2400 + 2000 * v, 1.4);
  const thumpLen = Math.round((0.008 + 0.005 * (1 - v)) * SR);

  // Electrostatic pickup & preamp shaping
  const velDrive = P.drive * (0.28 + 1.15 * v ** 1.75);
  const asym = P.asym * (0.35 + 0.95 * v ** 1.4);
  const tremPhase0 = r() * 2 * Math.PI;
  const tremRate = P.tremRate * (0.97 + 0.06 * r());

  // Speaker & tone filters (velocity opens up the amp presence)
  const hp = makeBiquad('hp', 72, 0.7);
  const conePeak = makeBiquad('peak', 1200 + 450 * v, 1.15, 2.4 + 2.8 * v);
  const velLp = makeBiquad('lp', clamp((950 + 5400 * (v ** 1.9) * P.bright) * (0.78 + 0.45 * regNorm), 750, 10500), 0.72);
  const dc = makeBiquad('hp', 32, 0.7);

  // Nonlinear velocity gain targeting ~11 dB between v=0.35 and v=0.85 (accounting for pickup drive scaling)
  const velGain = (0.03 + 0.97 * (v ** 1.08)) * P.out * (1.08 - 0.16 * regNorm);

  const raw = new Float64Array(nTotal);
  const atkSamples = Math.max(8, Math.round((0.0022 - 0.0012 * v) * SR));

  for (let i = 0; i < nTotal; i++) {
    const held = i < nHold;
    let reed = 0;
    for (let k = 0; k < active.length; k++) {
      const o = active[k];
      reed += o.amp * o.zi;
      const d = held ? o.dHold : o.dRel;
      const nr = (o.zr * o.cr - o.zi * o.ci) * d;
      o.zi = (o.zr * o.ci + o.zi * o.cr) * d;
      o.zr = nr;
    }

    // Smooth strike onset
    if (i < atkSamples) {
      reed *= 0.5 - 0.5 * Math.cos((Math.PI * i) / atkSamples);
    }

    // Electrostatic pickup nonlinearity: asymmetric capacitive pickup produces iconic Wurlitzer bark
    const x = reed * velDrive;
    const cap = (x + asym * x * x) / (1 + 0.42 * Math.abs(x));
    let sig = Math.tanh(cap * 0.85);

    // Hammer felt thump & mechanism click
    if (i < thumpLen) {
      const env = Math.sin((Math.PI * i) / thumpLen) ** 2;
      const n1 = r() * 2 - 1;
      sig += (0.22 * v ** 1.4 * thumpBp(n1) + 0.08 * v ** 1.8 * clickBp(n1)) * env;
    }

    // Classic Wurlitzer 200A opto-tremolo (slightly asymmetric smooth wave)
    if (P.tremDepth > 0) {
      const t = i / SR;
      const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * tremRate * t + tremPhase0);
      const trem = 1 - P.tremDepth * (lfo ** 1.35);
      sig *= trem;
    }

    // Speaker & tone stage
    sig = velLp(conePeak(hp(dc(sig))));
    raw[i] = sig * velGain;
  }

  const wet = addEarlyReflections(raw, 0.13);
  const fadeOut = Math.round(0.018 * SR);
  for (let i = 0; i < nTotal; i++) {
    let s = wet[i];
    if (i >= nTotal - fadeOut) {
      const u = (nTotal - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    wet[i] = softCeiling(s);
  }
  wet[0] = 0;
  return wet;
}
