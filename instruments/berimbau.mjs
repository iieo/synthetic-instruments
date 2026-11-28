import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Berimbau',
  range: [43, 67],
  presets: ['open', 'buzz', 'muted'],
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

// Fast state-variable filter for smooth time-varying calabash gourd wah resonance
function makeSVF() {
  return { lp: 0, bp: 0, hp: 0 };
}

function stepSVF(svf, x, fc, q) {
  const f = 2 * Math.sin((Math.PI * clamp(fc, 60, SR * 0.35)) / SR);
  const damp = 1 / Math.max(0.5, q);
  svf.hp = x - svf.lp - damp * svf.bp;
  svf.bp += f * svf.hp;
  svf.lp += f * svf.bp;
  return svf.bp;
}

function softCeiling(x, thresh = 0.84, maxVal = 0.91) {
  const a = Math.abs(x);
  if (a <= thresh) return x;
  const span = maxVal - thresh;
  return Math.sign(x) * (thresh + span * Math.tanh((a - thresh) / span));
}

function makeWire(f0, t60, bright, rand) {
  const maxDelay = Math.ceil(SR / Math.max(30, f0 * 0.85)) + 16;
  const buf = new Float64Array(maxDelay);
  const w0 = (2 * Math.PI * f0) / SR;
  const gLP = clamp(0.36 - 0.28 * bright + 0.04 * (rand() - 0.5), 0.04, 0.52);
  const re = 1 - gLP * Math.cos(w0);
  const im = gLP * Math.sin(w0);
  const lpDelay = Math.atan2(im, re) / w0;
  const loopGain = clamp(10 ** (-3 / (Math.max(0.12, t60) * f0)), 0.86, 0.9994);
  return { buf, maxDelay, wp: 0, lpState: 0, gLP, lpDelay, loopGain, dcX: 0, dcY: 0 };
}

function stepWire(st, fInst, excite, dampMul, buzzDrive) {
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
  let del = ((c3 * frac + c2) * frac + c1) * frac + c0;

  // Nonlinear dobrão stone buzz inside wire reflection for 'buzz' (chiado) preset
  if (buzzDrive > 0) {
    const absD = Math.abs(del);
    if (absD > 0.06) {
      del = del - buzzDrive * 0.22 * (del - Math.sign(del) * 0.06);
    }
  }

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

function applyStereoER(L, R, wet = 0.15) {
  const n = L.length;
  const tL = [[Math.round(0.008 * SR), 0.34], [Math.round(0.017 * SR), -0.22], [Math.round(0.028 * SR), 0.14]];
  const tR = [[Math.round(0.010 * SR), 0.32], [Math.round(0.020 * SR), -0.21], [Math.round(0.032 * SR), 0.13]];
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
    lpL += 0.54 * (eL - lpL);
    lpR += 0.54 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 55,
  velocity = 0.8,
  duration = 1.4,
  preset = 'open',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 55, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.4, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'open';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 1597334677 + Math.round(m * 101) * 2654435761 + pr.charCodeAt(0) * 3266489917) >>> 0 || 1);

  const f0 = midiToHz(m);
  const tail = pr === 'muted' ? 0.35 : 0.9;
  const n = Math.ceil((dur + tail) * SR);

  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const bright = clamp((pr === 'buzz' ? 0.34 : 0.22) + 0.72 * (vel ** 1.15), 0.14, 0.96);

  const baseT60 = pr === 'muted' ? 0.34 : pr === 'buzz' ? 0.92 : 2.25;
  const dSplit = 2 ** (1.4 / 1200);
  const w1 = makeWire(f0 / dSplit, baseT60, bright, rand);
  const w2 = makeWire(f0 * dSplit, baseT60 * 0.86, bright * 0.88, rand);

  // Wooden baqueta stick strike excitation
  const strikeDelay = Math.max(2, Math.round((SR / f0) * 0.16));
  const burstLen = Math.max(12, Math.round((0.0016 + 0.0022 * (1 - vel)) * SR));
  const rawB = new Float64Array(burstLen);
  const exLp = makeBiquad('lp', clamp(1200 + 6800 * (vel ** 1.4) + f0 * 1.4, 900, 12000), 0.8);
  const exHp = makeBiquad('hp', 85, 0.7);
  for (let i = 0; i < burstLen; i++) {
    const env = Math.sin((Math.PI * i) / burstLen) ** 1.3;
    rawB[i] = stepBiquad(exHp, stepBiquad(exLp, (rand() * 2 - 1) * env));
  }
  const burst = new Float64Array(burstLen + strikeDelay);
  for (let i = 0; i < burst.length; i++) {
    const a = i < burstLen ? rawB[i] : 0;
    const b = i >= strikeDelay && i - strikeDelay < burstLen ? rawB[i - strikeDelay] : 0;
    burst[i] = (a - 0.78 * b) * velAmp;
  }

  // Calabash gourd resonant wah-filter (SVF bandpass) + second gourd formant
  const wahL = makeSVF();
  const wahR = makeSVF();
  const gourd2L = makeSVF();
  const gourd2R = makeSVF();

  // Baqueta wood-on-wire click + caxixi woven basket rattle
  const stickBp = makeBiquad('bp', 2400 + 1600 * vel, 2.2);
  const caxixiBp = makeBiquad('bp', 5800 + 1800 * vel, 1.5);
  const buzzBp = makeBiquad('bp', 3200 + 1400 * vel, 1.8);

  const toneFc = clamp(1200 + 6200 * (vel ** 1.45) + f0 * 1.1, 1000, 11800);
  const toneL = makeBiquad('lp', toneFc, 0.7);
  const toneR = makeBiquad('lp', toneFc * 1.03, 0.7);
  const hpL = makeBiquad('hp', 72, 0.72);
  const hpR = makeBiquad('hp', 72, 0.72);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const durS = Math.round(dur * SR);
  const buzzDrive = pr === 'buzz' ? 0.65 + 0.35 * vel : 0;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const ex = i < burst.length ? burst[i] : 0;
    const pitchMul = 1 + 0.008 * vel * Math.exp(-t * 40);
    const dampMul = i > durS ? clamp(1 - 0.003 * Math.min(1, (i - durS) / (0.12 * SR)), 0.994, 1) : 1;

    const s1 = stepWire(w1, (f0 / dSplit) * pitchMul, ex, dampMul, buzzDrive);
    const s2 = stepWire(w2, (f0 * dSplit) * pitchMul, ex * 0.65, dampMul, buzzDrive * 0.7);

    // Expressive calabash gourd wah sweep (opening/closing gourd against belly)
    let wahFreq = 460;
    if (pr === 'open') {
      // Opens smoothly from belly -> bright vocal 'waaah' -> settles back
      const sweep = Math.sin(Math.PI * clamp(t / 0.65, 0, 1)) ** 0.85;
      const flutter = 0.08 * Math.sin(2 * Math.PI * 3.8 * t);
      wahFreq = 340 + (620 + 260 * vel) * (sweep + flutter);
    } else if (pr === 'buzz') {
      const sweep = 0.5 - 0.5 * Math.cos(2 * Math.PI * clamp(t / 0.55, 0, 1));
      wahFreq = 420 + (540 + 240 * vel) * sweep;
    } else {
      wahFreq = 360 + 220 * Math.exp(-t * 10);
    }
    const wahQ = pr === 'muted' ? 2.4 : 4.2;

    const g1L = stepSVF(wahL, s1, wahFreq, wahQ);
    const g1R = stepSVF(wahR, s2, wahFreq * 1.03, wahQ);
    const g2L = stepSVF(gourd2L, s1, wahFreq * 2.15, 3.2);
    const g2R = stepSVF(gourd2R, s2, wahFreq * 2.22, 3.2);

    // Metallic chiado stone buzz sizzle
    let chiado = 0;
    if (pr === 'buzz') {
      const env = Math.exp(-t * 5.2) * velAmp;
      const rawBuzz = Math.tanh(s1 * 6.0) * 0.35 + (rand() * 2 - 1) * Math.abs(s1) * 1.2;
      chiado = stepBiquad(buzzBp, rawBuzz) * (0.5 + 0.5 * vel) * (0.4 + 0.6 * env);
    }

    // Wooden baqueta click + subtle caxixi seed rattle on strike
    let stick = 0;
    if (i < 120) {
      const e = Math.sin((Math.PI * i) / 120) ** 2;
      stick = stepBiquad(stickBp, (rand() * 2 - 1) * e) * velAmp * (0.45 + 0.4 * vel);
    }
    let caxixi = 0;
    if (t < 0.095) {
      // Caxixi basket shake peaks shortly after baqueta strike
      const cEnv = Math.sin(Math.PI * clamp(t / 0.095, 0, 1)) ** 1.4 * Math.exp(-t * 14);
      caxixi = stepBiquad(caxixiBp, (rand() * 2 - 1) * cEnv) * velAmp * (0.22 + 0.32 * vel);
    }

    const yL = 0.55 * s1 + 0.20 * s2 + 1.15 * g1L + 0.42 * g2L + chiado * 0.7 + stick * 0.5 + caxixi * 0.45;
    const yR = 0.25 * s1 + 0.50 * s2 + 1.15 * g1R + 0.42 * g2R + chiado * 0.65 + stick * 0.45 + caxixi * 0.65;

    rawL[i] = stepBiquad(hpL, stepBiquad(toneL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(toneR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.15);

  const gain = pr === 'muted' ? 2.85 : 2.85;
  const fadeIn = Math.max(1, Math.round(0.0005 * SR));
  const fadeOut = Math.max(1, Math.round(0.035 * SR));

  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < fadeIn) env = i / fadeIn;
    else if (i >= n - fadeOut) env = (n - 1 - i) / fadeOut;
    outL[i] = softCeiling(outL[i] * gain * env);
    outR[i] = softCeiling(outR[i] * gain * env);
  }

  return [outL, outR];
}
