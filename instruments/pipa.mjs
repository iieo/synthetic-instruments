import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Pipa',
  range: [45, 88],
  presets: ['pick', 'lunzhi', 'snap'],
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

function makeString(f0, t60, bright, rand) {
  const maxDelay = Math.ceil(SR / Math.max(30, f0 * 0.85)) + 16;
  const buf = new Float64Array(maxDelay);
  const w0 = (2 * Math.PI * f0) / SR;
  const gLP = clamp(0.45 - 0.34 * bright + 0.05 * (rand() - 0.5), 0.05, 0.58);
  const re = 1 - gLP * Math.cos(w0);
  const im = gLP * Math.sin(w0);
  const lpDelay = Math.atan2(im, re) / w0;
  const loopGain = clamp(10 ** (-3 / (Math.max(0.18, t60) * f0)), 0.90, 0.9994);
  return { buf, maxDelay, wp: 0, lpState: 0, gLP, lpDelay, loopGain, dcX: 0, dcY: 0 };
}

function stepString(st, fInst, excite, dampMul) {
  const period = SR / Math.max(30, fInst);
  const d = Math.max(2.0, period - st.lpDelay);
  const dInt = Math.floor(d);
  const frac = d - dInt;
  const M = st.maxDelay;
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
  const dcOut = fb - st.dcX + 0.998 * st.dcY;
  st.dcX = fb;
  st.dcY = dcOut;

  const val = dcOut + excite;
  st.buf[st.wp] = val;
  st.wp = (st.wp + 1) % M;
  return val;
}

function applyStereoER(L, R, wet = 0.14) {
  const n = L.length;
  const tL = [[Math.round(0.008 * SR), 0.35], [Math.round(0.016 * SR), -0.24], [Math.round(0.026 * SR), 0.15]];
  const tR = [[Math.round(0.010 * SR), 0.33], [Math.round(0.019 * SR), -0.22], [Math.round(0.030 * SR), 0.14]];
  const oL = new Float64Array(n), oR = new Float64Array(n);
  let lpL = 0, lpR = 0;
  for (let i = 0; i < n; i++) {
    let eL = 0, eR = 0;
    for (let t = 0; t < tL.length; t++) {
      const idx = i - tL[t][0];
      if (idx >= 0) eL += L[idx] * tL[t][1];
    }
    for (let t = 0; t < tR.length; t++) {
      const idx = i - tR[t][0];
      if (idx >= 0) eR += R[idx] * tR[t][1];
    }
    lpL += 0.58 * (eL - lpL);
    lpR += 0.58 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 65,
  velocity = 0.8,
  duration = 1.4,
  preset = 'pick',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 65, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.4, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'pick';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 2246822519 + Math.round(m * 131) * 3266489917 + pr.charCodeAt(0) * 668265263) >>> 0 || 1);

  const f0 = midiToHz(m);
  const tail = pr === 'lunzhi' ? 0.55 : clamp(0.85 * (330 / Math.max(110, f0)) ** 0.3, 0.4, 1.3);
  const n = Math.ceil((dur + tail) * SR);

  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const bright = clamp(0.22 + 0.74 * (vel ** 1.15) + (pr === 'snap' ? 0.12 : 0), 0.15, 0.96);

  // Pipa has crisper, shorter sustain than guzheng
  const baseT60 = clamp(1.55 * (330 / Math.max(100, f0)) ** 0.42, 0.55, 2.3);
  const dSplit = 2 ** (1.3 / 1200);
  const st1 = makeString(f0 / dSplit, baseT60, bright, rand);
  const st2 = makeString(f0 * dSplit, baseT60 * 0.82, bright * 0.86, rand);

  const pluckPos = pr === 'snap' ? 0.10 : 0.13 + 0.04 * (1 - vel);
  const pluckDelay = Math.max(2, Math.round((SR / f0) * pluckPos));

  function makePick(vLocal, fingerIdx) {
    const ms = pr === 'snap' ? 0.0014 : 0.0017 + 0.0024 * (1 - vLocal);
    const len = Math.max(10, Math.round(ms * SR));
    const raw = new Float64Array(len);
    const fc = clamp(1300 + 7500 * (vLocal ** 1.4) + (fingerIdx % 5) * 180 + f0 * 1.3, 1000, 13000);
    const lp = makeBiquad('lp', fc, 0.8);
    const hp = makeBiquad('hp', 140, 0.7);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((Math.PI * i) / len) ** 1.25;
      raw[i] = stepBiquad(hp, stepBiquad(lp, (rand() * 2 - 1) * env));
    }
    const out = new Float64Array(len + pluckDelay);
    for (let i = 0; i < out.length; i++) {
      const a = i < len ? raw[i] : 0;
      const b = i >= pluckDelay && i - pluckDelay < len ? raw[i - pluckDelay] : 0;
      out[i] = a - 0.82 * b;
    }
    return out;
  }

  const hits = [];
  if (pr === 'lunzhi') {
    // 5-finger rolling tremolo (~15 Hz) with organic finger accent pattern
    const rate = 14.5 + 2.0 * vel;
    const fingerWeights = [1.0, 0.78, 0.84, 0.74, 0.88];
    let t = 0;
    let idx = 0;
    while (t < dur - 0.03) {
      const fw = fingerWeights[idx % 5];
      const vHit = clamp(vel * (0.72 + 0.28 * fw), 0.1, 1.0);
      hits.push({
        at: Math.round(t * SR),
        burst: makePick(vHit, idx),
        gain: (0.04 + 0.96 * vHit ** 1.55) * (idx === 0 ? 1.0 : 0.72),
      });
      t += (1 / rate) * (0.86 + 0.28 * rand());
      idx++;
    }
  } else {
    hits.push({ at: 0, burst: makePick(vel, 0), gain: velAmp });
  }

  // Pear-shaped shallow wooden body modes
  const bodyL = [
    makeBiquad('peak', 235, 3.8, 3.8),
    makeBiquad('peak', 475, 4.2, 4.4),
    makeBiquad('peak', 920, 3.4, 3.2),
    makeBiquad('peak', 1820, 2.8, 3.5),
    makeBiquad('peak', 3450, 2.5, 2.4),
  ];
  const bodyR = [
    makeBiquad('peak', 248, 3.8, 3.6),
    makeBiquad('peak', 495, 4.2, 4.2),
    makeBiquad('peak', 960, 3.4, 3.0),
    makeBiquad('peak', 1900, 2.8, 3.3),
    makeBiquad('peak', 3600, 2.5, 2.5),
  ];

  const clickBp = makeBiquad('bp', 3800 + 2200 * vel, 1.4);
  const woodBp = makeBiquad('bp', 820, 3.2);
  const toneFc = clamp(950 + 8200 * (vel ** 1.65) + f0 * 0.9, 850, 13200);
  const toneL = makeBiquad('lp', toneFc, 0.72);
  const toneR = makeBiquad('lp', toneFc * 1.04, 0.72);
  const hpL = makeBiquad('hp', 110, 0.72);
  const hpR = makeBiquad('hp', 110, 0.72);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const durS = Math.round(dur * SR);

  let hIdx = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    while (hIdx < hits.length && i >= hits[hIdx].at + hits[hIdx].burst.length) hIdx++;

    let ex = 0;
    let click = 0;
    let wood = 0;
    for (let k = hIdx; k < hits.length; k++) {
      const h = hits[k];
      if (i < h.at) break;
      const o = i - h.at;
      if (o < h.burst.length) {
        ex += h.burst[o] * h.gain;
        if (o < 130) {
          const cEnv = Math.sin((Math.PI * o) / 130) ** 2;
          const nVal = rand() * 2 - 1;
          click += stepBiquad(clickBp, nVal * cEnv) * h.gain * (pr === 'snap' ? 0.95 : 0.48 + 0.45 * vel);
          wood += stepBiquad(woodBp, nVal * cEnv) * h.gain * (pr === 'snap' ? 0.65 : 0.25);
        }
      }
    }

    // Crisp pitch-tension snap on attack (stronger on snap preset)
    const snapDepth = pr === 'snap' ? 0.022 * vel : 0.005 * vel;
    const pitchMul = 1 + snapDepth * Math.exp(-t * 48);
    const dampMul = i > durS ? clamp(1 - 0.003 * Math.min(1, (i - durS) / (0.12 * SR)), 0.995, 1) : 1;

    const s1 = stepString(st1, (f0 / dSplit) * pitchMul, ex, dampMul);
    const s2 = stepString(st2, (f0 * dSplit) * pitchMul, ex * 0.68, dampMul);

    // Subtle fret-buzz nonlinearity on snap preset
    let buzz = 0;
    if (pr === 'snap' && t < 0.14) {
      const env = Math.exp(-t * 24) * vel;
      buzz = Math.tanh(s1 * 4.5) * 0.18 * env;
    }

    let yL = 0.68 * s1 + 0.32 * s2 + buzz + click * 0.55 + wood * 0.4;
    let yR = 0.36 * s1 + 0.64 * s2 + buzz * 0.85 + click * 0.48 + wood * 0.42;

    for (let b = 0; b < bodyL.length; b++) {
      yL = stepBiquad(bodyL[b], yL);
      yR = stepBiquad(bodyR[b], yR);
    }

    rawL[i] = stepBiquad(hpL, stepBiquad(toneL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(toneR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.15);

  const regTrim = (330 / Math.max(110, f0)) ** 0.18;
  const gain = (pr === 'lunzhi' ? 1.25 : 1.75) * regTrim;
  const fadeIn = Math.max(1, Math.round(0.0005 * SR));
  const fadeOut = Math.max(1, Math.round(0.03 * SR));

  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < fadeIn) env = i / fadeIn;
    else if (i >= n - fadeOut) env = (n - 1 - i) / fadeOut;
    outL[i] = softCeiling(outL[i] * gain * env);
    outR[i] = softCeiling(outR[i] * gain * env);
  }

  return [outL, outR];
}
