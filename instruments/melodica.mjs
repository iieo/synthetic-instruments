import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Melodica',
  range: [53, 89],
  presets: ['soprano', 'alto', 'warm'],
};

const PRESETS = {
  soprano: { f1: 1180, f2: 2550, lpScale: 1.12, chiff: 0.14, vibDepth: 6.5, out: 0.15 },
  alto:    { f1: 920,  f2: 2050, lpScale: 0.92, chiff: 0.12, vibDepth: 7.5, out: 0.16 },
  warm:    { f1: 780,  f2: 1750, lpScale: 0.72, chiff: 0.08, vibDepth: 6.0, out: 0.18 },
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
    [Math.round(0.0078 * SR), 0.44],
    [Math.round(0.0148 * SR), -0.34],
    [Math.round(0.0235 * SR), 0.25],
    [Math.round(0.0320 * SR), -0.18],
  ];
  const lp = makeBiquad('lp', 3000, 0.7);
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

export function render({ midi = 67, velocity = 0.8, duration = 1.5, preset = 'soprano', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.soprano;
  const m = clamp(Number.isFinite(midi) ? midi : 67, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 53) / 36;
  const nHold = Math.round(dur * SR);
  const nRel = Math.round(0.085 * SR);
  const nTotal = nHold + nRel + Math.round(0.04 * SR);

  // Brass free-reed harmonic weights: strong odd/even free-reed buzz opening with breath velocity
  const maxH = 14;
  const baseH = new Float64Array(maxH);
  for (let k = 1; k <= maxH; k++) {
    if (f0 * k > SR * 0.43) break;
    const tilt = 1.15 - 0.45 * v;
    const oddBoost = k % 2 === 1 ? 1.12 : 0.84;
    baseH[k - 1] = oddBoost / (k ** tilt);
  }

  // Nasal reed chamber formants + breath noise filters
  const hp = makeBiquad('hp', 140, 0.72);
  const form1 = makeBiquad('peak', P.f1 * (0.95 + 0.1 * r()), 2.4, 4.5 + 1.5 * v);
  const form2 = makeBiquad('peak', P.f2 * (0.95 + 0.1 * r()), 2.6, 3.2 + 1.8 * v);
  const velLp = makeBiquad('lp', clamp((1250 + 4400 * (v ** 1.65)) * P.lpScale * (0.85 + 0.35 * regNorm), 900, 9500), 0.75);
  const chiffBp = makeBiquad('bp', 2600 + 800 * regNorm, 1.1);
  const airBp = makeBiquad('bp', 3400, 0.85);

  const atkTime = 0.048 - 0.022 * v;
  const vibRate = 5.0 + 0.8 * r();
  const vibPh = r() * 2 * Math.PI;
  let phase = r() * 0.3;
  let drift = 0;

  const velGain = (0.022 + 0.978 * (v ** 1.52)) * P.out;
  const raw = new Float64Array(nTotal);

  for (let i = 0; i < nTotal; i++) {
    const t = i / SR;

    // Breath-bloom envelope: fast initial reed catch + expressive bloom
    let env = 1.0;
    let bloom = 1.0;
    if (t < atkTime) {
      const u = t / atkTime;
      env = 0.25 * Math.min(1, t / 0.008) + 0.75 * (0.5 - 0.5 * Math.cos(Math.PI * u));
      bloom = 0.35 + 0.65 * (u * u);
    } else if (i >= nHold) {
      const u = clamp((i - nHold) / nRel, 0, 1);
      env = 0.5 + 0.5 * Math.cos(Math.PI * u);
      bloom = 0.4 + 0.6 * env;
    }

    // Breath pressure drift + subtle vibrato
    drift = 0.9992 * drift + 0.0008 * (r() * 2 - 1);
    const vibAmt = Math.min(1, Math.max(0, (t - 0.08) / 0.22));
    const vib = Math.sin(2 * Math.PI * vibRate * t + vibPh);
    // Slight flat onset pitch pull as breath pressure establishes
    const pitchPull = -5.5 * Math.exp(-t / 0.022);
    const cents = pitchPull + P.vibDepth * vibAmt * vib + 16 * drift;
    const instF = f0 * (2 ** (cents / 1200));

    phase += (2 * Math.PI * instF) / SR;
    if (phase > 2 * Math.PI) phase -= 2 * Math.PI;

    // Reed harmonic synthesis with dynamic breath-bloom upper harmonics
    const c1 = Math.cos(phase);
    const s1 = Math.sin(phase);
    let ck = c1, sk = s1;
    let reed = 0;
    const bloomTilt = 0.45 + 0.55 * bloom * (1 + 0.14 * vibAmt * vib);
    for (let k = 0; k < maxH; k++) {
      const w = baseH[k];
      if (w > 0) {
        const hScale = k === 0 ? 1 : (bloomTilt ** (k * 0.22));
        reed += w * hScale * sk;
      }
      const nck = ck * c1 - sk * s1;
      sk = sk * c1 + ck * s1;
      ck = nck;
    }

    // Subtle reed-slot asymmetry
    reed = Math.tanh(reed * (0.85 + 0.55 * v)) * (1 + 0.08 * vibAmt * vib + 0.05 * drift);

    // Breath chiff on onset + continuous subtle air flow
    const wn = r() * 2 - 1;
    const chiffEnv = Math.exp(-t / 0.018);
    const breath = P.chiff * chiffEnv * chiffBp(wn) * (0.4 + 0.7 * v)
      + 0.024 * env * airBp(wn) * (0.5 + 0.5 * v);

    const sig = velLp(form2(form1(hp(reed * env + breath))));
    raw[i] = sig * velGain;
  }

  const wet = addEarlyReflections(raw, 0.14);
  const fadeOut = Math.round(0.015 * SR);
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
