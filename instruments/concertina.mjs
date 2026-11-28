import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Concertina',
  range: [48, 88],
  presets: ['english', 'anglo', 'soft'],
};

const PRESETS = {
  english: { detune: 2.8, bright: 1.05, click: 0.16, shake: 0.08, out: 0.15 },
  anglo:   { detune: 5.4, bright: 1.22, click: 0.24, shake: 0.12, out: 0.14 },
  soft:    { detune: 1.8, bright: 0.76, click: 0.09, shake: 0.05, out: 0.17 },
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
    [Math.round(0.0074 * SR), 0.44],
    [Math.round(0.0142 * SR), -0.34],
    [Math.round(0.0226 * SR), 0.25],
    [Math.round(0.0315 * SR), -0.18],
  ];
  const lp = makeBiquad('lp', 3400, 0.7);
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

export function render({ midi = 68, velocity = 0.8, duration = 1.5, preset = 'english', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.english;
  const m = clamp(Number.isFinite(midi) ? midi : 68, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 48) / 40;
  const nHold = Math.round(dur * SR);
  const nRel = Math.round(0.065 * SR);
  const nTotal = nHold + nRel + Math.round(0.04 * SR);

  // Dual steel reeds slightly detuned symmetrically around f0
  const halfDet = P.detune * (0.85 + 0.3 * r()) * 0.5;
  const reeds = [
    { ratio: 2 ** (-halfDet / 1200), phase: r() * 0.5, gain: 0.54 },
    { ratio: 2 ** (halfDet / 1200),  phase: r() * 2 * Math.PI, gain: 0.46 },
  ];

  // Bright, crisp steel free-reed harmonic profile
  const maxH = 16;
  const hWeights = new Float64Array(maxH);
  for (let k = 1; k <= maxH; k++) {
    if (f0 * k > SR * 0.43) break;
    const tilt = 1.04 - 0.44 * v;
    const oddEven = k % 2 === 1 ? 1.05 : 0.92;
    hWeights[k - 1] = oddEven / (k ** tilt);
  }

  // Woody hexagonal bellows chamber resonances
  const hp = makeBiquad('hp', 110, 0.72);
  const box1 = makeBiquad('peak', 470 * (0.95 + 0.1 * r()), 2.0, 2.8);
  const box2 = makeBiquad('peak', 1240 * (0.95 + 0.1 * r()), 2.2, 3.4 + 1.2 * v);
  const grille = makeBiquad('peak', 2650, 1.8, 2.4 + 1.8 * v);
  const velLp = makeBiquad('lp', clamp((1500 + 5600 * (v ** 1.65)) * P.bright * (0.85 + 0.3 * regNorm), 1100, 11500), 0.72);
  const valveBp = makeBiquad('bp', 1850 + 600 * r(), 1.3);
  const airBp = makeBiquad('bp', 4200, 0.9);

  const atkTime = 0.026 - 0.013 * v;
  const valveLen = Math.round(0.007 * SR);
  const shakeRate = 4.6 + 0.9 * r();
  const shakePh = r() * 2 * Math.PI;
  let drift = 0;

  const velGain = (0.022 + 0.978 * (v ** 1.52)) * P.out;
  const raw = new Float64Array(nTotal);

  for (let i = 0; i < nTotal; i++) {
    const t = i / SR;

    // Crisp pallet opening + steady bellows sustain + quick pallet close
    let env = 1.0;
    if (t < atkTime) {
      const u = t / atkTime;
      env = 0.30 * Math.min(1, t / 0.004) + 0.70 * (0.5 - 0.5 * Math.cos(Math.PI * u));
    } else if (i >= nHold) {
      const u = clamp((i - nHold) / nRel, 0, 1);
      env = 0.5 + 0.5 * Math.cos(Math.PI * u);
    }

    // Subtle bellows pressure drift & gentle bellows shake
    drift = 0.9993 * drift + 0.0007 * (r() * 2 - 1);
    const shake = Math.sin(2 * Math.PI * shakeRate * t + shakePh);
    const bellowsMod = 1 + P.shake * Math.min(1, t / 0.15) * shake + 0.08 * drift;
    const pitchDrift = 2 ** ((1.8 * shake * Math.min(1, t / 0.15) + 10 * drift) / 1200);

    let sig = 0;
    for (let ri = 0; ri < reeds.length; ri++) {
      const rd = reeds[ri];
      const instF = f0 * rd.ratio * pitchDrift;
      rd.phase += (2 * Math.PI * instF) / SR;
      if (rd.phase > 2 * Math.PI) rd.phase -= 2 * Math.PI;
      const c1 = Math.cos(rd.phase);
      const s1 = Math.sin(rd.phase);
      let ck = c1, sk = s1;
      let rs = 0;
      for (let k = 0; k < maxH; k++) {
        const w = hWeights[k];
        if (w > 0) rs += w * sk;
        const nck = ck * c1 - sk * s1;
        sk = sk * c1 + ck * s1;
        ck = nck;
      }
      sig += rd.gain * rs;
    }

    // Crisp button-valve mechanical click & subtle bellows air hiss
    const wn = r() * 2 - 1;
    let extra = 0.018 * env * airBp(wn);
    if (i < valveLen) {
      const cEnv = Math.sin((Math.PI * i) / valveLen) ** 2;
      extra += P.click * (0.4 + 0.7 * v) * valveBp(wn) * cEnv;
    }

    const outS = velLp(grille(box2(box1(hp(Math.tanh(sig * (0.9 + 0.45 * v)) * env * bellowsMod + extra)))));
    raw[i] = outS * velGain;
  }

  const wet = addEarlyReflections(raw, 0.14);
  const fadeOut = Math.round(0.014 * SR);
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
