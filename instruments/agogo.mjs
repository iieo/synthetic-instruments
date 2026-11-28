import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Agogô Bells',
  voices: ['high', 'low', 'muteHigh', 'muteLow', 'squeeze'],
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

// Conical welded sheet-steel samba bell modes: [ratio, amp, decayScale, split]
const CONE_MODES = [
  [1.0, 1.0, 1.0, 0.0032],
  [1.86, 0.62, 0.66, 0.0054],
  [2.74, 0.48, 0.48, 0.0072],
  [3.82, 0.34, 0.34, 0.0095],
  [4.95, 0.25, 0.24, 0.011],
  [6.38, 0.18, 0.17, 0.013],
  [7.92, 0.12, 0.12, 0.015],
];

function addBellHit(out, startSample, f0, tauBase, vel, gain, rand) {
  const n = out.length;
  for (let k = 0; k < CONE_MODES.length; k++) {
    const [ratio, baseAmp, decayScale, split] = CONE_MODES[k];
    const f = f0 * ratio * (k === 0 ? 1 : 1 + (rand() - 0.5) * 0.014);
    if (f > SR * 0.43) continue;
    const velMode = k === 0 ? 1.0 : 0.16 + 0.84 * vel ** (0.55 + k * 0.34);
    const amp = baseAmp * velMode * gain * (0.92 + 0.16 * rand());
    const tau = Math.max(0.012, tauBase * decayScale * (0.9 + 0.2 * rand()));
    const pairs = [
      [f, amp * 0.65, tau, rand() * 0.35],
      [f * (1 + split * (0.7 + 0.6 * rand())), amp * 0.42, tau * 0.82, rand() * Math.PI * 2],
    ];
    for (let p = 0; p < 2; p++) {
      const w = (2 * Math.PI * pairs[p][0]) / SR;
      const cw = Math.cos(w);
      const sw = Math.sin(w);
      const d = Math.exp(-1 / (pairs[p][2] * SR));
      let re = Math.cos(pairs[p][3]) * pairs[p][1];
      let im = Math.sin(pairs[p][3]) * pairs[p][1];
      const maxLen = Math.min(n - startSample, Math.ceil(pairs[p][2] * 6.5 * SR));
      for (let i = 0; i < maxLen; i++) {
        const atk = i < 12 ? i / 12 : 1.0;
        out[startSample + i] += im * atk;
        const nRe = (re * cw - im * sw) * d;
        const nIm = (re * sw + im * cw) * d;
        re = nRe;
        im = nIm;
      }
    }
  }
}

function addStickPing(out, startSample, centerFreq, vel, gain, rand) {
  const n = out.length;
  const pingBp = makeBiquad('bp', centerFreq * (0.75 + 0.55 * vel), 3.2);
  const stickBp = makeBiquad('bp', 2300 * (0.85 + 0.35 * vel), 2.5);
  const len = Math.min(n - startSample, Math.round(0.018 * SR));
  const tauPing = (0.0028 - 0.0011 * vel) * SR;
  const tauStick = 0.0014 * SR;
  for (let i = 0; i < len; i++) {
    const w = rand() * 2 - 1;
    const pSig = stepBiquad(pingBp, w) * Math.exp(-i / Math.max(8, tauPing));
    const sSig = stepBiquad(stickBp, w) * Math.exp(-i / tauStick) * 0.7;
    out[startSample + i] += (pSig + sSig) * gain * (0.35 + 0.9 * vel);
  }
}

function addEarlyReflections(buf, wet) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0067 * SR), 0.34],
    [Math.round(0.0131 * SR), 0.25],
    [Math.round(0.0213 * SR), 0.17],
    [Math.round(0.0307 * SR), 0.11],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 5800, 0.7);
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

const VOICE_LEN = {
  high: 0.72,
  low: 0.82,
  muteHigh: 0.22,
  muteLow: 0.24,
  squeeze: 0.28,
};

export function render({ voice = 'high', velocity = 0.8, seed = 1 } = {}) {
  const vName = VOICE_LEN[voice] ? voice : 'high';
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const rand = rng(hashSeed(seed, `agogo-${vName}`));
  const velAmp = 0.03 + 0.97 * vel ** 1.55;
  const n = Math.ceil(VOICE_LEN[vName] * SR);
  const out = new Float64Array(n);

  const fHigh = 885 * (1 + (rand() - 0.5) * 0.012);
  const fLow = 658 * (1 + (rand() - 0.5) * 0.012);
  let outGain = 0.34;

  if (vName === 'high') {
    addBellHit(out, 0, fHigh, 0.26, vel, 1.0, rand);
    addStickPing(out, 0, 5600, vel, 0.78, rand);
    outGain = 0.34;
  } else if (vName === 'low') {
    addBellHit(out, 0, fLow, 0.31, vel, 1.0, rand);
    addStickPing(out, 0, 4400, vel, 0.74, rand);
    outGain = 0.33;
  } else if (vName === 'muteHigh') {
    addBellHit(out, 0, fHigh * 1.03, 0.042, vel, 0.95, rand);
    addStickPing(out, 0, 5200, vel, 0.95, rand);
    outGain = 0.44;
  } else if (vName === 'muteLow') {
    addBellHit(out, 0, fLow * 1.03, 0.048, vel, 0.95, rand);
    addStickPing(out, 0, 4100, vel, 0.92, rand);
    outGain = 0.43;
  } else {
    // squeeze: both conical rims clack together with a fast metallic double-contact
    addBellHit(out, 0, fHigh * 1.05, 0.055, vel, 0.65, rand);
    addBellHit(out, 0, fLow * 1.04, 0.062, vel, 0.68, rand);
    addStickPing(out, 0, 6200, vel, 1.05, rand);
    const secondHit = Math.round((0.008 + 0.005 * rand()) * SR);
    addBellHit(out, secondHit, fHigh * 1.08, 0.036, vel * 0.75, 0.42, rand);
    addStickPing(out, secondHit, 7400, vel * 0.8, 0.85, rand);
    outGain = 0.38;
  }

  // Velocity-coupled brightness filter + DC cleanup
  const lpCutoff = clamp(1800 + 11500 * vel ** 1.3, 1800, 15500);
  const lp = makeBiquad('lp', lpCutoff, 0.72);
  const hp = makeBiquad('hp', 140, 0.7);
  for (let i = 0; i < n; i++) {
    out[i] = stepBiquad(hp, stepBiquad(lp, out[i])) * velAmp * outGain;
  }

  addEarlyReflections(out, 0.14);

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
