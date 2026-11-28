import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Timbales',
  voices: ['highOpen', 'lowOpen', 'rimshot', 'cascara', 'muffled'],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashSeed(seed, tag) {
  let h = (Math.floor(seed) ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < tag.length; i++) {
    h = Math.imul(h ^ tag.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h || 1;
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
    [Math.round(0.0067 * SR), 0.35],
    [Math.round(0.0139 * SR), 0.26],
    [Math.round(0.0221 * SR), 0.18],
    [Math.round(0.0319 * SR), 0.11],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 5600, 0.7);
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

const HEAD_MODES = [
  [1.0, 1.0, 1.0, 0.004],
  [1.593, 0.56, 0.68, 0.006],
  [2.136, 0.42, 0.5, 0.0075],
  [2.295, 0.3, 0.42, 0.0085],
  [2.653, 0.24, 0.32, 0.01],
  [2.917, 0.18, 0.25, 0.012],
  [3.5, 0.14, 0.19, 0.014],
];

// Shallow thin-walled brass shell cylinder modes
const BRASS_SHELL = [
  [685, 0.55, 0.095],
  [1140, 0.76, 0.075],
  [1725, 0.68, 0.058],
  [2480, 0.58, 0.044],
  [3360, 0.46, 0.032],
  [4620, 0.34, 0.022],
  [6150, 0.24, 0.015],
];

function addHead(out, f0, tauBase, dropAmt, vel, gain, rand) {
  const n = out.length;
  const dropTau = 0.02 * SR;
  for (let k = 0; k < HEAD_MODES.length; k++) {
    const [ratio, baseAmp, decayScale, split] = HEAD_MODES[k];
    const f = f0 * ratio * (k === 0 ? 1 : 1 + (rand() - 0.5) * 0.014);
    if (f > SR * 0.42) continue;
    const velMode = k === 0 ? 1.0 : 0.18 + 0.82 * vel ** (0.55 + k * 0.3);
    const amp = baseAmp * velMode * gain * (0.93 + 0.14 * rand());
    const tau = Math.max(0.012, tauBase * decayScale * (0.9 + 0.2 * rand()));
    const pair = [
      [f, amp * 0.66, tau, rand() * 0.3],
      [f * (1 + split * (0.7 + 0.6 * rand())), amp * 0.38, tau * 0.82, rand() * Math.PI * 2],
    ];
    for (let p = 0; p < 2; p++) {
      let ph = pair[p][3];
      const fBase = pair[p][0];
      const invTau = 1 / (pair[p][2] * SR);
      const a0 = pair[p][1];
      for (let i = 0; i < n; i++) {
        const fInst = fBase * (1 + dropAmt * Math.exp(-i / dropTau));
        ph += (2 * Math.PI * fInst) / SR;
        const env = Math.exp(-i * invTau) * (i < 8 ? i / 8 : 1.0);
        out[i] += Math.sin(ph) * a0 * env;
      }
    }
  }
}

function addBrassShell(out, pitchMult, tauMult, vel, gain, rand) {
  const n = out.length;
  for (let k = 0; k < BRASS_SHELL.length; k++) {
    const f = BRASS_SHELL[k][0] * pitchMult * (1 + (rand() - 0.5) * 0.02);
    if (f > SR * 0.43) continue;
    const amp = BRASS_SHELL[k][1] * gain * (0.2 + 0.8 * vel ** (0.45 + k * 0.22));
    const tau = Math.max(0.01, BRASS_SHELL[k][2] * tauMult * (0.9 + 0.2 * rand()));
    const w = (2 * Math.PI * f) / SR;
    const cw = Math.cos(w);
    const sw = Math.sin(w);
    const d = Math.exp(-1 / (tau * SR));
    let re = amp * Math.cos(rand() * 0.4);
    let im = amp * Math.sin(rand() * 0.4);
    for (let i = 0; i < n; i++) {
      out[i] += im * (i < 6 ? i / 6 : 1);
      const nRe = (re * cw - im * sw) * d;
      const nIm = (re * sw + im * cw) * d;
      re = nRe;
      im = nIm;
    }
  }
}

const VOICE_LEN = {
  highOpen: 0.66,
  lowOpen: 0.76,
  rimshot: 0.62,
  cascara: 0.3,
  muffled: 0.24,
};

export function render({ voice = 'highOpen', velocity = 0.8, seed = 1 } = {}) {
  const vName = VOICE_LEN[voice] ? voice : 'highOpen';
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const rand = rng(hashSeed(seed, `timbales-${vName}`));
  const velAmp = 0.03 + 0.97 * vel ** 1.35;
  const n = Math.ceil(VOICE_LEN[vName] * SR);
  const out = new Float64Array(n);

  let outGain = 0.34;
  let lpBase = 1500;
  let lpSpan = 11500;

  if (vName === 'highOpen') {
    addHead(out, 286, 0.22, 0.14 * vel, vel, 1.0, rand);
    addBrassShell(out, 1.08, 1.25, vel, 0.28, rand);
    outGain = 0.34;
  } else if (vName === 'lowOpen') {
    addHead(out, 214, 0.27, 0.16 * vel, vel, 1.0, rand);
    addBrassShell(out, 0.92, 1.35, vel, 0.3, rand);
    outGain = 0.33;
  } else if (vName === 'rimshot') {
    addHead(out, 298, 0.2, 0.18 * vel, vel, 0.85, rand);
    addBrassShell(out, 1.15, 1.4, vel, 0.62, rand);
    // Explosive stick-on-rim crack
    const crackBp = makeBiquad('bp', 3400 * (0.7 + 0.6 * vel), 1.9);
    const lenC = Math.min(n, Math.round(0.024 * SR));
    for (let i = 0; i < lenC; i++) {
      out[i] += stepBiquad(crackBp, rand() * 2 - 1) * Math.exp(-i / (0.0032 * SR)) * 1.45 * (0.35 + 0.9 * vel);
    }
    outGain = 0.3;
  } else if (vName === 'cascara') {
    // Classic Latin stick-on-brass-shell pattern hit (no direct head hit, subtle sympathetic head hum)
    addHead(out, 240, 0.09, 0.02, vel, 0.14, rand);
    addBrassShell(out, 1.0, 0.92, vel, 0.95, rand);
    const stickBp = makeBiquad('bp', 4200 * (0.72 + 0.55 * vel), 2.4);
    const lenS = Math.min(n, Math.round(0.015 * SR));
    for (let i = 0; i < lenS; i++) {
      out[i] += stepBiquad(stickBp, rand() * 2 - 1) * Math.exp(-i / (0.0018 * SR)) * 1.25 * (0.35 + 0.9 * vel);
    }
    lpBase = 2100;
    lpSpan = 12500;
    outGain = 0.36;
  } else {
    // muffled
    addHead(out, 265, 0.048, 0.1 * vel, vel, 0.95, rand);
    addBrassShell(out, 1.0, 0.42, vel, 0.24, rand);
    lpBase = 1100;
    lpSpan = 7600;
    outGain = 0.44;
  }

  // Stick tip transient for open/muffled head hits
  if (vName === 'highOpen' || vName === 'lowOpen' || vName === 'muffled') {
    const tipBp = makeBiquad('bp', 2800 * (0.72 + 0.6 * vel), 2.2);
    const lenT = Math.min(n, Math.round(0.016 * SR));
    for (let i = 0; i < lenT; i++) {
      out[i] += stepBiquad(tipBp, rand() * 2 - 1) * Math.exp(-i / (0.0022 * SR)) * 0.72 * (0.3 + 0.9 * vel);
    }
  }

  const lpCutoff = clamp(lpBase + lpSpan * vel ** 1.35, 1100, 15500);
  const lp = makeBiquad('lp', lpCutoff, 0.72);
  const hp = makeBiquad('hp', 95, 0.7);
  for (let i = 0; i < n; i++) {
    let s = stepBiquad(hp, stepBiquad(lp, out[i]));
    s = Math.tanh(s * (1 + 0.38 * vel * vel)) * velAmp * outGain;
    out[i] = s;
  }

  addEarlyReflections(out, 0.15);

  const fadeOut = Math.min(n, Math.round(0.025 * SR));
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
