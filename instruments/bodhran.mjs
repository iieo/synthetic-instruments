import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Bodhrán',
  voices: ['open', 'bass', 'bendUp', 'tipperRoll', 'rim'],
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
    [Math.round(0.0079 * SR), 0.35],
    [Math.round(0.0159 * SR), 0.26],
    [Math.round(0.0253 * SR), 0.18],
    [Math.round(0.0367 * SR), 0.12],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 3400, 0.7);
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

// Goatskin frame drum Bessel membrane ratios
const SKIN_MODES = [
  [1.0, 1.0, 1.0, 0.0045],
  [1.593, 0.48, 0.62, 0.0065],
  [2.136, 0.34, 0.44, 0.008],
  [2.295, 0.24, 0.36, 0.009],
  [2.653, 0.18, 0.26, 0.011],
  [2.917, 0.13, 0.2, 0.013],
  [3.55, 0.09, 0.15, 0.015],
];

function addTipperStroke(out, startSample, fStart, fEnd, bendTau, tauBase, vel, gain, rand) {
  const n = out.length;
  const maxLen = Math.min(n - startSample, Math.ceil(tauBase * 5.8 * SR));
  const dropTau = 0.028 * SR;
  const bendTauS = Math.max(1, bendTau * SR);

  for (let k = 0; k < SKIN_MODES.length; k++) {
    const [ratio, baseAmp, decayScale, split] = SKIN_MODES[k];
    const jitter = k === 0 ? 1 : 1 + (rand() - 0.5) * 0.016;
    const velMode = k === 0 ? 1.0 : 0.18 + 0.82 * vel ** (0.55 + k * 0.32);
    const amp = baseAmp * velMode * gain * (0.93 + 0.14 * rand());
    const tau = Math.max(0.014, tauBase * decayScale * (0.9 + 0.2 * rand()));

    const pair = [
      [ratio * jitter, amp * 0.67, tau, rand() * 0.25],
      [ratio * jitter * (1 + split * (0.7 + 0.6 * rand())), amp * 0.37, tau * 0.82, rand() * Math.PI * 2],
    ];
    for (let p = 0; p < 2; p++) {
      let ph = pair[p][3];
      const rMode = pair[p][0];
      const invTau = 1 / (pair[p][2] * SR);
      const a0 = pair[p][1];
      for (let i = 0; i < maxLen; i++) {
        // Back-hand pressure pitch bend + impact tension drop
        const fHand = fStart + (fEnd - fStart) * (1 - Math.exp(-i / bendTauS));
        const impactDrop = 1 + 0.16 * vel * Math.exp(-i / dropTau);
        const fInst = fHand * rMode * impactDrop;
        ph += (2 * Math.PI * fInst) / SR;
        const env = Math.exp(-i * invTau) * (i < 16 ? i / 16 : 1.0);
        out[startSample + i] += Math.sin(ph) * a0 * env;
      }
    }
  }

  // Wooden tipper-on-goatskin strike transient
  const skinBp = makeBiquad('bp', 950 + 1150 * vel, 2.0);
  const woodBp = makeBiquad('bp', 2400 + 1200 * vel, 2.6);
  const tLen = Math.min(n - startSample, Math.round(0.024 * SR));
  for (let i = 0; i < tLen; i++) {
    const w = rand() * 2 - 1;
    const e1 = Math.exp(-i / (0.0045 * SR));
    const e2 = Math.exp(-i / (0.0018 * SR));
    out[startSample + i] +=
      (stepBiquad(skinBp, w) * e1 * 0.56 + stepBiquad(woodBp, w) * e2 * 0.38) * gain * (0.32 + 0.88 * vel);
  }
}

const VOICE_LEN = {
  open: 0.72,
  bass: 0.9,
  bendUp: 0.82,
  tipperRoll: 0.76,
  rim: 0.28,
};

export function render({ voice = 'open', velocity = 0.8, seed = 1 } = {}) {
  const vName = VOICE_LEN[voice] ? voice : 'open';
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const rand = rng(hashSeed(seed, `bodhran-${vName}`));
  const velAmp = 0.03 + 0.97 * vel ** 1.42;
  const n = Math.ceil(VOICE_LEN[vName] * SR);
  const out = new Float64Array(n);

  let outGain = 0.42;
  let lpBase = 480;
  let lpSpan = 4200;

  if (vName === 'open') {
    const f0 = 110 * (1 + (rand() - 0.5) * 0.015);
    addTipperStroke(out, 0, f0, f0 * 1.04, 0.14, 0.24, vel, 1.0, rand);
    outGain = 0.42;
  } else if (vName === 'bass') {
    const f0 = 76 * (1 + (rand() - 0.5) * 0.015);
    addTipperStroke(out, 0, f0, f0 * 0.98, 0.22, 0.36, vel, 1.05, rand);
    lpBase = 320;
    lpSpan = 2800;
    outGain = 0.43;
  } else if (vName === 'bendUp') {
    // Signature back-hand skin tension upward pitch bend (~+5.5 semitones)
    const fStart = 88 * (1 + (rand() - 0.5) * 0.015);
    const fEnd = fStart * 2 ** (5.6 / 12);
    addTipperStroke(out, 0, fStart, fEnd, 0.14, 0.29, vel, 1.0, rand);
    lpBase = 520;
    lpSpan = 4800;
    outGain = 0.42;
  } else if (vName === 'tipperRoll') {
    // Classic Irish 4-stroke alternating down-up-down-up tipper flourish
    const stepS = 0.044 - 0.006 * vel;
    const strokes = [
      { t: 0, f: 112, v: 0.72, g: 0.72, tau: 0.11 },
      { t: stepS * (0.95 + 0.1 * rand()), f: 126, v: 0.64, g: 0.66, tau: 0.1 },
      { t: stepS * 2.0 * (0.95 + 0.1 * rand()), f: 118, v: 0.78, g: 0.76, tau: 0.12 },
      { t: stepS * 3.05 * (0.95 + 0.1 * rand()), f: 102, v: 1.0, g: 1.0, tau: 0.24 },
    ];
    for (let s = 0; s < strokes.length; s++) {
      const st = strokes[s];
      addTipperStroke(out, Math.round(st.t * SR), st.f, st.f * 1.05, 0.08, st.tau, vel * st.v, st.g, rand);
    }
    outGain = 0.38;
  } else {
    // Crisp wooden tipper click on steam-bent ash frame rim + subtle skin hum
    addTipperStroke(out, 0, 118, 120, 0.1, 0.08, vel * 0.5, 0.2, rand);
    const rimModes = [
      [540, 0.45, 0.045],
      [980, 0.85, 0.036],
      [1620, 0.72, 0.028],
      [2540, 0.56, 0.02],
      [3780, 0.36, 0.014],
    ];
    for (let k = 0; k < rimModes.length; k++) {
      const f = rimModes[k][0] * (1 + (rand() - 0.5) * 0.02);
      const amp = rimModes[k][1] * (0.2 + 0.8 * vel ** (0.5 + k * 0.24));
      const tau = rimModes[k][2] * (0.9 + 0.2 * rand());
      const w = (2 * Math.PI * f) / SR;
      const cw = Math.cos(w);
      const sw = Math.sin(w);
      const d = Math.exp(-1 / (tau * SR));
      let re = amp;
      let im = 0;
      for (let i = 0; i < n; i++) {
        out[i] += im * (i < 5 ? i / 5 : 1);
        const nRe = (re * cw - im * sw) * d;
        const nIm = (re * sw + im * cw) * d;
        re = nRe;
        im = nIm;
      }
    }
    const clickBp = makeBiquad('bp', 2600 + 1600 * vel, 2.2);
    const lenC = Math.min(n, Math.round(0.014 * SR));
    for (let i = 0; i < lenC; i++) {
      out[i] += stepBiquad(clickBp, rand() * 2 - 1) * Math.exp(-i / (0.0018 * SR)) * 0.95 * (0.35 + 0.85 * vel);
    }
    lpBase = 1500;
    lpSpan = 9200;
    outGain = 0.46;
  }

  const lpCutoff = clamp(lpBase + lpSpan * vel ** 1.35, 320, 14500);
  const lp = makeBiquad('lp', lpCutoff, 0.7);
  const hp = makeBiquad('hp', 38, 0.7);
  for (let i = 0; i < n; i++) {
    let s = stepBiquad(hp, stepBiquad(lp, out[i]));
    s = Math.tanh(s * (1 + 0.35 * vel * vel)) * velAmp * outGain;
    out[i] = s;
  }

  addEarlyReflections(out, 0.16);

  const fadeOut = Math.min(n, Math.round(0.028 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.78);
    if (i < 10) s *= i / 10;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
