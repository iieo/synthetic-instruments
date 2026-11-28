import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Santoor',
  range: [48, 91],
  presets: ['struck', 'tremolo', 'soft'],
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
  const maxDelay = Math.ceil(SR / Math.max(30, f0 * 0.9)) + 12;
  const buf = new Float64Array(maxDelay);
  const w0 = (2 * Math.PI * f0) / SR;
  const gLP = clamp(0.46 - 0.43 * bright + 0.02 * (rand() - 0.5), 0.02, 0.52);
  const re = 1 - gLP * Math.cos(w0);
  const im = gLP * Math.sin(w0);
  const lpDelay = Math.atan2(im, re) / w0;
  const loopGain = clamp(10 ** (-3 / (Math.max(0.25, t60) * f0)), 0.91, 0.99965);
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
  const dcOut = fb - st.dcX + 0.9985 * st.dcY;
  st.dcX = fb;
  st.dcY = dcOut;

  const val = dcOut + excite;
  st.buf[st.wp] = val;
  st.wp = (st.wp + 1) % M;
  return val;
}

function applyStereoER(L, R, wet = 0.17) {
  const n = L.length;
  const tL = [[Math.round(0.009 * SR), 0.36], [Math.round(0.018 * SR), -0.25], [Math.round(0.029 * SR), 0.17]];
  const tR = [[Math.round(0.011 * SR), 0.34], [Math.round(0.022 * SR), -0.23], [Math.round(0.033 * SR), 0.16]];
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
    lpL += 0.60 * (eL - lpL);
    lpR += 0.60 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 69,
  velocity = 0.8,
  duration = 1.8,
  preset = 'struck',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 69, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.8, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'struck';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 1597334677 + Math.round(m * 107) * 2246822519 + pr.length * 3266489917) >>> 0 || 1);

  const f0 = midiToHz(m);
  const tail = pr === 'tremolo' ? 0.9 : clamp(1.3 * (440 / Math.max(120, f0)) ** 0.35, 0.6, 2.0);
  const n = Math.ceil((dur + tail) * SR);

  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const softMul = pr === 'soft' ? 0.68 : 1.0;
  const bright = clamp((0.20 + 0.75 * (vel ** 1.15)) * softMul, 0.12, 0.95);

  // 4-string unison choir symmetrically detuned around exact f0 for lush beating shimmer
  const baseT60 = clamp(2.8 * (440 / Math.max(120, f0)) ** 0.45, 0.75, 4.0);
  const cents = [-1.4, -0.5, 0.5, 1.4];
  const choir = cents.map((c, idx) => {
    const f = f0 * 2 ** (c / 1200);
    const t60 = baseT60 * (idx === 0 || idx === 3 ? 0.95 : 1.0);
    return {
      f,
      st: makeString(f, t60, bright, rand),
      pan: -0.45 + idx * 0.3,
    };
  });

  // Wooden mezrab hammer strike excitation
  const strikePos = 0.16 + 0.02 * (rand() - 0.5);
  const strikeDelay = Math.max(2, Math.round((SR / f0) * strikePos));

  function makeHammer(vLocal) {
    const contactMs = (pr === 'soft' ? 0.0036 : 0.0012) + 0.0026 * (1 - vLocal);
    const len = Math.max(10, Math.round(contactMs * SR));
    const raw = new Float64Array(len);
    const fc = clamp((pr === 'soft' ? 750 : 950) + 8800 * (vLocal ** 1.55) + f0 * 1.2, 700, 14000);
    const lp = makeBiquad('lp', fc, 0.72);
    const hp = makeBiquad('hp', 120, 0.7);
    for (let i = 0; i < len; i++) {
      // Raised-sine mezrab contact pulse + woody impact noise; velocity opens fc & string gLP
      const hertz = Math.sin((Math.PI * i) / len) ** 1.4;
      const val = hertz * (0.42 + 0.85 * (rand() * 2 - 1));
      raw[i] = stepBiquad(hp, stepBiquad(lp, val));
    }
    const out = new Float64Array(len + strikeDelay);
    for (let i = 0; i < out.length; i++) {
      const a = i < len ? raw[i] : 0;
      const b = i >= strikeDelay && i - strikeDelay < len ? raw[i - strikeDelay] : 0;
      out[i] = a - 0.72 * b;
    }
    return out;
  }

  const hits = [];
  if (pr === 'tremolo') {
    const rate = 13.0 + 1.8 * vel;
    let t = 0;
    let idx = 0;
    while (t < dur - 0.03) {
      const alt = idx % 2 === 0 ? 1.0 : 0.86;
      const vHit = clamp(vel * (0.76 + 0.24 * alt), 0.1, 1.0);
      hits.push({
        at: Math.round(t * SR),
        burst: makeHammer(vHit),
        gain: (0.04 + 0.96 * vHit ** 1.55) * (idx === 0 ? 0.95 : 0.62),
        side: idx % 2 === 0 ? -0.25 : 0.25,
      });
      t += (1 / rate) * (0.9 + 0.2 * rand());
      idx++;
    }
  } else {
    hits.push({ at: 0, burst: makeHammer(vel), gain: velAmp, side: 0 });
  }

  // Walnut trapezoidal soundbox modes
  const boxL = [
    makeBiquad('peak', 195, 3.6, 3.2),
    makeBiquad('peak', 410, 4.0, 3.8),
    makeBiquad('peak', 860, 3.5, 2.8),
    makeBiquad('peak', 1950, 3.0, 2.6),
    makeBiquad('peak', 4100, 2.4, pr === 'soft' ? 0.5 : 2.2),
  ];
  const boxR = [
    makeBiquad('peak', 205, 3.6, 3.0),
    makeBiquad('peak', 430, 4.0, 3.6),
    makeBiquad('peak', 900, 3.5, 2.9),
    makeBiquad('peak', 2040, 3.0, 2.5),
    makeBiquad('peak', 4280, 2.4, pr === 'soft' ? 0.5 : 2.1),
  ];

  // Crisp wooden mezrab hammer knock
  const knockBp = makeBiquad('bp', pr === 'soft' ? 1400 : 2800 + 1600 * vel, 1.8);
  const toneFc = clamp((pr === 'soft' ? 750 : 900) + 7800 * (vel ** 1.65) + f0 * 0.9, 700, 12800);
  const toneL = makeBiquad('lp', toneFc, 0.68);
  const toneR = makeBiquad('lp', toneFc * 1.03, 0.68);
  const hpL = makeBiquad('hp', 95, 0.7);
  const hpR = makeBiquad('hp', 95, 0.7);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const durS = Math.round(dur * SR);

  let hIdx = 0;
  for (let i = 0; i < n; i++) {
    while (hIdx < hits.length && i >= hits[hIdx].at + hits[hIdx].burst.length) hIdx++;

    let ex = 0;
    let knock = 0;
    let sideBias = 0;
    for (let k = hIdx; k < hits.length; k++) {
      const h = hits[k];
      if (i < h.at) break;
      const o = i - h.at;
      if (o < h.burst.length) {
        ex += h.burst[o] * h.gain;
        sideBias = h.side;
        if (o < 110) {
          const e = Math.sin((Math.PI * o) / 110) ** 2;
          knock += stepBiquad(knockBp, (rand() * 2 - 1) * e) * h.gain * (pr === 'soft' ? 0.18 : 0.42 + 0.35 * vel);
        }
      }
    }

    const dampMul = i > durS ? clamp(1 - 0.0018 * Math.min(1, (i - durS) / (0.18 * SR)), 0.9965, 1) : 1;

    let yL = 0, yR = 0;
    for (let c = 0; c < 4; c++) {
      const ch = choir[c];
      // Slight per-string excitation phase/amplitude spread as mezrab hits the 4-string choir
      const s = stepString(ch.st, ch.f, ex * (0.27 + 0.03 * (c % 2)), dampMul);
      const p = clamp(ch.pan + sideBias * 0.3, -0.7, 0.7);
      yL += s * (0.5 - 0.5 * p);
      yR += s * (0.5 + 0.5 * p);
    }

    yL += knock * 0.52;
    yR += knock * 0.48;

    for (let b = 0; b < boxL.length; b++) {
      yL = stepBiquad(boxL[b], yL);
      yR = stepBiquad(boxR[b], yR);
    }

    rawL[i] = stepBiquad(hpL, stepBiquad(toneL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(toneR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.18);

  const regTrim = (440 / Math.max(130, f0)) ** 0.16;
  const gain = (pr === 'tremolo' ? 2.2 : 3.4) * regTrim;
  const fadeIn = Math.max(1, Math.round(0.0005 * SR));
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
