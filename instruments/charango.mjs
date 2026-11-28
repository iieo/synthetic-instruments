import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Charango',
  range: [64, 96],
  presets: ['finger', 'strum', 'tremolo'],
};

const PRESETS = {
  finger:  { strokes: 'single',  nail: 0.24, octShimmer: 0.22, bright: 1.02, out: 0.68 },
  strum:   { strokes: 'strum',   nail: 0.34, octShimmer: 0.30, bright: 1.15, out: 0.56 },
  tremolo: { strokes: 'tremolo', nail: 0.28, octShimmer: 0.24, bright: 1.08, out: 0.52 },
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
    [Math.round(0.0068 * SR), 0.44],
    [Math.round(0.0132 * SR), -0.34],
    [Math.round(0.0215 * SR), 0.25],
    [Math.round(0.0305 * SR), -0.18],
  ];
  const lp = makeBiquad('lp', 3800, 0.7);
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

function synthesizePluck(dst, startIdx, nHold, f0, v, P, regNorm, r, ampScale) {
  const nTotal = dst.length;
  const t60Base = (1.65 * (1 - 0.52 * regNorm) + 0.35) * (0.92 + 0.16 * r());
  const relTime = 0.08;
  const pluckPos = 0.19 + 0.06 * r(); // Crisp off-center pluck (avoids 0.5 node)
  const pluckFc = clamp((950 + 6200 * (v ** 1.75) * P.bright), 800, 14000);

  // Paired nylon/gut course: two unison strings detuned +/-2.5c + subtle re-entrant octave shimmer
  const spread = 2.4 + 1.8 * r();
  const strings = [
    { f: f0 * 2 ** (-spread * 0.5 / 1200), g: 0.54, delay: 0, tMul: 1.0 },
    { f: f0 * 2 ** (spread * 0.5 / 1200),  g: 0.46, delay: Math.round((0.0012 + 0.002 * r()) * SR), tMul: 0.92 },
  ];
  // Re-entrant octave shimmer (octave above when pitch allows, else subtle 2nd harmonic emphasis)
  if (f0 * 2 < SR * 0.32) {
    strings.push({ f: f0 * 2 * 2 ** ((r() - 0.5) * 3 / 1200), g: P.octShimmer * (0.45 + 0.55 * v), delay: Math.round(0.0025 * SR), tMul: 0.65 });
  }

  for (let si = 0; si < strings.length; si++) {
    const st = strings[si];
    const sStart = startIdx + st.delay;
    if (sStart >= nTotal) continue;
    const maxK = si === 2 ? 6 : 11;
    for (let k = 1; k <= maxK; k++) {
      // Slight nylon/gut stiffness
      const fk = st.f * k * Math.sqrt((1 + 2.2e-5 * k * k) / (1 + 2.2e-5));
      if (fk > SR * 0.43) break;
      const comb = 0.32 + 0.68 * Math.abs(Math.sin(k * Math.PI * pluckPos));
      const felt = 1 / Math.sqrt(1 + (fk / pluckFc) ** 2.2);
      const amp = ampScale * st.g * comb * felt / (k ** 0.92);
      if (amp < 0.002) continue;

      const tk = Math.max(0.025, t60Base * st.tMul / (1 + (fk / 2100) ** 1.45));
      const w = (2 * Math.PI * fk) / SR;
      const cr = Math.cos(w), ci = Math.sin(w);
      const dHold = Math.exp(-6.9078 / (tk * SR));
      const dRel = Math.exp(-6.9078 / (Math.min(tk, relTime) * SR));
      const ph = r() * 0.3;
      let zr = Math.cos(ph), zi = Math.sin(ph);
      const atkN = Math.max(5, Math.round(0.0012 * SR));

      for (let i = sStart; i < nTotal; i++) {
        const local = i - sStart;
        const envA = local < atkN ? (0.5 - 0.5 * Math.cos((Math.PI * local) / atkN)) : 1;
        dst[i] += amp * envA * zi;
        const d = i < nHold ? dHold : dRel;
        const nr = (zr * cr - zi * ci) * d;
        zi = (zr * ci + zi * cr) * d;
        zr = nr;
        if ((local & 255) === 255 && (zr * zr + zi * zi) < 1e-9) break;
      }
    }
  }

  // Fingernail / fingertip transient click
  const clickLen = Math.round(0.0038 * SR);
  const clickBp = makeBiquad('bp', 3200 + 2200 * v, 1.2);
  for (let i = 0; i < clickLen && startIdx + i < nTotal; i++) {
    const env = Math.sin((Math.PI * i) / clickLen) ** 2;
    dst[startIdx + i] += ampScale * P.nail * (v ** 1.3) * clickBp(r() * 2 - 1) * env;
  }
}

export function render({ midi = 76, velocity = 0.8, duration = 1.5, preset = 'finger', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.finger;
  const m = clamp(Number.isFinite(midi) ? midi : 76, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 64) / 32;
  const nHold = Math.round(dur * SR);
  const nTotal = nHold + Math.round(0.28 * SR);
  const sum = new Float64Array(nTotal);

  if (P.strokes === 'single') {
    synthesizePluck(sum, 0, nHold, f0, v, P, regNorm, r, 1.0);
  } else if (P.strokes === 'strum') {
    // Rapid rasgueado micro-staggered double/triple stroke
    const offsets = [0, Math.round(0.012 * SR), Math.round(0.025 * SR)];
    const gains = [0.78, 0.56, 0.44];
    for (let s = 0; s < offsets.length; s++) {
      synthesizePluck(sum, offsets[s], nHold, f0, v * (0.9 + 0.1 * r()), P, regNorm, r, gains[s]);
    }
  } else {
    // Andean repique / tremolo (~11 Hz alternating strokes)
    let t = 0;
    let idx = 0;
    while (t < dur - 0.03) {
      const g = (idx % 2 === 0 ? 0.82 : 0.62) * (0.9 + 0.2 * r());
      synthesizePluck(sum, Math.round(t * SR), nHold, f0, v, P, regNorm, r, g);
      t += (1 / 11.2) * (0.92 + 0.16 * r());
      idx++;
    }
  }

  // Lively small armadillo/wood-box resonance (higher air & top modes than guitar)
  const hp = makeBiquad('hp', 175, 0.74);
  const air = makeBiquad('peak', 345, 3.2, 3.6);
  const top1 = makeBiquad('peak', 580, 3.6, 3.2);
  const top2 = makeBiquad('peak', 1120, 2.8, 2.8 + 1.4 * v);
  const sparkle = makeBiquad('peak', 2650, 1.8, 2.2 + 2.0 * v);
  const velLp = makeBiquad('lp', clamp((1800 + 7500 * (v ** 1.65)) * P.bright, 1300, 13000), 0.72);

  const velGain = (0.022 + 0.978 * (v ** 1.50)) * P.out * (1.12 - 0.14 * regNorm);
  const raw = new Float64Array(nTotal);
  for (let i = 0; i < nTotal; i++) {
    raw[i] = velLp(sparkle(top2(top1(air(hp(sum[i])))))) * velGain;
  }

  const wet = addEarlyReflections(raw, 0.14);
  const fadeOut = Math.round(0.018 * SR);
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
