import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Electric Grand CP-80',
  range: [28, 103],
  presets: ['clean', 'chorus', 'bright'],
};

const PRESETS = {
  clean:  { chorusMix: 0.0,  bright: 1.0,  piezoGain: 3.2, out: 0.44 },
  chorus: { chorusMix: 0.46, bright: 0.96, piezoGain: 3.0, out: 0.42 },
  bright: { chorusMix: 0.08, bright: 1.32, piezoGain: 5.0, out: 0.40 },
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
  } else if (type === 'hshelf') {
    const sq = 2 * Math.sqrt(A) * alpha;
    b0 = A * ((A + 1) + (A - 1) * cw + sq);
    b1 = -2 * A * ((A - 1) + (A + 1) * cw);
    b2 = A * ((A + 1) + (A - 1) * cw - sq);
    a0 = (A + 1) - (A - 1) * cw + sq;
    a1 = 2 * ((A - 1) - (A + 1) * cw);
    a2 = (A + 1) - (A - 1) * cw - sq;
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
    [Math.round(0.0072 * SR), 0.44],
    [Math.round(0.0141 * SR), -0.35],
    [Math.round(0.0228 * SR), 0.27],
    [Math.round(0.0325 * SR), -0.19],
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

export function render({ midi = 60, velocity = 0.8, duration = 1.5, preset = 'clean', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.clean;
  const m = clamp(Number.isFinite(midi) ? midi : 60, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 28) / 75;

  // Short-scale CP-80 strings have noticeably higher inharmonicity B than a full grand,
  // normalized at m=1 so the fundamental stays dead-on tuned to f0.
  const B = clamp(1.6e-4 * 2 ** ((m - 48) / 15), 8e-5, 2.2e-3);
  const t60Base = (4.6 * (1 - 0.74 * regNorm) + 0.55) * (0.93 + 0.14 * r());
  const relTime = 0.075 + 0.06 * (1 - regNorm);
  const nHold = Math.round(dur * SR);
  const nTotal = nHold + Math.round((relTime * 2.5 + 0.12) * SR);

  // Dual (bass/low-mid) or trichord (mid/treble) detuned strings for rich CP-80 beating
  const detunes = m < 45
    ? [-1.6 - 0.8 * r(), 1.6 + 0.8 * r()]
    : [-2.4 - 1.2 * r(), 0.0, 2.6 + 1.2 * r()];
  const strikePos = 0.12 + 0.04 * regNorm; // Hammer strikes near 1/8 of string length

  // Velocity controls hammer contact cutoff (brighter & punchier when played hard)
  const hammerFc = clamp((420 + 4800 * (v ** 1.85) * P.bright) * (0.7 + 0.75 * regNorm), 400, 12500);
  const maxPartials = m < 45 ? 18 : m < 72 ? 14 : 9;

  // Build modal oscillator bank across the detuned strings
  const oscs = [];
  for (let sIdx = 0; sIdx < detunes.length; sIdx++) {
    const fStr = f0 * 2 ** (detunes[sIdx] / 1200);
    const strGain = (1 / detunes.length) * (0.92 + 0.16 * r());
    for (let k = 1; k <= maxPartials; k++) {
      // Exact fundamental tuning: normalize stiff ratio by sqrt(1 + B)
      const fk = fStr * k * Math.sqrt((1 + B * k * k) / (1 + B));
      if (fk > SR * 0.42) break;
      const comb = Math.abs(Math.sin(k * Math.PI * strikePos));
      const felt = 1 / Math.sqrt(1 + (fk / hammerFc) ** 2.4);
      // Piezo bridge pickup senses bridge force -> emphasizes mids/upper partials relative to acoustic soundboard
      const piezoSlope = (0.75 + 0.35 * Math.min(2.2, fk / 600)) / (k ** 0.78);
      const amp = strGain * (0.35 + 0.65 * comb) * felt * piezoSlope;
      if (amp < 0.002) continue;

      // Prompt/aftersound character: upper partials decay faster, slight variation per string
      const tk = Math.max(0.03, (t60Base * (0.92 + 0.16 * r())) / (1 + (fk / 1900) ** 1.35));
      const w = (2 * Math.PI * fk) / SR;
      const ph = r() * 0.25;
      oscs.push({
        cr: Math.cos(w),
        ci: Math.sin(w),
        zr: Math.cos(ph),
        zi: Math.sin(ph),
        dHold: Math.exp(-6.9078 / (tk * SR)),
        dRel: Math.exp(-6.9078 / (Math.min(tk, relTime) * SR)),
        amp,
      });
    }
  }

  // Hammer felt & bridge knock transient
  const knockBp = makeBiquad('bp', 750 + 1800 * v + 600 * regNorm, 1.0);
  const knockLen = Math.round((0.006 + 0.004 * (1 - v)) * SR);
  const atkSamples = Math.max(6, Math.round((0.0018 - 0.001 * v) * SR));

  // Piezo bridge preamp EQ
  const hp = makeBiquad('hp', 58, 0.7);
  const midBite = makeBiquad('peak', 1350 + 450 * regNorm, 1.05, P.piezoGain + 1.8 * v);
  const presShelf = makeBiquad('hshelf', 2800, 0.7, (P.bright - 1) * 8 + 1.5 * v);
  const velLp = makeBiquad('lp', clamp(1600 + 6800 * (v ** 1.65) * P.bright, 1100, 12000), 0.72);

  // Nonlinear velocity curve (~11 dB between v=0.35 and 0.85)
  const velGain = (0.02 + 0.98 * (v ** 1.48)) * P.out * (1.28 - 0.18 * regNorm);

  const dry = new Float64Array(nTotal);
  for (let i = 0; i < nTotal; i++) {
    const held = i < nHold;
    let sig = 0;
    for (let k = 0; k < oscs.length; k++) {
      const o = oscs[k];
      sig += o.amp * o.zi;
      const d = held ? o.dHold : o.dRel;
      const nr = (o.zr * o.cr - o.zi * o.ci) * d;
      o.zi = (o.zr * o.ci + o.zi * o.cr) * d;
      o.zr = nr;
    }

    if (i < atkSamples) {
      sig *= 0.5 - 0.5 * Math.cos((Math.PI * i) / atkSamples);
    }

    if (i < knockLen) {
      const env = Math.sin((Math.PI * i) / knockLen) ** 2;
      sig += 0.24 * (v ** 1.45) * knockBp(r() * 2 - 1) * env;
    }

    sig = velLp(presShelf(midBite(hp(sig))));
    dry[i] = sig * velGain;
  }

  // Optional BBD chorus (classic CP-80 + CE-1 sound)
  let proc = dry;
  if (P.chorusMix > 0) {
    const maxDel = Math.round(0.024 * SR);
    const dBuf = new Float64Array(maxDel);
    const bbdLp = makeBiquad('lp', 4200, 0.7);
    const ph1 = r() * 2 * Math.PI;
    const ph2 = r() * 2 * Math.PI;
    const out = new Float64Array(nTotal);
    let wr = 0;
    for (let i = 0; i < nTotal; i++) {
      const x = dry[i];
      dBuf[wr] = x;
      const t = i / SR;
      const del1 = (0.0078 + 0.0024 * Math.sin(2 * Math.PI * 0.57 * t + ph1)) * SR;
      const del2 = (0.0112 + 0.0021 * Math.sin(2 * Math.PI * 0.89 * t + ph2)) * SR;
      const rd1 = (wr - del1 + maxDel) % maxDel;
      const i1 = Math.floor(rd1);
      const f1 = rd1 - i1;
      const s1 = dBuf[i1] * (1 - f1) + dBuf[(i1 + 1) % maxDel] * f1;

      const rd2 = (wr - del2 + maxDel) % maxDel;
      const i2 = Math.floor(rd2);
      const f2 = rd2 - i2;
      const s2 = dBuf[i2] * (1 - f2) + dBuf[(i2 + 1) % maxDel] * f2;

      const wetC = bbdLp(0.55 * s1 + 0.45 * s2);
      out[i] = x * (1 - 0.35 * P.chorusMix) + wetC * P.chorusMix;
      wr = (wr + 1) % maxDel;
    }
    proc = out;
  }

  const finalBuf = addEarlyReflections(proc, 0.14);
  const fadeOut = Math.round(0.02 * SR);
  for (let i = 0; i < nTotal; i++) {
    let s = finalBuf[i];
    if (i >= nTotal - fadeOut) {
      const u = (nTotal - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    finalBuf[i] = softCeiling(s);
  }
  finalBuf[0] = 0;
  return finalBuf;
}
