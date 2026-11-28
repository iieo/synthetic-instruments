import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Mbira',
  range: [45, 84],
  presets: ['buzz', 'clean', 'gourd'],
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
  const tL = [[Math.round(0.008 * SR), 0.34], [Math.round(0.017 * SR), -0.23], [Math.round(0.028 * SR), 0.15]];
  const tR = [[Math.round(0.010 * SR), 0.32], [Math.round(0.020 * SR), -0.22], [Math.round(0.032 * SR), 0.14]];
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
    lpL += 0.56 * (eL - lpL);
    lpR += 0.56 * (eR - lpR);
    oL[i] = L[i] + wet * lpL;
    oR[i] = R[i] + wet * lpR;
  }
  return [oL, oR];
}

export function render({
  midi = 64,
  velocity = 0.8,
  duration = 1.6,
  preset = 'buzz',
  seed = 1,
} = {}) {
  const m = clamp(Number.isFinite(midi) ? midi : 64, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.6, 0.08, 20);
  const pr = meta.presets.includes(preset) ? preset : 'buzz';
  const sd = Math.floor(Number.isFinite(seed) ? seed : 1);
  const rand = rng((sd * 2654435761 + Math.round(m * 89) * 1597334677 + pr.charCodeAt(0) * 2246822519) >>> 0 || 1);

  const f0 = midiToHz(m);
  const tail = clamp(1.15 * (330 / Math.max(100, f0)) ** 0.35, 0.55, 1.8);
  const n = Math.ceil((dur + tail) * SR);

  const velAmp = 0.04 + 0.96 * (vel ** 1.55);
  const baseTau = clamp(0.85 * (330 / Math.max(100, f0)) ** 0.4, 0.32, 1.35);

  // Hand-forged Shona mbira metal tine modes:
  // Symmetrically detuned fundamental doublet (living beat, exact tuning) + octave/12th + cantilever modes
  const dSplit = 0.0008 + 0.0003 * rand();
  const velBrScale = 0.25 + 1.35 * (vel ** 1.35);
  const rawModes = [
    { ratio: 1.0 - dSplit, amp: 0.66, tau: baseTau, pan: -0.12 },
    { ratio: 1.0 + dSplit, amp: 0.64, tau: baseTau * 0.96, pan: 0.16 },
    { ratio: 2.002 + (rand() - 0.5) * 0.008, amp: 0.26 * velBrScale, tau: baseTau * 0.48, pan: 0.14 },
    { ratio: 2.99 + (rand() - 0.5) * 0.02, amp: 0.24 * velBrScale, tau: baseTau * 0.36, pan: -0.20 },
    { ratio: 5.75 + (rand() - 0.5) * 0.12, amp: 0.22 * (vel ** 1.5), tau: baseTau * 0.14, pan: 0.24 },
    { ratio: 9.1 + (rand() - 0.5) * 0.25, amp: 0.14 * (vel ** 1.7), tau: baseTau * 0.06, pan: -0.26 },
  ];

  // Filter out modes above Nyquist and precompute oscillator coefficients
  const modes = rawModes
    .filter((md) => f0 * md.ratio < SR * 0.44)
    .map((md) => {
      const f = f0 * md.ratio;
      const w = (2 * Math.PI * f) / SR;
      const dec = Math.exp(-1 / (md.tau * SR));
      return {
        cosW: Math.cos(w),
        sinW: Math.sin(w),
        dec,
        amp: md.amp,
        panL: 0.5 - 0.5 * md.pan,
        panR: 0.5 + 0.5 * md.pan,
        re: 1,
        im: 0,
      };
    });

  // Hardwood soundboard + calabash gourd (deze) cavity resonances
  const gourdBoost = pr === 'gourd' ? 1.55 : 1.0;
  const bodyL = [
    makeBiquad('peak', 165, 2.6, 3.6 * gourdBoost),
    makeBiquad('peak', 345, 3.2, 3.0 * gourdBoost),
    makeBiquad('peak', 740, 3.2, 2.2),
    makeBiquad('peak', 1580, 2.8, 1.8),
  ];
  const bodyR = [
    makeBiquad('peak', 172, 2.6, 3.4 * gourdBoost),
    makeBiquad('peak', 360, 3.2, 2.8 * gourdBoost),
    makeBiquad('peak', 775, 3.2, 2.1),
    makeBiquad('peak', 1640, 2.8, 1.7),
  ];

  // Bottle-cap / shell sizzle buzzers (machachara)
  const buzzAmt = pr === 'buzz' ? 0.52 : pr === 'gourd' ? 0.20 : 0.0;
  const buzzBp1 = makeBiquad('bp', 3400 + 800 * vel, 2.2);
  const buzzBp2 = makeBiquad('bp', 6200 + 1200 * vel, 2.6);

  // Thumb/nail release click
  const clickBp = makeBiquad('bp', 2800 + 2000 * vel, 1.4);
  const toneFc = clamp((pr === 'gourd' ? 1800 : 2200) + 7500 * (vel ** 1.45), 1400, 14000);
  const toneL = makeBiquad('lp', toneFc, 0.7);
  const toneR = makeBiquad('lp', toneFc * 1.03, 0.7);
  const hpL = makeBiquad('hp', 80, 0.7);
  const hpR = makeBiquad('hp', 80, 0.7);

  const rawL = new Float64Array(n);
  const rawR = new Float64Array(n);

  // Smooth attack ramp (thumb flesh/nail release ~0.8–2.5 ms)
  const atkSamples = Math.max(8, Math.round((0.0022 - 0.0014 * vel) * SR));
  let envTrack = 0;
  const envDecay = Math.exp(-1 / (0.014 * SR));

  for (let i = 0; i < n; i++) {
    const atkEnv = i < atkSamples ? 0.5 - 0.5 * Math.cos((Math.PI * i) / atkSamples) : 1;

    let sL = 0, sR = 0, mono = 0;
    for (let k = 0; k < modes.length; k++) {
      const md = modes[k];
      const nRe = (md.re * md.cosW - md.im * md.sinW) * md.dec;
      const nIm = (md.re * md.sinW + md.im * md.cosW) * md.dec;
      md.re = nRe;
      md.im = nIm;
      const v = nIm * md.amp * atkEnv;
      mono += v;
      sL += v * md.panL;
      sR += v * md.panR;
    }

    // Authentic metallic bottle-cap / shell sizzle buzz driven by tine vibration amplitude
    let buzzL = 0, buzzR = 0;
    if (buzzAmt > 0) {
      const absM = Math.abs(mono);
      envTrack = absM > envTrack ? absM : envTrack * envDecay;
      // Nonlinear chatter: metal caps bounce against board when vibration exceeds threshold
      const drive = Math.max(0, envTrack - 0.06);
      const chatter = drive * (0.55 + 0.45 * Math.abs(Math.sin(i * 0.025 + mono * 7.0)));
      const n1 = rand() * 2 - 1;
      const n2 = rand() * 2 - 1;
      const b1 = stepBiquad(buzzBp1, n1) * chatter;
      const b2 = stepBiquad(buzzBp2, n2) * chatter;
      buzzL = (b1 * 0.7 + b2 * 0.55) * buzzAmt * (0.4 + 0.9 * vel);
      buzzR = (b1 * 0.55 + b2 * 0.7) * buzzAmt * (0.4 + 0.9 * vel);
    }

    // Thumb/nail click on tine release
    let click = 0;
    if (i < 130) {
      const cEnv = Math.sin((Math.PI * i) / 130) ** 2;
      click = stepBiquad(clickBp, (rand() * 2 - 1) * cEnv) * (0.28 + 0.55 * vel);
    }

    let yL = (sL + buzzL + click * 0.45) * velAmp;
    let yR = (sR + buzzR + click * 0.42) * velAmp;

    for (let b = 0; b < bodyL.length; b++) {
      yL = stepBiquad(bodyL[b], yL);
      yR = stepBiquad(bodyR[b], yR);
    }

    rawL[i] = stepBiquad(hpL, stepBiquad(toneL, yL));
    rawR[i] = stepBiquad(hpR, stepBiquad(toneR, yR));
  }

  const [outL, outR] = applyStereoER(rawL, rawR, pr === 'gourd' ? 0.20 : 0.15);

  const gain = pr === 'gourd' ? 0.48 : 0.54;
  const fadeOut = Math.max(1, Math.round(0.04 * SR));

  for (let i = 0; i < n; i++) {
    const env = i >= n - fadeOut ? (n - 1 - i) / fadeOut : 1;
    outL[i] = softCeiling(outL[i] * gain * env);
    outR[i] = softCeiling(outR[i] * gain * env);
  }

  return [outL, outR];
}
