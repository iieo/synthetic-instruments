import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Dobro Resonator',
  range: [40, 84],
  presets: ['finger', 'slide', 'pick'],
};

const PRESETS = {
  finger: { slide: false, pickClick: 0.22, coneMix: 1.05, bright: 1.08, pluckPos: 0.18, out: 0.42 },
  slide:  { slide: true,  pickClick: 0.16, coneMix: 1.18, bright: 1.12, pluckPos: 0.22, out: 0.40 },
  pick:   { slide: false, pickClick: 0.36, coneMix: 1.15, bright: 1.28, pluckPos: 0.11, out: 0.38 },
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
    [Math.round(0.0080 * SR), 0.45],
    [Math.round(0.0156 * SR), -0.35],
    [Math.round(0.0248 * SR), 0.26],
    [Math.round(0.0355 * SR), -0.18],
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

export function render({ midi = 62, velocity = 0.8, duration = 1.5, preset = 'finger', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.finger;
  const m = clamp(Number.isFinite(midi) ? midi : 62, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 40) / 44;
  const nHold = Math.round(dur * SR);
  const nTotal = nHold + Math.round(0.38 * SR);

  // Heavy-gauge steel strings + spun-aluminum spider-cone give long singing sustain
  const t60Base = (3.8 * (1 - 0.50 * regNorm) + 0.85) * (0.93 + 0.14 * r());
  const relTime = 0.13;
  const pluckPos = P.pluckPos + 0.03 * r();
  const pickFc = clamp((780 + 6200 * (v ** 1.75) * P.bright), 700, 14000);
  const B = clamp(7.5e-5 * 2 ** ((m - 40) / 18), 4e-5, 4.5e-4);

  // Dual string polarizations for organic singing beat in sustain
  const maxH = 15;
  const polDetune = 1.9 + 1.4 * r();
  const partials = [];
  for (let pIdx = 0; pIdx < 2; pIdx++) {
    const pMul = pIdx === 0 ? 2 ** (-polDetune * 0.5 / 1200) : 2 ** (polDetune * 0.5 / 1200);
    const pGain = pIdx === 0 ? 0.62 : 0.38;
    const pDecayMul = pIdx === 0 ? 1.0 : 0.78;
    for (let k = 1; k <= maxH; k++) {
      const ratio = k * Math.sqrt((1 + B * k * k) / (1 + B)) * pMul;
      const fk = f0 * ratio;
      if (fk > SR * 0.43) break;
      const comb = 0.30 + 0.70 * Math.abs(Math.sin(k * Math.PI * pluckPos));
      const felt = 1 / Math.sqrt(1 + (fk / pickFc) ** 2.0);
      const amp = pGain * comb * felt / (k ** 0.85);
      if (amp < 0.002) continue;
      const tk = Math.max(0.04, t60Base * pDecayMul / (1 + (fk / 2600) ** 1.25));
      partials.push({
        ratio,
        amp,
        phase: r() * 0.3,
        env: 1.0,
        dHold: Math.exp(-6.9078 / (tk * SR)),
        dRel: Math.exp(-6.9078 / (Math.min(tk, relTime) * SR)),
      });
    }
  }

  // Spun-aluminum spider-cone resonator bank (iconic metallic mid-formant ring 900–2400 Hz)
  const hp = makeBiquad('hp', 72, 0.72);
  const bodyLow = makeBiquad('peak', 145, 2.2, 2.4);
  const bodyWood = makeBiquad('peak', 295, 2.6, 2.2);
  // Parallel aluminum cone modes for true metallic ringing resonance
  const coneModes = [
    { f: makeBiquad('bp', 960 * (0.97 + 0.06 * r()), 7.5), g: 0.95 },
    { f: makeBiquad('bp', 1430 * (0.97 + 0.06 * r()), 8.5), g: 1.05 },
    { f: makeBiquad('bp', 1980 * (0.97 + 0.06 * r()), 9.0), g: 0.90 },
    { f: makeBiquad('bp', 2440 * (0.97 + 0.06 * r()), 8.0), g: 0.72 },
    { f: makeBiquad('bp', 3680 * (0.97 + 0.06 * r()), 6.5), g: 0.42 },
  ];
  const velLp = makeBiquad('lp', clamp((1450 + 7400 * (v ** 1.65)) * P.bright, 1100, 13000), 0.72);
  const pickBp = makeBiquad('bp', 3100 + 2000 * v, 1.2);
  const slideNoiseBp = makeBiquad('bp', 2200, 1.4);

  const atkSamples = Math.max(6, Math.round(0.0016 * SR));
  const clickLen = Math.round(0.004 * SR);
  const vibRate = 5.1 + 0.6 * r();
  const vibPh = r() * 2 * Math.PI;
  const slideDepth = -(95 + 35 * r()); // Slide up from ~1 semitone below into exact target pitch

  const velGain = (0.022 + 0.978 * (v ** 1.50)) * P.out * (1.06 - 0.10 * regNorm);
  const raw = new Float64Array(nTotal);

  for (let i = 0; i < nTotal; i++) {
    const t = i / SR;
    const held = i < nHold;

    // Pitch contour: exact pitch for finger/pick; smooth steel-bar glide + singing vibrato for slide
    let pitchMul = 1.0;
    if (P.slide) {
      const glide = slideDepth * Math.exp(-t / 0.028);
      const vibAmt = Math.min(1, Math.max(0, (t - 0.14) / 0.22));
      const vib = 11.0 * vibAmt * Math.sin(2 * Math.PI * vibRate * t + vibPh);
      pitchMul = 2 ** ((glide + vib) / 1200);
    }

    let strSig = 0;
    const instF0 = f0 * pitchMul;
    for (let k = 0; k < partials.length; k++) {
      const o = partials[k];
      if (o.env < 1e-5) continue;
      o.phase += (2 * Math.PI * instF0 * o.ratio) / SR;
      if (o.phase > 2 * Math.PI) o.phase -= 2 * Math.PI;
      strSig += o.amp * o.env * Math.sin(o.phase);
      o.env *= held ? o.dHold : o.dRel;
    }

    if (i < atkSamples) {
      strSig *= 0.5 - 0.5 * Math.cos((Math.PI * i) / atkSamples);
    }

    // Pick / fingerpick transient + subtle steel-bar slide friction
    const wn = r() * 2 - 1;
    if (i < clickLen) {
      const env = Math.sin((Math.PI * i) / clickLen) ** 2;
      strSig += P.pickClick * (v ** 1.35) * pickBp(wn) * env;
    }
    if (P.slide && t < 0.11) {
      strSig += 0.055 * (0.4 + 0.6 * v) * Math.exp(-t / 0.04) * slideNoiseBp(wn);
    }

    // Pass string signal through wooden body + parallel spun-aluminum spider-cone resonator
    const bodyBase = bodyWood(bodyLow(hp(strSig)));
    let coneSum = 0;
    for (let ci = 0; ci < coneModes.length; ci++) {
      coneSum += coneModes[ci].f(strSig) * coneModes[ci].g;
    }
    const mixed = bodyBase * 0.72 + coneSum * P.coneMix * 1.45;
    raw[i] = velLp(mixed) * velGain;
  }

  const wet = addEarlyReflections(raw, 0.15);
  const fadeOut = Math.round(0.022 * SR);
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
