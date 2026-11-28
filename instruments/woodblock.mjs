import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Woodblock & Claves',
  range: [60, 96],
  presets: ['woodblock', 'clave', 'granite'],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashSeed(seed, a, b) {
  let h = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (a >>> 0), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (b >>> 0), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0 || 1;
}

function makeBiquad(type, freq, q) {
  const f = clamp(freq, 20, SR * 0.45);
  const w0 = (2 * Math.PI * f) / SR;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.1, q));
  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  if (type === 'lp') {
    b0 = (1 - cos) * 0.5;
    b1 = 1 - cos;
    b2 = (1 - cos) * 0.5;
  } else if (type === 'hp') {
    b0 = (1 + cos) * 0.5;
    b1 = -(1 + cos);
    b2 = (1 + cos) * 0.5;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
  };
}

function stepBiquad(st, x) {
  const y = st.b0 * x + st.b1 * st.x1 + st.b2 * st.x2 - st.a1 * st.y1 - st.a2 * st.y2;
  st.x2 = st.x1;
  st.x1 = x;
  st.y2 = st.y1;
  st.y1 = y;
  return y;
}

function softCeiling(x, thresh) {
  const ax = Math.abs(x);
  if (ax <= thresh) return x;
  const over = ax - thresh;
  const head = 0.9 - thresh;
  return Math.sign(x) * (thresh + head * Math.tanh(over / head));
}

function addEarlyReflections(buf, wet) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0061 * SR), 0.36],
    [Math.round(0.0127 * SR), 0.27],
    [Math.round(0.0209 * SR), 0.18],
    [Math.round(0.0311 * SR), 0.12],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 4600, 0.7);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let t = 0; t < taps.length; t++) {
      const idx = i - taps[t][0];
      if (idx >= 0) s += buf[idx] * taps[t][1];
    }
    ref[i] = stepBiquad(lp, s);
  }
  for (let i = 0; i < n; i++) buf[i] += ref[i] * wet;
}

const PRESETS = {
  woodblock: {
    // Slit cavity + hollow hardwood block wall modes
    modes: [
      [1.0, 1.0, 1.0, 0.003],
      [1.56, 0.48, 0.84, 0.006],
      [2.38, 0.44, 0.74, 0.008],
      [3.52, 0.34, 0.58, 0.011],
      [4.95, 0.24, 0.42, 0.014],
      [6.4, 0.16, 0.3, 0.016],
    ],
    tauBase: 0.072,
    lenSec: 0.34,
    clickFreq: 3400,
    clickGain: 0.72,
    lpBase: 620,
    lpSpan: 11200,
    outGain: 0.42,
  },
  clave: {
    // Cylindrical rosewood free-free bar ratios (1, 2.756, 5.404) + cupped hand cavity
    modes: [
      [0.52, 0.24, 0.68, 0.005],
      [1.0, 1.0, 1.0, 0.0022],
      [2.756, 0.54, 0.72, 0.0055],
      [5.404, 0.32, 0.48, 0.009],
      [8.2, 0.18, 0.3, 0.012],
    ],
    tauBase: 0.056,
    lenSec: 0.28,
    clickFreq: 4800,
    clickGain: 0.88,
    lpBase: 760,
    lpSpan: 12500,
    outGain: 0.46,
  },
  granite: {
    // Warmer hollow temple/granite block with rounder low-mid cavity
    modes: [
      [1.0, 1.0, 1.0, 0.0038],
      [1.44, 0.52, 0.82, 0.0065],
      [2.16, 0.42, 0.7, 0.0085],
      [3.12, 0.3, 0.54, 0.011],
      [4.35, 0.2, 0.38, 0.014],
    ],
    tauBase: 0.095,
    lenSec: 0.42,
    clickFreq: 2500,
    clickGain: 0.62,
    lpBase: 540,
    lpSpan: 9200,
    outGain: 0.38,
  },
};

export function render({ midi = 78, velocity = 0.8, duration = 0.6, seed = 1, preset = 'woodblock' } = {}) {
  const pName = PRESETS[preset] ? preset : 'woodblock';
  const cfg = PRESETS[pName];
  const m = clamp(Number.isFinite(midi) ? midi : 78, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 0.6, 0.06, 4.0);
  const rand = rng(hashSeed(seed, Math.round(m * 10), pName.charCodeAt(0)));

  const f0 = midiToHz(m) * 2 ** (((rand() - 0.5) * 2.5) / 1200);
  const velAmp = 0.03 + 0.97 * vel ** 1.55;
  const pitchDecay = clamp((780 / f0) ** 0.28, 0.65, 1.45);
  const tauBase = cfg.tauBase * pitchDecay;
  const lenSec = Math.min(Math.max(0.18, dur), cfg.lenSec * pitchDecay);
  const n = Math.ceil(lenSec * SR);
  const out = new Float64Array(n);

  // High-Q wooden cavity & bar modal bank with slight doublet dispersion
  for (let k = 0; k < cfg.modes.length; k++) {
    const [ratio, baseAmp, decayScale, split] = cfg.modes[k];
    const f = f0 * ratio * (ratio === 1.0 ? 1 : 1 + (rand() - 0.5) * 0.015);
    if (f > SR * 0.43) continue;
    const velMode = ratio <= 1.0 ? 1.0 : 0.06 + 0.94 * vel ** (1.05 + k * 0.45);
    const amp = baseAmp * velMode * (0.93 + 0.14 * rand());
    const tau = Math.max(0.008, tauBase * decayScale * (0.9 + 0.2 * rand()));

    const pair = [
      [f, amp * 0.72, tau, rand() * 0.25],
      [f * (1 + split * (0.7 + 0.6 * rand())), amp * 0.34, tau * 0.78, rand() * Math.PI * 2],
    ];
    for (let p = 0; p < 2; p++) {
      const w = (2 * Math.PI * pair[p][0]) / SR;
      const cw = Math.cos(w);
      const sw = Math.sin(w);
      const d = Math.exp(-1 / (pair[p][2] * SR));
      let re = Math.cos(pair[p][3]) * pair[p][1];
      let im = Math.sin(pair[p][3]) * pair[p][1];
      for (let i = 0; i < n; i++) {
        const atk = i < 6 ? i / 6 : 1.0;
        out[i] += im * atk;
        const nRe = (re * cw - im * sw) * d;
        const nIm = (re * sw + im * cw) * d;
        re = nRe;
        im = nIm;
      }
    }
  }

  // Dry wooden stick-on-wood impact transient
  const clickBp = makeBiquad('bp', cfg.clickFreq * (0.65 + 0.75 * vel), 2.2);
  const bodyBp = makeBiquad('bp', clamp(f0 * 1.15, 350, 4200), 4.5);
  const clickLen = Math.min(n, Math.round(0.014 * SR));
  const clickTau = (0.002 - 0.0009 * vel) * SR;
  for (let i = 0; i < clickLen; i++) {
    const w = rand() * 2 - 1;
    const e1 = Math.exp(-i / Math.max(6, clickTau));
    const e2 = Math.exp(-i / (0.0045 * SR));
    out[i] += (stepBiquad(clickBp, w) * e1 * cfg.clickGain + stepBiquad(bodyBp, w) * e2 * 0.45) * (0.3 + 0.9 * vel);
  }

  // Velocity-driven brightness filter + wood warmth
  const lpCutoff = clamp(cfg.lpBase + cfg.lpSpan * vel ** 1.75 + f0 * 0.45, 700, 15500);
  const lp = makeBiquad('lp', lpCutoff, 0.72);
  const hp = makeBiquad('hp', 120, 0.7);
  for (let i = 0; i < n; i++) {
    out[i] = stepBiquad(hp, stepBiquad(lp, out[i])) * velAmp * cfg.outGain;
  }

  addEarlyReflections(out, 0.18);

  const fadeOut = Math.min(n, Math.round(0.02 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.78);
    if (i < 5) s *= i / 5;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
