import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Surdo',
  voices: ['open', 'muffled', 'rim', 'malletSoft', 'highOpen'],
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
    [Math.round(0.0089 * SR), 0.35],
    [Math.round(0.0173 * SR), 0.26],
    [Math.round(0.0271 * SR), 0.18],
    [Math.round(0.0389 * SR), 0.12],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 2600, 0.7);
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

// Circular membrane Bessel modal ratios (j_mn / j_01) for a large 22" surdo head
const MEMBRANE_MODES = [
  [1.0, 1.0, 1.0, 0.0045],
  [1.593, 0.44, 0.62, 0.006],
  [2.136, 0.32, 0.44, 0.0075],
  [2.295, 0.24, 0.38, 0.008],
  [2.653, 0.19, 0.28, 0.009],
  [2.917, 0.15, 0.22, 0.011],
  [3.155, 0.12, 0.18, 0.012],
  [3.6, 0.09, 0.14, 0.014],
];

const VOICES = {
  open: {
    f0: 62,
    pitchDrop: 0.28,
    dropTau: 0.048,
    tauBase: 0.46,
    lenSec: 1.05,
    beaterFreq: 210,
    beaterGain: 0.55,
    slapFreq: 1150,
    slapGain: 0.26,
    lpBase: 320,
    lpSpan: 2400,
    outGain: 0.46,
    isRim: false,
  },
  muffled: {
    f0: 76,
    pitchDrop: 0.22,
    dropTau: 0.024,
    tauBase: 0.082,
    lenSec: 0.3,
    beaterFreq: 260,
    beaterGain: 0.72,
    slapFreq: 1450,
    slapGain: 0.42,
    lpBase: 420,
    lpSpan: 2800,
    outGain: 0.58,
    isRim: false,
  },
  malletSoft: {
    f0: 56,
    pitchDrop: 0.2,
    dropTau: 0.058,
    tauBase: 0.54,
    lenSec: 1.15,
    beaterFreq: 145,
    beaterGain: 0.44,
    slapFreq: 680,
    slapGain: 0.12,
    lpBase: 220,
    lpSpan: 1500,
    outGain: 0.48,
    isRim: false,
  },
  highOpen: {
    f0: 94,
    pitchDrop: 0.26,
    dropTau: 0.038,
    tauBase: 0.34,
    lenSec: 0.82,
    beaterFreq: 310,
    beaterGain: 0.58,
    slapFreq: 1650,
    slapGain: 0.32,
    lpBase: 450,
    lpSpan: 3400,
    outGain: 0.44,
    isRim: false,
  },
  rim: {
    f0: 138,
    pitchDrop: 0.06,
    dropTau: 0.015,
    tauBase: 0.11,
    lenSec: 0.36,
    beaterFreq: 1850,
    beaterGain: 0.9,
    slapFreq: 3600,
    slapGain: 0.75,
    lpBase: 1600,
    lpSpan: 9500,
    outGain: 0.42,
    isRim: true,
  },
};

export function render({ voice = 'open', velocity = 0.8, seed = 1 } = {}) {
  const vName = VOICES[voice] ? voice : 'open';
  const cfg = VOICES[vName];
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const rand = rng(hashSeed(seed, `surdo-${vName}`));

  const velAmp = 0.03 + 0.97 * vel ** 1.35;
  const f0 = cfg.f0 * (1 + (rand() - 0.5) * 0.015);
  const n = Math.ceil(cfg.lenSec * SR);
  const out = new Float64Array(n);

  if (!cfg.isRim) {
    // Membrane fundamental + Bessel overtones with large-displacement downward pitch glide
    for (let k = 0; k < MEMBRANE_MODES.length; k++) {
      const [ratio, baseAmp, decayScale, split] = MEMBRANE_MODES[k];
      const modeF = f0 * ratio * (k === 0 ? 1 : 1 + (rand() - 0.5) * 0.015);
      const velMode = k === 0 ? 1.0 : 0.2 + 0.8 * vel ** (0.55 + k * 0.32);
      const amp = baseAmp * velMode * (0.93 + 0.14 * rand());
      const tau = Math.max(0.015, cfg.tauBase * decayScale * (0.9 + 0.2 * rand()));
      const dropAmt = cfg.pitchDrop * (0.65 + 0.55 * vel) * (k === 0 ? 1.0 : 0.72);
      const dropTau = cfg.dropTau * SR;

      const pair = [
        [modeF, amp * 0.68, tau, rand() * 0.2],
        [modeF * (1 + split * (0.7 + 0.6 * rand())), amp * 0.36, tau * 0.82, rand() * Math.PI * 2],
      ];
      for (let p = 0; p < 2; p++) {
        let ph = pair[p][3];
        const fBase = pair[p][0];
        const invTau = 1 / (pair[p][2] * SR);
        const a0 = pair[p][1];
        const atkLen = Math.round((0.004 + (vName === 'malletSoft' ? 0.005 : 0.001) - 0.002 * vel) * SR);
        for (let i = 0; i < n; i++) {
          const fInst = fBase * (1 + dropAmt * Math.exp(-i / dropTau));
          ph += (2 * Math.PI * fInst) / SR;
          const env = Math.exp(-i * invTau) * (i < atkLen ? i / atkLen : 1.0);
          out[i] += Math.sin(ph) * a0 * env;
        }
      }
    }

    // Padded mallet thump + skin slap transient
    const thumpBp = makeBiquad('bp', cfg.beaterFreq * (0.8 + 0.45 * vel), 1.4);
    const slapBp = makeBiquad('bp', cfg.slapFreq * (0.7 + 0.6 * vel), 2.0);
    const atkNoiseLen = Math.min(n, Math.round(0.036 * SR));
    for (let i = 0; i < atkNoiseLen; i++) {
      const w = rand() * 2 - 1;
      const eThump = Math.exp(-i / (0.0085 * SR));
      const eSlap = Math.exp(-i / (0.0032 * SR));
      out[i] +=
        (stepBiquad(thumpBp, w) * eThump * cfg.beaterGain + stepBiquad(slapBp, w) * eSlap * cfg.slapGain) *
        (0.35 + 0.85 * vel);
    }
  } else {
    // Metallic aluminum rim click + wooden shaft crack + sympathetic shell resonance
    const rimModes = [
      [142, 0.38, 0.14],
      [680, 0.55, 0.065],
      [1290, 0.82, 0.048],
      [2140, 0.72, 0.034],
      [3380, 0.54, 0.024],
      [4920, 0.36, 0.016],
    ];
    for (let k = 0; k < rimModes.length; k++) {
      const f = rimModes[k][0] * (1 + (rand() - 0.5) * 0.025);
      const amp = rimModes[k][1] * (k === 0 ? 1 : 0.25 + 0.75 * vel ** (0.45 + k * 0.22));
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
    const crackBp = makeBiquad('bp', 2800 * (0.7 + 0.55 * vel), 1.8);
    const lenC = Math.min(n, Math.round(0.018 * SR));
    for (let i = 0; i < lenC; i++) {
      out[i] += stepBiquad(crackBp, rand() * 2 - 1) * Math.exp(-i / (0.0024 * SR)) * 1.15 * (0.35 + 0.85 * vel);
    }
  }

  // Velocity-coupled warmth/brightness filter + sub-rumble cleanup
  const lpCutoff = clamp(cfg.lpBase + cfg.lpSpan * vel ** 1.35, 220, 14500);
  const lp = makeBiquad('lp', lpCutoff, 0.7);
  const hp = makeBiquad('hp', 28, 0.7);
  for (let i = 0; i < n; i++) {
    let s = stepBiquad(hp, stepBiquad(lp, out[i]));
    // Gentle warm membrane saturation at high velocity
    s = Math.tanh(s * (1 + 0.45 * vel * vel)) * velAmp * cfg.outGain;
    out[i] = s;
  }

  addEarlyReflections(out, 0.14);

  const fadeOut = Math.min(n, Math.round(0.03 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.8);
    if (i < 12) s *= i / 12;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
