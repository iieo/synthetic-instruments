import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Sarod',
  range: [40, 81],
  presets: ['pluck', 'meend', 'bright'],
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
  const maxDelay = Math.ceil(SR / Math.max(25, f0 * 0.65)) + 16;
  const buf = new Float64Array(maxDelay);
  const w0 = (2 * Math.PI * f0) / SR;
  const gLP = clamp(0.48 - 0.34 * bright + 0.04 * (rand() - 0.5), 0.06, 0.60);
  const re = 1 - gLP * Math.cos(w0);
  const im = gLP * Math.sin(w0);
  const lpDelay = Math.atan2(im, re) / w0;
  const loopGain = clamp(10 ** (-3 / (Math.max(0.25, t60) * f0)), 0.91, 0.9996);
  return { buf, maxDelay, wp: 0, lpState: 0, gLP, lpDelay, loopGain, dcX: 0, dcY: 0 };
}

function stepString(st, fInst, excite, dampMul) {
  const period = SR / Math.max(25, fInst);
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

function applyStereoER(L, R, wet = 0.16) {
  const n = L.length;
  const tL = [[Math.round(0.010 * SR), 0.35], [Math.round(0.021 * SR), -0.24], [Math.round(0.034 * SR), 0.16]];
  const tR = [[Math.round(0.013 * SR), 0.34], [Math.round(0.025 * SR), -0.22], [Math.round(0.039 * SR), 0.15]];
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
    lpL += 0.52 * (eL - lpL);
    lpR += 0.52 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 57,
  velocity = 0.8,
  duration = 1.8,
  preset = 'pluck',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 57, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.8, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'pluck';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 3266489917 + Math.round(m * 113) * 2654435761 + pr.length * 668265263) >>> 0 || 1);

  const f0 = midiToHz(m);
  const tail = clamp(1.25 * (220 / Math.max(80, f0)) ** 0.3, 0.6, 1.9);
  const n = Math.ceil((dur + tail) * SR);

  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const bright = clamp((pr === 'bright' ? 0.32 : 0.18) + 0.72 * (vel ** 1.15), 0.14, 0.95);

  // Sarod steel strings over goatskin belly have deep resonant mid-long sustain
  const baseT60 = clamp(2.8 * (220 / Math.max(80, f0)) ** 0.38, 0.95, 4.0);
  const dSplit = 2 ** (1.2 / 1200);
  const st1 = makeString(f0 / dSplit, baseT60, bright, rand);
  const st2 = makeString(f0 * dSplit, baseT60 * 0.88, bright * 0.88, rand);

  // Coconut-shell plectrum (java) pluck burst
  const pluckPos = pr === 'bright' ? 0.11 : 0.17 + 0.05 * (1 - vel);
  const pluckDelay = Math.max(2, Math.round((SR / f0) * pluckPos));
  const burstLen = Math.max(14, Math.round((0.0024 + 0.0036 * (1 - vel)) * SR));
  const burst = new Float64Array(burstLen + pluckDelay);
  const rawB = new Float64Array(burstLen);
  const exLp = makeBiquad('lp', clamp(950 + 5400 * (vel ** 1.4) + (pr === 'bright' ? 1400 : 0) + f0 * 1.2, 800, 11500), 0.75);
  const exHp = makeBiquad('hp', 65, 0.7);
  for (let i = 0; i < burstLen; i++) {
    const env = Math.sin((Math.PI * i) / burstLen) ** 1.35;
    rawB[i] = stepBiquad(exHp, stepBiquad(exLp, (rand() * 2 - 1) * env));
  }
  for (let i = 0; i < burst.length; i++) {
    const a = i < burstLen ? rawB[i] : 0;
    const b = i >= pluckDelay && i - pluckDelay < burstLen ? rawB[i - pluckDelay] : 0;
    burst[i] = (a - 0.72 * b) * velAmp;
  }

  // Sympathetic taraf strings (tonic octave, 5th, 2nd octave, 12th) — ringing shimmer!
  const tarafRatios = [1.5, 2.0, 2.5, 3.0, 4.0];
  const tarafs = tarafRatios.map((ratio, idx) => {
    const tf = clamp(f0 * ratio * (1 + (rand() - 0.5) * 0.003), 140, 8200);
    return {
      bp: makeBiquad('bp', tf, 55 + idx * 10),
      gain: (pr === 'bright' ? 0.17 : 0.12) / (1 + idx * 0.35),
      pan: idx % 2 === 0 ? -0.35 : 0.35,
    };
  });

  // Goatskin-covered wooden belly modes (warm drum-like low-mid resonance)
  const skinL = [
    makeBiquad('peak', 128, 3.4, 4.5),
    makeBiquad('peak', 255, 4.0, 4.2),
    makeBiquad('peak', 540, 3.2, 2.6),
    makeBiquad('peak', 1240, 2.8, 2.4),
    makeBiquad('peak', 2650, 2.5, pr === 'bright' ? 3.2 : 1.4),
  ];
  const skinR = [
    makeBiquad('peak', 134, 3.4, 4.3),
    makeBiquad('peak', 268, 4.0, 4.0),
    makeBiquad('peak', 570, 3.2, 2.5),
    makeBiquad('peak', 1310, 2.8, 2.3),
    makeBiquad('peak', 2800, 2.5, pr === 'bright' ? 3.0 : 1.3),
  ];

  // Goatskin thump transient + coconut plectrum click
  const thumpBp = makeBiquad('bp', 145, 2.4);
  const pickBp = makeBiquad('bp', 2600 + 1800 * vel, 1.3);

  const toneFc = clamp(1200 + 5800 * (vel ** 1.45) + (pr === 'bright' ? 1400 : 0) + f0 * 1.1, 1000, 11800);
  const toneL = makeBiquad('lp', toneFc, 0.68);
  const toneR = makeBiquad('lp', toneFc * 1.03, 0.68);
  const hpL = makeBiquad('hp', 52, 0.72);
  const hpR = makeBiquad('hp', 52, 0.72);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);
  const durS = Math.round(dur * SR);

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const ex = i < burst.length ? burst[i] : 0;

    // Pitch contour: fretless metal neck allows expressive 'meend' slide
    let pitchMul = 1 + 0.004 * vel * Math.exp(-t * 34);
    if (pr === 'meend') {
      // Smooth glide up from -2.5 semitones into target pitch + subtle gamaka
      const g = clamp(t / 0.24, 0, 1);
      const slide = -2.5 * (1 - (0.5 - 0.5 * Math.cos(Math.PI * g)));
      const vib = t > 0.24 ? Math.sin(2 * Math.PI * 4.8 * (t - 0.24)) * 0.16 * Math.min(1, (t - 0.24) / 0.22) : 0;
      pitchMul *= 2 ** ((slide + vib) / 12);
    } else {
      // Subtle finger-pressure micro-vibrato on steel fingerboard
      const micro = t > 0.18 ? Math.sin(2 * Math.PI * 4.2 * (t - 0.18)) * 0.04 * Math.min(1, (t - 0.18) / 0.25) : 0;
      pitchMul *= 2 ** (micro / 12);
    }

    const dampMul = i > durS ? clamp(1 - 0.0022 * Math.min(1, (i - durS) / (0.16 * SR)), 0.996, 1) : 1;
    const s1 = stepString(st1, (f0 / dSplit) * pitchMul, ex, dampMul);
    const s2 = stepString(st2, (f0 * dSplit) * pitchMul, ex * 0.72, dampMul);

    const mono = 0.6 * s1 + 0.4 * s2;

    // Sympathetic taraf strings excited by bridge energy
    let tL = 0, tR = 0;
    for (let k = 0; k < tarafs.length; k++) {
      const tr = tarafs[k];
      const v = stepBiquad(tr.bp, mono) * tr.gain;
      tL += v * (0.5 - tr.pan * 0.5);
      tR += v * (0.5 + tr.pan * 0.5);
    }

    // Attack transients: goatskin belly thump + java plectrum click
    let atk = 0;
    if (i < 220) {
      const nVal = rand() * 2 - 1;
      const e1 = Math.sin((Math.PI * i) / 220) ** 1.5;
      atk += stepBiquad(thumpBp, nVal * e1) * velAmp * 0.65;
      if (i < 120) {
        const e2 = Math.sin((Math.PI * i) / 120) ** 2;
        atk += stepBiquad(pickBp, nVal * e2) * velAmp * (0.3 + 0.4 * vel);
      }
    }

    let yL = 0.68 * s1 + 0.32 * s2 + tL + atk * 0.55;
    let yR = 0.34 * s1 + 0.66 * s2 + tR + atk * 0.52;

    for (let b = 0; b < skinL.length; b++) {
      yL = stepBiquad(skinL[b], yL);
      yR = stepBiquad(skinR[b], yR);
    }

    rawL[i] = stepBiquad(hpL, stepBiquad(toneL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(toneR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, 0.17);

  const regTrim = (220 / Math.max(85, f0)) ** 0.16;
  const gain = 2.65 * regTrim;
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
