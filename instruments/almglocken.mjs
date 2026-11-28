import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Almglocken',
  range: [48, 84],
  presets: ['mallet', 'clapper', 'muted'],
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

function addEarlyReflections(buf, wet) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0083 * SR), 0.36],
    [Math.round(0.0157 * SR), 0.27],
    [Math.round(0.0241 * SR), 0.19],
    [Math.round(0.0349 * SR), 0.13],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 4200, 0.7);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let t = 0; t < taps.length; t++) {
      const idx = i - taps[t][0];
      if (idx >= 0) s += buf[idx] * taps[t][1];
    }
    ref[i] = stepBiquad(lp, s);
  }
  for (let i = 0; i < n; i++) {
    buf[i] += ref[i] * wet;
  }
}

function softCeiling(x, thresh) {
  const ax = Math.abs(x);
  if (ax <= thresh) return x;
  const over = ax - thresh;
  const head = 0.91 - thresh;
  return Math.sign(x) * (thresh + head * Math.tanh(over / head));
}

// Forged bronze trapezoidal alpine bell modes: [ratio, baseAmp, decayScale, doubletSplit]
const BELL_MODES = [
  [1.0, 1.0, 1.0, 0.0042],
  [1.52, 0.56, 0.78, 0.0068],
  [2.03, 0.68, 0.68, 0.0055],
  [2.68, 0.46, 0.52, 0.0092],
  [3.34, 0.36, 0.4, 0.011],
  [4.18, 0.28, 0.3, 0.013],
  [5.12, 0.2, 0.22, 0.014],
  [6.24, 0.15, 0.16, 0.016],
  [7.48, 0.1, 0.12, 0.018],
];

const PRESET_CFG = {
  mallet: {
    tauBase: 1.35,
    velBrightExp: 0.5,
    lpBase: 480,
    lpSpan: 9800,
    clickGain: 0.32,
    clickFreq: 2600,
    clankGain: 0.22,
    doubleHit: false,
    outGain: 0.27,
  },
  clapper: {
    tauBase: 1.55,
    velBrightExp: 0.44,
    lpBase: 720,
    lpSpan: 11800,
    clickGain: 0.48,
    clickFreq: 4200,
    clankGain: 0.34,
    doubleHit: true,
    outGain: 0.25,
  },
  muted: {
    tauBase: 0.32,
    velBrightExp: 0.52,
    lpBase: 420,
    lpSpan: 7200,
    clickGain: 0.38,
    clickFreq: 2100,
    clankGain: 0.28,
    doubleHit: false,
    outGain: 0.36,
  },
};

export function render({ midi = 66, velocity = 0.8, duration = 1.5, seed = 1, preset = 'mallet' } = {}) {
  const pName = PRESET_CFG[preset] ? preset : 'mallet';
  const cfg = PRESET_CFG[pName];
  const m = clamp(Number.isFinite(midi) ? midi : 66, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.08, 8.0);
  const rand = rng(hashSeed(seed, Math.round(m * 10), pName.charCodeAt(0)));

  const pitchScale = (440 / midiToHz(m)) ** 0.38;
  const f0 = midiToHz(m) * 2 ** (((rand() - 0.5) * 2.2) / 1200);
  const velAmp = 0.03 + 0.97 * vel ** 1.55;
  const baseTau = cfg.tauBase * clamp(pitchScale, 0.45, 1.5);
  const tailLen = pName === 'muted' ? Math.min(dur, 0.48) : Math.min(dur + 0.55, Math.max(0.65, baseTau * 1.45));
  const n = Math.ceil(tailLen * SR);
  const out = new Float64Array(n);

  // Build active mode list with trapezoidal doublet splitting
  const modes = [];
  for (let k = 0; k < BELL_MODES.length; k++) {
    const [ratio, baseAmp, decayScale, split] = BELL_MODES[k];
    const jitter = k === 0 ? 1 : 1 + (rand() - 0.5) * 0.012;
    const fBase = f0 * ratio * jitter;
    if (fBase > SR * 0.42) continue;
    // Velocity-dependent mallet contact spectrum: higher velocity excites upper bronze modes strongly
    const velModeScale = k === 0 ? 1.0 : 0.08 + 0.92 * vel ** (0.95 + k * cfg.velBrightExp);
    const amp = baseAmp * velModeScale * (0.92 + 0.16 * rand());
    const tau = Math.max(0.018, baseTau * decayScale * (0.9 + 0.2 * rand()));
    const phiA = rand() * 0.4;
    const phiB = rand() * Math.PI * 2;
    const splitAmt = split * (0.7 + 0.6 * rand());

    modes.push({
      w: (2 * Math.PI * fBase) / SR,
      d: Math.exp(-1 / (tau * SR)),
      amp: amp * 0.64,
      phi: phiA,
    });
    modes.push({
      w: (2 * Math.PI * fBase * (1 + splitAmt)) / SR,
      d: Math.exp(-1 / (tau * 0.84 * SR)),
      amp: amp * 0.44,
      phi: phiB,
    });
  }

  // Modal bank synthesis with fast recursive oscillators
  const dampStart = Math.round(dur * SR);
  const dampCoeff = Math.exp(-1 / (0.09 * SR));
  for (let mIdx = 0; mIdx < modes.length; mIdx++) {
    const md = modes[mIdx];
    const cw = Math.cos(md.w);
    const sw = Math.sin(md.w);
    let re = Math.cos(md.phi) * md.amp;
    let im = Math.sin(md.phi) * md.amp;
    const d = md.d;
    const atkSamples = Math.max(4, Math.round((0.0012 - 0.0007 * vel) * SR));
    for (let i = 0; i < n; i++) {
      const env = i < atkSamples ? i / atkSamples : 1.0;
      out[i] += im * env;
      const decay = i >= dampStart ? d * dampCoeff : d;
      const nRe = (re * cw - im * sw) * decay;
      const nIm = (re * sw + im * cw) * decay;
      re = nRe;
      im = nIm;
    }
  }

  // Broadband bronze mallet/clapper strike transient + forged clank
  const clickBp = makeBiquad('bp', cfg.clickFreq * (0.75 + 0.75 * vel), 2.4);
  const clankBp = makeBiquad('bp', clamp(f0 * 2.3, 450, 3400), 3.6);
  const clickLen = Math.min(n, Math.round(0.032 * SR));
  const clickTau = (0.0045 - 0.002 * vel) * SR;
  const clankTau = 0.014 * SR;
  for (let i = 0; i < clickLen; i++) {
    const white = rand() * 2 - 1;
    const eClick = Math.exp(-i / Math.max(12, clickTau));
    const eClank = Math.exp(-i / clankTau);
    const sigClick = stepBiquad(clickBp, white) * eClick * cfg.clickGain * (0.35 + 0.9 * vel);
    const sigClank = stepBiquad(clankBp, white) * eClank * cfg.clankGain * (0.4 + 0.8 * vel);
    out[i] += sigClick + sigClank;
  }

  // Optional internal metal clapper micro-bounce
  if (cfg.doubleHit) {
    const bounceAt = Math.round((0.015 + 0.007 * rand()) * SR);
    const bounceBp = makeBiquad('bp', 4800 * (0.7 + 0.5 * vel), 3.0);
    const bounceLen = Math.min(n - bounceAt, Math.round(0.018 * SR));
    for (let i = 0; i < bounceLen; i++) {
      const white = rand() * 2 - 1;
      const env = Math.exp(-i / (0.0032 * SR));
      out[bounceAt + i] += stepBiquad(bounceBp, white) * env * 0.24 * vel;
    }
  }

  // Subtle velocity-coupled bronze warmth & radiation shaping
  const lpCutoff = clamp(cfg.lpBase + cfg.lpSpan * vel ** 1.65 + f0 * 0.75, 520, 16000);
  const outLp = makeBiquad('lp', lpCutoff, 0.68);
  const outHp = makeBiquad('hp', 55, 0.7);
  for (let i = 0; i < n; i++) {
    let s = stepBiquad(outHp, stepBiquad(outLp, out[i]));
    s *= velAmp * cfg.outGain;
    out[i] = s;
  }

  addEarlyReflections(out, 0.16);

  // Soft ceiling + click-free fade-in/out
  const fadeIn = Math.min(n, 8);
  const fadeOut = Math.min(n, Math.round(0.03 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.78);
    if (i < fadeIn) s *= i / fadeIn;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
