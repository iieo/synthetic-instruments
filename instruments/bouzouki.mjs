import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Greek Bouzouki',
  range: [50, 91],
  presets: ['pick', 'tremolo', 'warm'],
};

const PRESETS = {
  pick:    { tremolo: false, pickClick: 0.30, bright: 1.10, pluckPos: 0.14, out: 0.60 },
  tremolo: { tremolo: true,  pickClick: 0.28, bright: 1.12, pluckPos: 0.13, out: 0.46 },
  warm:    { tremolo: false, pickClick: 0.15, bright: 0.76, pluckPos: 0.24, out: 0.64 },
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

function addEarlyReflections(buf, wet = 0.15) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0076 * SR), 0.44],
    [Math.round(0.0152 * SR), -0.35],
    [Math.round(0.0242 * SR), 0.26],
    [Math.round(0.0345 * SR), -0.18],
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

function renderStroke(dst, startIdx, nHold, f0, m, v, P, regNorm, r, ampScale) {
  const nTotal = dst.length;
  const t60Base = (2.6 * (1 - 0.58 * regNorm) + 0.45) * (0.92 + 0.16 * r());
  const relTime = 0.095;
  const pluckPos = P.pluckPos + 0.03 * r();
  const pickFc = clamp((850 + 6800 * (v ** 1.75) * P.bright), 750, 14500);
  // Metallic steel-string inharmonicity
  const B = clamp(1.1e-4 * 2 ** ((m - 50) / 18), 7e-5, 5e-4);

  // Double-course steel strings: unison pair with lively chorus beating + micro-delay between strings
  const spread = 3.2 + 2.2 * r();
  const courses = [
    { f: f0 * 2 ** (-spread * 0.5 / 1200), g: 0.55, delay: 0, tMul: 1.0 },
    { f: f0 * 2 ** (spread * 0.5 / 1200),  g: 0.48, delay: Math.round((0.0018 + 0.0022 * r()) * SR), tMul: 0.94 },
  ];
  // Lower courses on a Greek bouzouki have an octave-up companion string!
  if (m < 62) {
    courses.push({ f: f0 * 2 * 2 ** ((r() - 0.5) * 3 / 1200), g: 0.24 * (0.55 + 0.45 * v), delay: Math.round(0.0028 * SR), tMul: 0.72 });
  }

  for (let ci = 0; ci < courses.length; ci++) {
    const c = courses[ci];
    const sStart = startIdx + c.delay;
    if (sStart >= nTotal) continue;
    const maxK = ci === 2 ? 7 : 14;
    for (let k = 1; k <= maxK; k++) {
      const fk = c.f * k * Math.sqrt((1 + B * k * k) / (1 + B));
      if (fk > SR * 0.43) break;
      const comb = 0.30 + 0.70 * Math.abs(Math.sin(k * Math.PI * pluckPos));
      const pickShape = 1 / Math.sqrt(1 + (fk / pickFc) ** 2.0);
      const amp = ampScale * c.g * comb * pickShape / (k ** 0.86);
      if (amp < 0.002) continue;

      const tk = Math.max(0.03, t60Base * c.tMul / (1 + (fk / 2400) ** 1.32));
      const w = (2 * Math.PI * fk) / SR;
      const cr = Math.cos(w), si = Math.sin(w);
      const dHold = Math.exp(-6.9078 / (tk * SR));
      const dRel = Math.exp(-6.9078 / (Math.min(tk, relTime) * SR));
      const ph = r() * 0.25;
      let zr = Math.cos(ph), zi = Math.sin(ph);
      const atkN = Math.max(4, Math.round(0.001 * SR));

      for (let i = sStart; i < nTotal; i++) {
        const local = i - sStart;
        const envA = local < atkN ? (0.5 - 0.5 * Math.cos((Math.PI * local) / atkN)) : 1;
        dst[i] += amp * envA * zi;
        const d = i < nHold ? dHold : dRel;
        const nr = (zr * cr - zi * si) * d;
        zi = (zr * si + zi * cr) * d;
        zr = nr;
        if ((local & 255) === 255 && (zr * zr + zi * zi) < 1e-9) break;
      }
    }
  }

  // Crisp tortoise/celluloid plectrum click against steel courses
  const clickLen = Math.round(0.0032 * SR);
  const clickBp = makeBiquad('bp', 3600 + 2400 * v, 1.3);
  for (let i = 0; i < clickLen && startIdx + i < nTotal; i++) {
    const env = Math.sin((Math.PI * i) / clickLen) ** 2;
    dst[startIdx + i] += ampScale * P.pickClick * (v ** 1.35) * clickBp(r() * 2 - 1) * env;
  }
}

export function render({ midi = 69, velocity = 0.8, duration = 1.5, preset = 'pick', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.pick;
  const m = clamp(Number.isFinite(midi) ? midi : 69, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 50) / 41;
  const nHold = Math.round(dur * SR);
  const nTotal = nHold + Math.round(0.32 * SR);
  const sum = new Float64Array(nTotal);

  if (!P.tremolo) {
    renderStroke(sum, 0, nHold, f0, m, v, P, regNorm, r, 1.0);
  } else {
    // Classic Greek rapid plectrum tremolo (~11.5 Hz down/up)
    let t = 0;
    let idx = 0;
    while (t < dur - 0.03) {
      const g = (idx % 2 === 0 ? 0.84 : 0.66) * (0.9 + 0.2 * r());
      renderStroke(sum, Math.round(t * SR), nHold, f0, m, v, P, regNorm, r, g);
      t += (1 / 11.6) * (0.92 + 0.16 * r());
      idx++;
    }
  }

  // Deep staved teardrop-bowl body modes
  const hp = makeBiquad('hp', 95, 0.72);
  const bowlAir = makeBiquad('peak', 155, 2.8, 3.4);
  const bowlTop = makeBiquad('peak', 275, 3.2, 3.2);
  const woodMid = makeBiquad('peak', 540, 2.6, 2.4);
  const metalRing = makeBiquad('peak', 1780, 2.1, 2.6 + 1.8 * v);
  const sheen = makeBiquad('peak', 3250, 1.7, 1.8 + 1.8 * v);
  const velLp = makeBiquad('lp', clamp((1600 + 7800 * (v ** 1.65)) * P.bright, 1200, 13000), 0.72);

  const velGain = (0.022 + 0.978 * (v ** 1.50)) * P.out * (1.08 - 0.12 * regNorm);
  const raw = new Float64Array(nTotal);
  for (let i = 0; i < nTotal; i++) {
    raw[i] = velLp(sheen(metalRing(woodMid(bowlTop(bowlAir(hp(sum[i]))))))) * velGain;
  }

  const wet = addEarlyReflections(raw, 0.15);
  const fadeOut = Math.round(0.02 * SR);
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
