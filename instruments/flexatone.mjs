import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Flexatone & Singing Saw',
  range: [60, 96],
  presets: ['flexatone', 'saw', 'wobble'],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashSeed(seed, a, b) {
  let h = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (a >>> 0), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (b >>> 0), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0 || 1;
}

function makeBiquad(type, freq, q) {
  const f = clamp(freq, 20, SR * 0.45);
  const w0 = (2 * Math.PI * f) / SR;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.1, q));
  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  if (type === 'lp') {
    b0 = (1 - cos) * 0.5;
    b1 = 1 - cos;
    b2 = (1 - cos) * 0.5;
  } else if (type === 'hp') {
    b0 = (1 + cos) * 0.5;
    b1 = -(1 + cos);
    b2 = (1 + cos) * 0.5;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
  };
}

function stepBiquad(st, x) {
  const y = st.b0 * x + st.b1 * st.x1 + st.b2 * st.x2 - st.a1 * st.y1 - st.a2 * st.y2;
  st.x2 = st.x1;
  st.x1 = x;
  st.y2 = st.y1;
  st.y1 = y;
  return y;
}

function softCeiling(x, thresh) {
  const ax = Math.abs(x);
  if (ax <= thresh) return x;
  const over = ax - thresh;
  const head = 0.9 - thresh;
  return Math.sign(x) * (thresh + head * Math.tanh(over / head));
}

function addEarlyReflections(buf, wet) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0081 * SR), 0.36],
    [Math.round(0.0163 * SR), 0.27],
    [Math.round(0.0257 * SR), 0.19],
    [Math.round(0.0373 * SR), 0.13],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 5400, 0.7);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let t = 0; t < taps.length; t++) {
      const idx = i - taps[t][0];
      if (idx >= 0) s += buf[idx] * taps[t][1];
    }
    ref[i] = stepBiquad(lp, s);
  }
  for (let i = 0; i < n; i++) buf[i] += ref[i] * wet;
}

export function render({ midi = 78, velocity = 0.8, duration = 1.2, seed = 1, preset = 'flexatone' } = {}) {
  const pName = meta.presets.includes(preset) ? preset : 'flexatone';
  const m = clamp(Number.isFinite(midi) ? midi : 78, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.2, 0.2, 6.0);
  const rand = rng(hashSeed(seed, Math.round(m * 10), pName.charCodeAt(0)));

  const f0 = midiToHz(m) * 2 ** (((rand() - 0.5) * 2.2) / 1200);
  const velAmp = 0.03 + 0.97 * vel ** 1.55;
  const ringSec = pName === 'saw' ? 0.38 : 0.45;
  const nOn = Math.round(dur * SR);
  const n = nOn + Math.round(ringSec * SR);
  const out = new Float64Array(n);

  // Spring-steel sheet modal ratios: eerie inharmonic shimmer for flexatone/wobble, sine-rich for singing saw
  const modes =
    pName === 'saw'
      ? [
          [1.0, 1.0, 0.002],
          [2.0, 0.28, 0.003],
          [3.01, 0.16, 0.0045],
          [4.12, 0.09, 0.006],
          [5.35, 0.05, 0.008],
        ]
      : [
          [1.0, 1.0, 0.0035],
          [2.18, 0.42, 0.0055],
          [3.56, 0.28, 0.0075],
          [5.14, 0.19, 0.01],
          [6.82, 0.12, 0.013],
        ];

  const phasesA = modes.map(() => rand() * Math.PI * 2);
  const phasesB = modes.map(() => rand() * Math.PI * 2);
  const modeEnv = modes.map(() => 0);

  // Pre-schedule wooden ball rattle strikes for flexatone & wobble
  const hits = [];
  if (pName !== 'saw') {
    const rattleHz = pName === 'wobble' ? 14.5 + 3.5 * vel : 17.0 + 4.5 * vel;
    let t = 0;
    let idx = 0;
    while (t < dur - 0.02) {
      const pos = Math.round(t * SR);
      const strength = idx === 0 ? 1.0 : 0.62 + 0.38 * rand();
      hits.push({ pos, strength });
      const step = (1 / rattleHz) * (0.88 + 0.24 * rand());
      t += step;
      idx++;
    }
  }

  let hitIdx = 0;
  const clickBp = makeBiquad('bp', 3600 + 2200 * vel, 2.8);
  const bowBp = makeBiquad('bp', clamp(f0 * 2.4, 1400, 6800), 2.2);
  const vibRate = pName === 'saw' ? 5.6 + 0.8 * rand() : pName === 'wobble' ? 4.2 + 0.6 * rand() : 6.8 + 1.2 * rand();
  const vibPhase = rand() * Math.PI * 2;
  let clickBurst = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const u = clamp(i / Math.max(1, nOn), 0, 1);

    // Trigger wooden ball strikes on flexatone/wobble
    if (pName !== 'saw') {
      while (hitIdx < hits.length && hits[hitIdx].pos === i) {
        const str = hits[hitIdx].strength;
        for (let k = 0; k < modes.length; k++) {
          const velMode = k === 0 ? 1.0 : 0.12 + 0.88 * vel ** (0.65 + k * 0.42);
          modeEnv[k] = Math.min(1.4, modeEnv[k] + str * velMode * (k === 0 ? 0.55 : 0.48));
        }
        clickBurst += str * (0.35 + 0.85 * vel);
        hitIdx++;
      }
    }

    // Pitch bend contour of the flexible spring-steel sheet
    let semis = 0;
    if (pName === 'flexatone') {
      // Eerie upward thumb bend into target pitch + slight shimmer vibrato
      const glide = -1.8 * Math.exp(-t / 0.12);
      const vib = Math.sin(2 * Math.PI * vibRate * t + vibPhase) * 0.32 * Math.min(1, t * 4);
      semis = glide + vib;
    } else if (pName === 'saw') {
      // Haunting singing-saw slide + wide expressive hand-flex vibrato
      const glide = -1.4 * Math.exp(-t / 0.16);
      const vibDepth = 0.28 + 0.24 * Math.min(1, t / 0.35);
      const vib = Math.sin(2 * Math.PI * vibRate * t + vibPhase) * vibDepth;
      semis = glide + vib;
    } else {
      // Dramatic spring-steel wobble: deep oscillating thumb flex
      const sweep = Math.sin(2 * Math.PI * 2.1 * t) * 2.1 * Math.exp(-t * 0.45);
      const vib = Math.sin(2 * Math.PI * vibRate * t + vibPhase) * 0.55;
      semis = sweep + vib;
    }

    const fInst = clamp(f0 * 2 ** (semis / 12), 100, SR * 0.4);
    let sample = 0;

    if (pName === 'saw') {
      // Bowed steel saw blade: organic bloom envelope + rosin-on-steel air whisper
      const atk = clamp(t / 0.075, 0, 1);
      const rel = i < nOn ? 1.0 : Math.exp(-(i - nOn) / (0.14 * SR));
      const ampVib = 0.86 + 0.14 * Math.sin(2 * Math.PI * vibRate * t + vibPhase + 0.8);
      const env = atk ** 0.8 * rel * ampVib;

      for (let k = 0; k < modes.length; k++) {
        const [ratio, baseAmp, split] = modes[k];
        const f = fInst * ratio;
        if (f > SR * 0.43) continue;
        phasesA[k] += (2 * Math.PI * f) / SR;
        phasesB[k] += (2 * Math.PI * f * (1 + split)) / SR;
        const velMode = k === 0 ? 1.0 : 0.1 + 0.9 * vel ** (0.75 + k * 0.45);
        const sMode = Math.sin(phasesA[k]) * 0.72 + Math.sin(phasesB[k]) * 0.32;
        sample += sMode * baseAmp * velMode * env;
      }

      // Subtle rosin bow-on-steel friction whisper
      const bowEnv = (i < nOn ? Math.min(1, t / 0.03) : Math.exp(-(i - nOn) / (0.04 * SR))) * (0.07 + 0.16 * vel);
      sample += stepBiquad(bowBp, rand() * 2 - 1) * bowEnv;
    } else {
      // Flexatone / wobble: continuously excited metallic blade modes + wooden ball clicks
      for (let k = 0; k < modes.length; k++) {
        const [ratio, baseAmp, split] = modes[k];
        const f = fInst * ratio;
        if (f > SR * 0.43) continue;
        phasesA[k] += (2 * Math.PI * f) / SR;
        phasesB[k] += (2 * Math.PI * f * (1 + split)) / SR;
        const tauMode = (0.24 / (1 + k * 0.55)) * (i < nOn ? 1.0 : 0.75);
        modeEnv[k] *= Math.exp(-1 / (tauMode * SR));
        const sMode = Math.sin(phasesA[k]) * 0.66 + Math.sin(phasesB[k]) * 0.38;
        sample += sMode * baseAmp * modeEnv[k];
      }

      clickBurst *= Math.exp(-1 / (0.0024 * SR));
      sample += stepBiquad(clickBp, rand() * 2 - 1) * clickBurst * 0.52;
    }

    // Subtle overall taper at very end of ring
    const tailFade = u >= 1 ? Math.exp(-(i - nOn) / (0.22 * SR)) : 1.0;
    out[i] = sample * tailFade;
  }

  // Velocity-coupled spectral brightness filter
  const lpCutoff = clamp(1200 + 10800 * vel ** 1.45 + f0 * 0.95, 1200, 15800);
  const lp = makeBiquad('lp', lpCutoff, 0.72);
  const hp = makeBiquad('hp', 140, 0.7);
  const gain = pName === 'saw' ? 0.28 : 0.21;
  for (let i = 0; i < n; i++) {
    out[i] = stepBiquad(hp, stepBiquad(lp, out[i])) * velAmp * gain;
  }

  addEarlyReflections(out, 0.18);

  const fadeOut = Math.min(n, Math.round(0.03 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.78);
    if (i < 12) s *= i / 12;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
