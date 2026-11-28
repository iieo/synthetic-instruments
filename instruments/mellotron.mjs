import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Mellotron',
  range: [43, 77],
  presets: ['strings', 'flute', 'choir'],
};

const PRESETS = {
  strings: {
    voices: 3, detune: [-5.5, 0.0, 5.2], vibRate: 5.1, vibDepth: 7.5,
    atk: 0.048, rel: 0.16, hiss: 0.011, tapeLp: 4200, out: 0.19,
  },
  flute: {
    voices: 1, detune: [0.0], vibRate: 4.8, vibDepth: 9.5,
    atk: 0.036, rel: 0.11, hiss: 0.016, tapeLp: 3600, out: 0.21,
  },
  choir: {
    voices: 4, detune: [-8.5, -2.5, 2.8, 8.2], vibRate: 5.4, vibDepth: 11.0,
    atk: 0.068, rel: 0.22, hiss: 0.013, tapeLp: 3400, out: 0.22,
  },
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

function addEarlyReflections(buf, wet = 0.16) {
  const n = buf.length;
  const taps = [
    [Math.round(0.011 * SR), 0.42],
    [Math.round(0.019 * SR), -0.34],
    [Math.round(0.029 * SR), 0.25],
    [Math.round(0.041 * SR), -0.18],
  ];
  const lp = makeBiquad('lp', 2400, 0.7);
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

export function render({ midi = 60, velocity = 0.8, duration = 1.5, preset = 'strings', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.strings;
  const m = clamp(Number.isFinite(midi) ? midi : 60, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const nHold = Math.round(dur * SR);
  const nRel = Math.round(P.rel * SR);
  const nTotal = nHold + nRel + Math.round(0.06 * SR);

  // Harmonic weights per tape instrument, coupled to velocity for expressive brightness
  const maxH = preset === 'flute' ? 6 : 12;
  const hWeights = new Float64Array(maxH);
  for (let k = 1; k <= maxH; k++) {
    if (f0 * k > SR * 0.42) break;
    let w = 0;
    if (preset === 'strings') {
      // Bowed violin tape: rich sawtooth-like harmonics with velocity brightness
      w = (1 / (k ** (1.08 - 0.28 * v))) * (k % 2 === 0 ? 0.92 : 1.0);
    } else if (preset === 'flute') {
      // M400 flute tape: strong fundamental, gentle H2/H3, soft upper harmonics
      w = k === 1 ? 1.0 : (0.34 / (k ** (1.55 - 0.55 * v)));
    } else {
      // M400 choir tape: warm vocal glottal rolloff
      w = 1 / (k ** (1.18 - 0.34 * v));
    }
    hWeights[k - 1] = w;
  }

  // Per-voice phase accumulators and individual vibrato phases
  const voices = P.detune.map((dc) => ({
    ratio: 2 ** ((dc + (r() - 0.5) * 2.2) / 1200),
    phase: r() * 2 * Math.PI,
    vibPh: r() * 2 * Math.PI,
    vibRate: P.vibRate * (0.92 + 0.16 * r()),
  }));

  // Tape transport wow & flutter phases
  const wowPh = r() * 2 * Math.PI;
  const fltPh = r() * 2 * Math.PI;
  const wowRate = 0.85 + 0.45 * r();
  const fltRate = 6.4 + 2.2 * r();

  // Formant / body filters per preset
  const formants = [];
  if (preset === 'strings') {
    formants.push({ f: makeBiquad('peak', 280, 1.8, 3.0), g: 1 });
    formants.push({ f: makeBiquad('peak', 530, 2.2, 2.5), g: 1 });
    formants.push({ f: makeBiquad('peak', 2350, 1.6, 2.8 + 2.2 * v), g: 1 });
  } else if (preset === 'choir') {
    // Choral "ah/oh" vocal formants
    formants.push({ f: makeBiquad('bp', 580, 4.2), g: 0.72 });
    formants.push({ f: makeBiquad('bp', 1120, 5.0), g: 0.55 });
    formants.push({ f: makeBiquad('bp', 2480, 5.5), g: 0.28 + 0.25 * v });
  }

  // Tape path EQ & hiss/click filters
  const tapeHp = makeBiquad('hp', 115, 0.72);
  const headBump = makeBiquad('peak', 210, 1.1, 2.4);
  const tapeLp = makeBiquad('lp', clamp(P.tapeLp * (0.48 + 0.72 * (v ** 1.35)), 900, 7500), 0.78);
  const hissBp = makeBiquad('bp', 3200, 0.85);
  const clickBp = makeBiquad('bp', 1400, 1.2);
  const breathBp = makeBiquad('bp', preset === 'flute' ? 2100 : 1650, 1.1);

  // Slow tape drift (smoothed random walk)
  let drift = 0;
  const clickLen = Math.round(0.011 * SR);
  const velGain = (0.025 + 0.975 * (v ** 1.48)) * P.out;

  const raw = new Float64Array(nTotal);
  for (let i = 0; i < nTotal; i++) {
    const t = i / SR;

    // Envelope: immediate onset with organic tape bloom + smooth release
    let env = 1.0;
    if (t < P.atk) {
      // Quick initial tape engagement + smooth bloom
      const u = t / P.atk;
      env = 0.22 * Math.min(1, t / 0.006) + 0.78 * (0.5 - 0.5 * Math.cos(Math.PI * u));
    } else if (i >= nHold) {
      const u = clamp((i - nHold) / nRel, 0, 1);
      env = 0.5 + 0.5 * Math.cos(Math.PI * u);
    }

    // Tape wow + flutter + subtle startup pitch pull
    drift = 0.9994 * drift + 0.0006 * (r() * 2 - 1);
    const startPull = -14 * Math.exp(-t / 0.016);
    const tapeCents = startPull
      + 4.2 * Math.sin(2 * Math.PI * wowRate * t + wowPh)
      + 2.4 * Math.sin(2 * Math.PI * fltRate * t + fltPh)
      + 18 * drift;
    const tapeMul = 2 ** (tapeCents / 1200);

    // Vibrato ramp-in
    const vibAmt = Math.min(1, t / 0.22);

    let sum = 0;
    for (let vi = 0; vi < voices.length; vi++) {
      const vc = voices[vi];
      const vib = Math.sin(2 * Math.PI * vc.vibRate * t + vc.vibPh);
      const instF = f0 * vc.ratio * tapeMul * (2 ** ((P.vibDepth * vibAmt * vib) / 1200));
      vc.phase += (2 * Math.PI * instF) / SR;
      if (vc.phase > 2 * Math.PI) vc.phase -= 2 * Math.PI;

      // Sum harmonics via Chebyshev recurrence for speed
      const c1 = Math.cos(vc.phase);
      const s1 = Math.sin(vc.phase);
      let ck = c1, sk = s1;
      let vs = 0;
      for (let k = 0; k < maxH; k++) {
        const w = hWeights[k];
        if (w > 0) vs += w * sk;
        const nck = ck * c1 - sk * s1;
        sk = sk * c1 + ck * s1;
        ck = nck;
      }
      // Subtle amplitude coupling with vibrato
      sum += vs * (1 + 0.06 * vibAmt * vib);
    }
    sum /= voices.length;

    // Add breath/rosin texture
    const wn = r() * 2 - 1;
    if (preset === 'flute') {
      const chiff = Math.exp(-t / 0.032) * 0.28 + 0.055;
      sum += breathBp(wn) * chiff * (0.5 + 0.6 * v);
    } else if (preset === 'strings') {
      sum += breathBp(wn) * (0.04 + 0.04 * v);
    } else {
      sum += breathBp(wn) * (0.05 + 0.04 * v);
    }

    // Apply instrument formants
    let shaped = sum;
    if (preset === 'strings') {
      for (let fi = 0; fi < formants.length; fi++) shaped = formants[fi].f(shaped);
    } else if (preset === 'choir') {
      let fSum = 0;
      for (let fi = 0; fi < formants.length; fi++) fSum += formants[fi].f(sum) * formants[fi].g;
      shaped = 0.32 * sum + 1.45 * fSum;
    }

    // Tape-head engagement click on onset + subtle continuous tape hiss
    let tapeSig = shaped * env;
    if (i < clickLen) {
      const cEnv = Math.sin((Math.PI * i) / clickLen) ** 2;
      tapeSig += 0.14 * (0.4 + 0.6 * v) * clickBp(wn) * cEnv;
    }
    tapeSig += P.hiss * env * hissBp(r() * 2 - 1);

    // Magnetic tape saturation & band-limiting
    const sat = Math.tanh(tapeSig * (1.15 + 0.65 * v)) / (1.05 + 0.25 * v);
    raw[i] = tapeLp(headBump(tapeHp(sat))) * velGain;
  }

  const wet = addEarlyReflections(raw, 0.16);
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
