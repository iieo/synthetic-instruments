import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Nyckelharpa',
  range: [48, 88],
  presets: ['arco', 'drone', 'soft'],
};

const PRESETS = {
  arco:  { bowBright: 1.05, sympGain: 0.34, droneGain: 0.0,  vibDepth: 11.0, atk: 0.042, out: 0.13 },
  drone: { bowBright: 1.00, sympGain: 0.30, droneGain: 0.24, vibDepth: 9.0,  atk: 0.048, out: 0.12 },
  soft:  { bowBright: 0.74, sympGain: 0.44, droneGain: 0.0,  vibDepth: 8.5,  atk: 0.062, out: 0.15 },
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

function addEarlyReflections(buf, wet = 0.17) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0082 * SR), 0.45],
    [Math.round(0.0158 * SR), -0.35],
    [Math.round(0.0252 * SR), 0.27],
    [Math.round(0.0360 * SR), -0.19],
  ];
  const lp = makeBiquad('lp', 2800, 0.7);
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

export function render({ midi = 68, velocity = 0.8, duration = 1.5, preset = 'arco', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.arco;
  const m = clamp(Number.isFinite(midi) ? midi : 68, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 48) / 40;
  const nHold = Math.round(dur * SR);
  const nRel = Math.round(0.18 * SR);
  // Extra sympathetic ring-out tail after bow lifts
  const nTotal = nHold + nRel + Math.round(0.32 * SR);

  // Bowed Helmholtz melody string harmonics (bow point ~1/9 from bridge)
  const maxH = 15;
  const bowPos = 0.11 + 0.025 * r();
  const hWeights = new Float64Array(maxH);
  for (let k = 1; k <= maxH; k++) {
    if (f0 * k > SR * 0.43) break;
    const comb = 0.45 + 0.55 * Math.abs(Math.sin(k * Math.PI * bowPos));
    const tilt = 1.12 - 0.42 * v;
    hWeights[k - 1] = comb / (k ** tilt);
  }

  // Resonating sympathetic under-strings (resonanssträngar) tuned to modal intervals
  // Excited continuously by bridge energy -> shimmering modal halo that rings past release
  const sympSpecs = [
    [f0 * 1.0012, 180, 0.34],
    [f0 * 2.0018, 210, 0.28],
    [f0 * 1.4985, 160, 0.22],
    [f0 * 1.3340, 150, 0.16],
    [f0 * 3.0025, 190, 0.14],
    [f0 * 0.5004, 140, 0.18],
  ];
  const sympStrings = [];
  for (let i = 0; i < sympSpecs.length; i++) {
    const [sf, q, g] = sympSpecs[i];
    if (sf > 110 && sf < SR * 0.4) {
      sympStrings.push({ filt: makeBiquad('bp', sf * (1 + (r() - 0.5) * 0.002), q), gain: g });
    }
  }

  // Spruce fiddle body modes (A0 air, B1-, B1+, bridge hill)
  const hp = makeBiquad('hp', 95, 0.72);
  const a0 = makeBiquad('peak', 265, 3.2, 3.2);
  const b1m = makeBiquad('peak', 455, 3.5, 2.8);
  const b1p = makeBiquad('peak', 565, 3.4, 3.4);
  const bridgeHill = makeBiquad('peak', 2350, 1.6, 2.6 + 2.4 * v);
  const velLp = makeBiquad('lp', clamp((1450 + 5200 * (v ** 1.65)) * P.bowBright * (0.85 + 0.3 * regNorm), 1000, 11000), 0.72);
  const rosinBp = makeBiquad('bp', 2800 + 800 * v, 0.9);
  const keyBp = makeBiquad('bp', 1400, 1.5);

  const vibRate = 5.2 + 0.8 * r();
  const vibPh = r() * 2 * Math.PI;
  const bowModRate = 1.6 + 0.7 * r();
  const bowModPh = r() * 2 * Math.PI;
  const keyLen = Math.round(0.009 * SR);
  let phase = r() * 0.4;
  let dronePh = r() * 2 * Math.PI;
  let drift = 0;

  const velGain = (0.024 + 0.976 * (v ** 1.48)) * P.out;
  const raw = new Float64Array(nTotal);

  for (let i = 0; i < nTotal; i++) {
    const t = i / SR;

    // Immediate bow-hair grip (first 12ms) + organic swell so attack is never dead
    let bowEnv = 1.0;
    if (t < P.atk) {
      const u = t / P.atk;
      bowEnv = 0.28 * Math.min(1, t / 0.010) + 0.72 * (0.5 - 0.5 * Math.cos(Math.PI * u));
    } else if (i >= nHold) {
      const u = clamp((i - nHold) / nRel, 0, 1);
      bowEnv = 0.5 + 0.5 * Math.cos(Math.PI * u);
    }

    // Organic bow-arm pressure modulation + vibrato with amplitude coupling
    drift = 0.9993 * drift + 0.0007 * (r() * 2 - 1);
    const vibAmt = Math.min(1, Math.max(0, (t - 0.07) / 0.22));
    const vib = Math.sin(2 * Math.PI * vibRate * t + vibPh);
    const bowMod = 1 + 0.09 * Math.sin(2 * Math.PI * bowModRate * t + bowModPh) + 0.07 * vibAmt * vib;
    const cents = P.vibDepth * vibAmt * vib + 14 * drift;
    const instF = f0 * (2 ** (cents / 1200));

    phase += (2 * Math.PI * instF) / SR;
    if (phase > 2 * Math.PI) phase -= 2 * Math.PI;

    const c1 = Math.cos(phase);
    const s1 = Math.sin(phase);
    let ck = c1, sk = s1;
    let melody = 0;
    const dynHarm = 0.75 + 0.25 * bowMod;
    for (let k = 0; k < maxH; k++) {
      const w = hWeights[k];
      if (w > 0) melody += w * (k === 0 ? 1 : dynHarm) * sk;
      const nck = ck * c1 - sk * s1;
      sk = sk * c1 + ck * s1;
      ck = nck;
    }

    // Optional bowed drone string (octave below melody)
    let drone = 0;
    if (P.droneGain > 0) {
      dronePh += (2 * Math.PI * (f0 * 0.5)) / SR;
      if (dronePh > 2 * Math.PI) dronePh -= 2 * Math.PI;
      drone = (Math.sin(dronePh) + 0.52 * Math.sin(2 * dronePh) + 0.28 * Math.sin(3 * dronePh) + 0.15 * Math.sin(4 * dronePh)) * P.droneGain;
    }

    // Rosin bow-hair air & wooden tangent key-click
    const wn = r() * 2 - 1;
    const rosin = (0.045 + 0.055 * v + 0.08 * Math.exp(-t / 0.025)) * rosinBp(wn) * bowEnv;
    let keyClick = 0;
    if (i < keyLen) {
      keyClick = 0.14 * (0.4 + 0.6 * v) * keyBp(wn) * Math.sin((Math.PI * i) / keyLen) ** 2;
    }

    const bridgeIn = (melody + drone) * bowEnv * bowMod + rosin + keyClick;

    // Sympathetic under-strings continuously resonate from bridge vibrations
    let sympSum = 0;
    for (let si = 0; si < sympStrings.length; si++) {
      sympSum += sympStrings[si].filt(bridgeIn) * sympStrings[si].gain;
    }

    const combined = bridgeIn + P.sympGain * 8.5 * sympSum;
    const bodyOut = velLp(bridgeHill(b1p(b1m(a0(hp(combined))))));
    raw[i] = bodyOut * velGain;
  }

  const wet = addEarlyReflections(raw, 0.17);
  const fadeOut = Math.round(0.025 * SR);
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
