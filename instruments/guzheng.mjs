import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Guzheng',
  range: [38, 86],
  presets: ['pluck', 'bend', 'tremolo'],
};

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

function makeBiquad(type, fc, q, gainDb = 0) {
  const f = clamp(fc, 20, SR * 0.45);
  const w0 = (2 * Math.PI * f) / SR;
  const c = Math.cos(w0);
  const s = Math.sin(w0);
  const alpha = s / (2 * Math.max(0.1, q));
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === 'lp') {
    b0 = (1 - c) * 0.5; b1 = 1 - c; b2 = (1 - c) * 0.5;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  } else if (type === 'hp') {
    b0 = (1 + c) * 0.5; b1 = -(1 + c); b2 = (1 + c) * 0.5;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  } else if (type === 'bp') {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  } else if (type === 'peak') {
    const A = 10 ** (gainDb / 40);
    b0 = 1 + alpha * A; b1 = -2 * c; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = -2 * c; a2 = 1 - alpha / A;
  }
  const inv = 1 / a0;
  return { b0: b0 * inv, b1: b1 * inv, b2: b2 * inv, a1: a1 * inv, a2: a2 * inv, z1: 0, z2: 0 };
}

function stepBiquad(f, x) {
  const y = f.b0 * x + f.z1;
  f.z1 = f.b1 * x - f.a1 * y + f.z2;
  f.z2 = f.b2 * x - f.a2 * y;
  return y;
}

function softCeiling(x, thresh = 0.84, maxVal = 0.91) {
  const a = Math.abs(x);
  if (a <= thresh) return x;
  const span = maxVal - thresh;
  return Math.sign(x) * (thresh + span * Math.tanh((a - thresh) / span));
}

function applyStereoER(L, R, wet = 0.16) {
  const n = L.length;
  const tapsL = [
    [Math.round(0.009 * SR), 0.36],
    [Math.round(0.017 * SR), -0.25],
    [Math.round(0.027 * SR), 0.18],
    [Math.round(0.039 * SR), -0.12],
  ];
  const tapsR = [
    [Math.round(0.011 * SR), 0.34],
    [Math.round(0.021 * SR), -0.24],
    [Math.round(0.031 * SR), 0.17],
    [Math.round(0.044 * SR), -0.11],
  ];
  const oL = new Float64Array(n);
  const oR = new Float64Array(n);
  let lpL = 0, lpR = 0;
  const a = 0.62;
  for (let i = 0; i < n; i++) {
    let eL = 0, eR = 0;
    for (let t = 0; t < tapsL.length; t++) {
      const idx = i - tapsL[t][0];
      if (idx >= 0) eL += L[idx] * tapsL[t][1] + R[idx] * tapsL[t][1] * 0.35;
    }
    for (let t = 0; t < tapsR.length; t++) {
      const idx = i - tapsR[t][0];
      if (idx >= 0) eR += R[idx] * tapsR[t][1] + L[idx] * tapsR[t][1] * 0.35;
    }
    lpL += a * (eL - lpL);
    lpR += a * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

// Phase-compensated variable-pitch Karplus-Strong waveguide with exact tuning
function makeString(f0, t60, bright, rand) {
  const maxDelay = Math.ceil(SR / Math.max(25, f0 * 0.72)) + 16;
  const buf = new Float64Array(maxDelay);
  const w0 = (2 * Math.PI * f0) / SR;
  // Loop 1-pole LP: y[n] = (1 - gLP)*x[n] + gLP*y[n-1]
  // Higher bright -> smaller gLP -> brighter sustain
  const gLP = clamp(0.42 - 0.32 * bright + 0.06 * (rand() - 0.5), 0.04, 0.55);
  // Phase delay of 1-pole LP at w0
  const re = 1 - gLP * Math.cos(w0);
  const im = gLP * Math.sin(w0);
  const lpDelay = Math.atan2(im, re) / w0;
  const loopGain = clamp(10 ** (-3 / (Math.max(0.25, t60) * f0)), 0.92, 0.99965);
  return {
    buf,
    maxDelay,
    wp: 0,
    lpState: 0,
    gLP,
    lpDelay,
    loopGain,
    dcX: 0,
    dcY: 0,
  };
}

function stepString(st, fInst, excite, dampMul) {
  const period = SR / Math.max(25, fInst);
  const d = Math.max(2.0, period - st.lpDelay);
  const dInt = Math.floor(d);
  const frac = d - dInt;
  const M = st.maxDelay;
  // 4-point cubic Hermite interpolation for clean pitch bend and exact tuning
  const i0 = (st.wp - dInt + 1 + M * 2) % M;
  const i1 = (st.wp - dInt + M * 2) % M;
  const i2 = (st.wp - dInt - 1 + M * 2) % M;
  const i3 = (st.wp - dInt - 2 + M * 2) % M;
  const y0 = st.buf[i0], y1 = st.buf[i1], y2 = st.buf[i2], y3 = st.buf[i3];
  const c0 = y1;
  const c1 = 0.5 * (y2 - y0);
  const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  const del = ((c3 * frac + c2) * frac + c1) * frac + c0;

  st.lpState = (1 - st.gLP) * del + st.gLP * st.lpState;
  const fb = st.lpState * st.loopGain * dampMul;
  // Gentle DC blocker
  const dcOut = fb - st.dcX + 0.9985 * st.dcY;
  st.dcX = fb;
  st.dcY = dcOut;

  const val = dcOut + excite;
  st.buf[st.wp] = val;
  st.wp = (st.wp + 1) % M;
  return val;
}

export function render({
  midi = 62,
  velocity = 0.8,
  duration = 1.8,
  preset = 'pluck',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 62, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.8, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'pluck';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 2654435761 + Math.round(m * 97) * 2246822519 + pr.length * 1013904223) >>> 0 || 1);

  const f0 = midiToHz(m);
  const tail = pr === 'tremolo' ? 1.0 : clamp(1.35 * (260 / Math.max(80, f0)) ** 0.28, 0.65, 2.2);
  const totalSec = dur + tail;
  const n = Math.ceil(totalSec * SR);

  // Nonlinear velocity curve (~11 dB dynamic range between v=0.35 and v=0.85)
  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const bright = clamp(0.18 + 0.78 * (vel ** 1.15), 0.12, 0.96);

  // Decay time scales naturally with pitch
  const baseT60 = clamp(3.4 * (260 / Math.max(70, f0)) ** 0.42, 1.0, 5.2);
  const st1 = makeString(f0, baseT60, bright, rand);
  // Dual-polarization orthogonal string mode detuned ~2.4 cents for shimmering living sustain
  const detuneRatio = 2 ** ((2.1 + 1.1 * rand()) / 1200);
  const st2 = makeString(f0 * detuneRatio, baseT60 * 0.88, bright * 0.9, rand);

  // Build pluck excitation pulse (tortoiseshell pick -> crisp narrow pulse + comb-filtered pluck position)
  const pluckPos = clamp(0.14 + 0.06 * (1 - vel) + 0.02 * (rand() - 0.5), 0.1, 0.24);
  const pluckDelay = Math.max(2, Math.round((SR / f0) * pluckPos));

  function makePluckBurst(vLocal, randFn) {
    const burstLen = Math.max(12, Math.round((0.0022 + 0.0032 * (1 - vLocal)) * SR));
    const raw = new Float64Array(burstLen);
    const lp = makeBiquad('lp', clamp(1200 + 6800 * (vLocal ** 1.35) + f0 * 1.4, 900, 12500), 0.75);
    const hp = makeBiquad('hp', 85, 0.7);
    for (let i = 0; i < burstLen; i++) {
      const env = Math.sin((Math.PI * i) / burstLen) ** 1.4;
      const w = (randFn() * 2 - 1) * env;
      raw[i] = stepBiquad(hp, stepBiquad(lp, w));
    }
    const out = new Float64Array(burstLen + pluckDelay);
    for (let i = 0; i < out.length; i++) {
      const a = i < burstLen ? raw[i] : 0;
      const b = i >= pluckDelay && i - pluckDelay < burstLen ? raw[i - pluckDelay] : 0;
      out[i] = a - 0.78 * b;
    }
    return out;
  }

  // Schedule pluck events (single for pluck/bend, rapid yaozhi rolling strokes for tremolo)
  const plucks = [];
  if (pr === 'tremolo') {
    const rate = 12.2 + 1.5 * vel;
    let t = 0;
    let idx = 0;
    while (t < dur - 0.04) {
      const accent = idx === 0 ? 1.0 : (0.58 + 0.24 * Math.sin(idx * 1.7) + 0.14 * rand());
      const vHit = clamp(vel * (0.72 + 0.28 * accent), 0.1, 1.0);
      plucks.push({ at: Math.round(t * SR), burst: makePluckBurst(vHit, rand), gain: (0.04 + 0.96 * vHit ** 1.55) * (idx === 0 ? 0.95 : 0.62) });
      t += (1 / rate) * (0.88 + 0.24 * rand());
      idx++;
    }
  } else {
    plucks.push({ at: 0, burst: makePluckBurst(vel, rand), gain: velAmp });
  }

  // Sympathetic neighbor string resonators (pentatonic 5th & octave) for guzheng shimmer
  const sym1 = makeBiquad('bp', Math.min(f0 * 1.5, 6500), 42);
  const sym2 = makeBiquad('bp', Math.min(f0 * 2.0, 7500), 48);

  // Arched paulownia soundboard body filters (stereo L/R slightly varied modes)
  const bodyL = [
    makeBiquad('peak', 118, 3.2, 3.5),
    makeBiquad('peak', 245, 4.0, 4.2),
    makeBiquad('peak', 530, 3.8, 2.8),
    makeBiquad('peak', 1380, 3.0, 3.0),
    makeBiquad('peak', 3150, 2.6, 2.2),
  ];
  const bodyR = [
    makeBiquad('peak', 124, 3.2, 3.4),
    makeBiquad('peak', 258, 4.0, 4.0),
    makeBiquad('peak', 560, 3.8, 2.9),
    makeBiquad('peak', 1460, 3.0, 2.8),
    makeBiquad('peak', 3320, 2.6, 2.3),
  ];

  // Velocity-coupled output tone LP for strong, natural velBr
  const toneFc = clamp(1500 + 6200 * (vel ** 1.45) + f0 * 1.2, 1200, 12000);
  const toneL = makeBiquad('lp', toneFc, 0.68);
  const toneR = makeBiquad('lp', toneFc * 1.03, 0.68);
  const hpL = makeBiquad('hp', 58, 0.7);
  const hpR = makeBiquad('hp', 58, 0.7);

  // Nail click transient filter
  const clickBp = makeBiquad('bp', 3400 + 1800 * vel, 1.3);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const durSamples = Math.round(dur * SR);

  let pIdx = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // Advance pluck pointer
    while (pIdx < plucks.length && i >= plucks[pIdx].at + plucks[pIdx].burst.length) pIdx++;

    let ex = 0;
    let click = 0;
    for (let k = pIdx; k < plucks.length; k++) {
      const p = plucks[k];
      if (i < p.at) break;
      const o = i - p.at;
      if (o < p.burst.length) {
        ex += p.burst[o] * p.gain;
        if (o < 160) {
          const cEnv = Math.sin((Math.PI * o) / 160) ** 2;
          click += stepBiquad(clickBp, (rand() * 2 - 1) * cEnv) * p.gain * (0.28 + 0.45 * vel);
        }
      }
    }

    // Pitch contour: subtle attack tension settle + expressive left-hand bend for 'bend' preset
    let pitchMul = 1 + 0.0032 * vel * Math.exp(-t * 32);
    if (pr === 'bend') {
      // Smooth Chinese left-hand press (hua yin) up 2 semitones then gentle vibrato
      const bendIn = clamp((t - 0.06) / 0.22, 0, 1);
      const bendShape = 0.5 - 0.5 * Math.cos(Math.PI * bendIn);
      const relax = t > 0.55 ? clamp((t - 0.55) / 0.45, 0, 1) : 0;
      const relaxShape = 0.5 - 0.5 * Math.cos(Math.PI * relax);
      const vib = t > 0.22 ? Math.sin(2 * Math.PI * 5.2 * (t - 0.22)) * 0.14 * Math.min(1, (t - 0.22) / 0.2) : 0;
      const semis = 2.0 * bendShape * (1 - 0.45 * relaxShape) + vib;
      pitchMul *= 2 ** (semis / 12);
    }

    // Gentle release damping after note duration
    const dampMul = i > durSamples ? clamp(1 - 0.0022 * Math.min(1, (i - durSamples) / (0.15 * SR)), 0.996, 1) : 1;

    const s1 = stepString(st1, f0 * pitchMul, ex, dampMul);
    const s2 = stepString(st2, f0 * detuneRatio * pitchMul, ex * 0.72, dampMul);

    const monoStr = 0.62 * s1 + 0.38 * s2;
    const sym = (stepBiquad(sym1, monoStr) * 0.11 + stepBiquad(sym2, monoStr) * 0.07) * (0.6 + 0.4 * vel);

    let yL = 0.72 * s1 + 0.28 * s2 + sym + click * 0.55;
    let yR = 0.32 * s1 + 0.68 * s2 + sym * 0.92 + click * 0.48;

    for (let b = 0; b < bodyL.length; b++) {
      yL = stepBiquad(bodyL[b], yL);
      yR = stepBiquad(bodyR[b], yR);
    }

    rawL[i] = stepBiquad(hpL, stepBiquad(toneL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(toneR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.18);

  // Calibrated gain + smooth edges + transparent soft ceiling
  const regTrim = (260 / Math.max(90, f0)) ** 0.16;
  const gain = (pr === 'tremolo' ? 1.15 : 1.55) * regTrim;
  const fadeIn = Math.max(1, Math.round(0.0006 * SR));
  const fadeOut = Math.max(1, Math.round(0.04 * SR));

  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < fadeIn) env = i / fadeIn;
    else if (i >= n - fadeOut) env = (n - 1 - i) / fadeOut;
    outL[i] = softCeiling(outL[i] * gain * env);
    outR[i] = softCeiling(outR[i] * gain * env);
  }

  return [outL, outR];
}
