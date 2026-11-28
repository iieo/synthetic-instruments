import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Cuíca',
  range: [55, 84],
  presets: ['whoop', 'short', 'laugh'],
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
    [Math.round(0.0073 * SR), 0.34],
    [Math.round(0.0149 * SR), 0.25],
    [Math.round(0.0233 * SR), 0.17],
    [Math.round(0.0331 * SR), 0.11],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 4800, 0.7);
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

// Stick-slip bamboo-on-cloth friction stroke driving drumhead + vocal shell formants
function renderStroke(out, startSample, lenSamples, fTarget, bendSemis, vel, rand, gain) {
  const n = out.length;
  const end = Math.min(n, startSample + lenSamples);
  const durS = lenSamples / SR;

  // Drumhead + cylindrical shell vocal formants (give the cuica its nasal "ooo-eeep" voice)
  const f1 = makeBiquad('bp', clamp(fTarget * 1.08, 260, 1450), 3.6);
  const f2 = makeBiquad('bp', clamp(fTarget * 2.15 + 240, 720, 2900), 4.4);
  const f3 = makeBiquad('bp', clamp(fTarget * 3.4 + 480, 1450, 4800), 4.8);
  const clothBp = makeBiquad('bp', 2400 + 2200 * vel, 1.8);
  const gripBp = makeBiquad('bp', clamp(fTarget * 1.6, 450, 2400), 2.5);

  let phase = rand();
  let drift = 0;
  const vibRate = 6.2 + 2.4 * rand();
  const vibPhase = rand() * Math.PI * 2;
  // Stick-slip waveform sharpness scales strongly with velocity (louder = sharper slip = brighter harmonics)
  const slipSharp = 1.4 + 3.4 * vel ** 1.3;
  const overtoneMix = 0.16 + 0.84 * vel ** 1.25;

  for (let i = startSample; i < end; i++) {
    const k = i - startSample;
    const u = k / Math.max(1, lenSamples - 1);
    const t = k / SR;

    // Smooth hand-pressure pitch glide + natural thumb-pressure vibrato & micro-drift
    const glideCurve = 1 - Math.exp(-u * 5.2);
    const releaseDip = u > 0.78 ? -1.4 * ((u - 0.78) / 0.22) ** 2 : 0;
    const vib = Math.sin(2 * Math.PI * vibRate * t + vibPhase) * (0.28 + 0.32 * u) * Math.min(1, u * 3);
    drift = 0.996 * drift + (rand() * 2 - 1) * 0.008;
    const semis = bendSemis * (1 - glideCurve) + releaseDip + vib + drift * 1.8;
    const fInst = clamp(fTarget * 2 ** (semis / 12), 80, SR * 0.35);

    phase += fInst / SR;
    if (phase >= 1) phase -= Math.floor(phase);

    // Asymmetric stick-slip excitation (aligned in phase with fundamental)
    const saw = 1 - 2 * phase;
    const slip = Math.tanh(saw * slipSharp) / Math.tanh(slipSharp);
    const fund = Math.sin(2 * Math.PI * phase);
    const harmonic2 = Math.sin(4 * Math.PI * phase + 0.35) * 0.45 * overtoneMix;
    const harmonic3 = Math.sin(6 * Math.PI * phase + 0.7) * 0.28 * overtoneMix;

    // Wet-cloth friction noise modulated by stick-slip phase
    const white = rand() * 2 - 1;
    const clothNoise = stepBiquad(clothBp, white) * (0.12 + 0.22 * vel) * (0.6 + 0.4 * Math.abs(saw));

    // Initial bamboo stick grip chirp
    const gripEnv = Math.exp(-t / 0.016);
    const grip = stepBiquad(gripBp, white) * gripEnv * 0.38 * (0.4 + 0.8 * vel);

    const exc = fund * 0.58 + slip * 0.52 * overtoneMix + harmonic2 + harmonic3 + clothNoise + grip;

    // Drumhead vocal formant projection
    const body =
      stepBiquad(f1, exc) * 1.15 +
      stepBiquad(f2, exc) * (0.62 + 0.55 * vel) +
      stepBiquad(f3, exc) * (0.22 + 0.58 * vel ** 1.3);

    // Expressive friction stroke envelope (fast grip -> vocal bloom -> smooth lift)
    const atk = Math.min(1, t / Math.min(0.028, durS * 0.16));
    const rel = u > 0.72 ? Math.cos(((u - 0.72) / 0.28) * Math.PI * 0.5) : 1.0;
    const breathMod = 0.88 + 0.12 * Math.sin(2 * Math.PI * vibRate * t + vibPhase + 0.7);
    const env = atk ** 0.75 * rel * breathMod;

    out[i] += (body * 0.82 + exc * 0.18) * env * gain;
  }
}

export function render({ midi = 70, velocity = 0.8, duration = 0.8, seed = 1, preset = 'whoop' } = {}) {
  const pName = meta.presets.includes(preset) ? preset : 'whoop';
  const m = clamp(Number.isFinite(midi) ? midi : 70, meta.range[0], meta.range[1]);
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 0.8, 0.15, 4.0);
  const rand = rng(hashSeed(seed, Math.round(m * 10), pName.charCodeAt(0)));

  const f0 = midiToHz(m) * 2 ** (((rand() - 0.5) * 3.0) / 1200);
  const velAmp = 0.04 + 0.96 * vel ** 1.25;

  let totalSec = clamp(dur, 0.35, 1.15);
  if (pName === 'short') totalSec = Math.min(dur, 0.34);
  if (pName === 'laugh') totalSec = Math.min(Math.max(dur, 0.58), 0.95);

  const n = Math.ceil((totalSec + 0.06) * SR);
  const out = new Float64Array(n);

  if (pName === 'whoop') {
    const strokeLen = Math.round(totalSec * SR);
    renderStroke(out, 0, strokeLen, f0, -3.6 - 0.8 * rand(), vel, rand, 1.0);
  } else if (pName === 'short') {
    const strokeLen = Math.round(totalSec * SR);
    renderStroke(out, 0, strokeLen, f0, -2.2 - 0.6 * rand(), vel, rand, 1.08);
  } else {
    // Classic double-stroke samba "uh-HUH!" cuica laugh
    const s1Len = Math.round(totalSec * 0.34 * SR);
    const gap = Math.round(totalSec * 0.07 * SR);
    const s2Start = s1Len + gap;
    const s2Len = Math.round(totalSec * 0.56 * SR);
    renderStroke(out, 0, s1Len, f0 * 2 ** (-4 / 12), -1.8, vel * 0.82, rand, 0.86);
    renderStroke(out, s2Start, s2Len, f0, -4.5, vel, rand, 1.05);
  }

  // Velocity-coupled spectral brightness filter
  const lpCutoff = clamp(850 + 6800 * vel ** 1.45 + f0 * 0.9, 850, 12500);
  const lp = makeBiquad('lp', lpCutoff, 0.72);
  const hp = makeBiquad('hp', 110, 0.7);
  for (let i = 0; i < n; i++) {
    out[i] = stepBiquad(hp, stepBiquad(lp, out[i])) * velAmp * 0.16;
  }

  addEarlyReflections(out, 0.16);

  const fadeOut = Math.min(n, Math.round(0.025 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.78);
    if (i < 16) s *= i / 16;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
