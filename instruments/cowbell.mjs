import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Steel Cowbell',
  range: [55, 84],
  presets: ['latin', 'rock', 'muted'],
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
    [Math.round(0.0071 * SR), 0.35],
    [Math.round(0.0143 * SR), 0.26],
    [Math.round(0.0229 * SR), 0.18],
    [Math.round(0.0323 * SR), 0.11],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 5200, 0.7);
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
  latin: {
    // Classic forged steel mambo/cha-cha cowbell: signature dual-plate modes (1.0 & 1.50)
    plateRatio: 1.5,
    plateAmp: 0.78,
    tauBase: 0.19,
    lenSec: 0.56,
    clickFreq: 3800,
    clickGain: 0.75,
    drive: 0.35,
    lpBase: 1400,
    lpSpan: 11200,
    outGain: 0.31,
  },
  rock: {
    // Larger ringier rock cowbell with heavier stick shoulder clank
    plateRatio: 1.56,
    plateAmp: 0.86,
    tauBase: 0.32,
    lenSec: 0.82,
    clickFreq: 4400,
    clickGain: 0.88,
    drive: 0.6,
    lpBase: 1650,
    lpSpan: 12200,
    outGain: 0.28,
  },
  muted: {
    // Taped/damped dry cowbell
    plateRatio: 1.48,
    plateAmp: 0.72,
    tauBase: 0.062,
    lenSec: 0.26,
    clickFreq: 3200,
    clickGain: 0.85,
    drive: 0.25,
    lpBase: 1200,
    lpSpan: 8500,
    outGain: 0.38,
  },
};

export function render({ midi = 70, velocity = 0.8, duration = 0.9, seed = 1, preset = 'latin' } = {}) {
  const pName = PRESETS[preset] ? preset : 'latin';
  const cfg = PRESETS[pName];
  const m = clamp(Number.isFinite(midi) ? midi : 70, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 0.9, 0.08, 5.0);
  const rand = rng(hashSeed(seed, Math.round(m * 10), pName.charCodeAt(0)));

  const f0 = midiToHz(m) * 2 ** (((rand() - 0.5) * 2.4) / 1200);
  const velAmp = 0.03 + 0.97 * vel ** 1.55;
  const pitchDecay = clamp((520 / f0) ** 0.32, 0.55, 1.45);
  const tauBase = cfg.tauBase * pitchDecay;
  const lenSec = Math.min(Math.max(0.22, dur), cfg.lenSec * pitchDecay);
  const n = Math.ceil(lenSec * SR);
  const out = new Float64Array(n);

  // Dual-plate primary modes + welded sheet-steel overtone cluster
  const modes = [
    [1.0, 1.0, 1.0, 0.0038],
    [cfg.plateRatio, cfg.plateAmp, 0.84, 0.0052],
    [2.28, 0.42, 0.56, 0.0075],
    [3.16, 0.34, 0.42, 0.0095],
    [4.24, 0.26, 0.3, 0.012],
    [5.55, 0.19, 0.22, 0.014],
    [7.08, 0.13, 0.15, 0.016],
  ];

  for (let k = 0; k < modes.length; k++) {
    const [ratio, baseAmp, decayScale, split] = modes[k];
    const f = f0 * ratio * (k === 0 ? 1 : 1 + (rand() - 0.5) * 0.014);
    if (f > SR * 0.43) continue;
    const velMode = k === 0 ? 1.0 : k === 1 ? 0.38 + 0.62 * vel ** 1.1 : 0.07 + 0.93 * vel ** (0.95 + k * 0.4);
    const amp = baseAmp * velMode * (0.93 + 0.14 * rand());
    const tau = Math.max(0.012, tauBase * decayScale * (0.9 + 0.2 * rand()));

    const pair = [
      [f, amp * 0.68, tau, rand() * 0.3],
      [f * (1 + split * (0.7 + 0.6 * rand())), amp * 0.38, tau * 0.82, rand() * Math.PI * 2],
    ];
    for (let p = 0; p < 2; p++) {
      const w = (2 * Math.PI * pair[p][0]) / SR;
      const cw = Math.cos(w);
      const sw = Math.sin(w);
      const d = Math.exp(-1 / (pair[p][2] * SR));
      let re = Math.cos(pair[p][3]) * pair[p][1];
      let im = Math.sin(pair[p][3]) * pair[p][1];
      for (let i = 0; i < n; i++) {
        const atk = i < 8 ? i / 8 : 1.0;
        out[i] += im * atk;
        const nRe = (re * cw - im * sw) * d;
        const nIm = (re * sw + im * cw) * d;
        re = nRe;
        im = nIm;
      }
    }
  }

  // Bright wooden stick-on-steel click + metallic clang burst
  const clickBp = makeBiquad('bp', cfg.clickFreq * (0.72 + 0.65 * vel), 2.5);
  const clangBp = makeBiquad('bp', clamp(f0 * 3.2, 1200, 6800), 3.4);
  const clickLen = Math.min(n, Math.round(0.022 * SR));
  const clickTau = (0.0026 - 0.001 * vel) * SR;
  for (let i = 0; i < clickLen; i++) {
    const w = rand() * 2 - 1;
    const e1 = Math.exp(-i / Math.max(8, clickTau));
    const e2 = Math.exp(-i / (0.0075 * SR));
    out[i] += (stepBiquad(clickBp, w) * e1 * cfg.clickGain + stepBiquad(clangBp, w) * e2 * 0.42) * (0.3 + 0.9 * vel);
  }

  // Subtle steel nonlinear shimmer at high velocity + velocity brightness LP
  const lpCutoff = clamp(cfg.lpBase * 0.45 + cfg.lpSpan * vel ** 1.7 + f0 * 0.5, 650, 15800);
  const lp = makeBiquad('lp', lpCutoff, 0.72);
  const hp = makeBiquad('hp', 120, 0.7);
  const driveAmt = 1 + cfg.drive * vel * vel;
  for (let i = 0; i < n; i++) {
    let s = Math.tanh(out[i] * driveAmt) / Math.tanh(driveAmt);
    s = stepBiquad(hp, stepBiquad(lp, s)) * velAmp * cfg.outGain;
    out[i] = s;
  }

  addEarlyReflections(out, 0.15);

  const fadeOut = Math.min(n, Math.round(0.024 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.78);
    if (i < 6) s *= i / 6;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
