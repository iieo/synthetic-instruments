import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Bass Clarinet',
  range: [34, 72],
  presets: ['chalumeau', 'legato', 'slap'],
};

const TWO_PI = 2 * Math.PI;

function clamp(x, lo, hi) {
  if (!Number.isFinite(x)) return lo;
  return x < lo ? lo : x > hi ? hi : x;
}

function smoothstep(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function makeOnePoleLP(fc) {
  let y = 0;
  let a = 1 - Math.exp((-TWO_PI * clamp(fc, 20, SR * 0.45)) / SR);
  return {
    set(f) {
      a = 1 - Math.exp((-TWO_PI * clamp(f, 20, SR * 0.45)) / SR);
    },
    tick(x) {
      y += (x - y) * a;
      return y;
    },
  };
}

function makeOnePoleHP(fc) {
  let x1 = 0;
  let y1 = 0;
  const r = Math.exp((-TWO_PI * clamp(fc, 5, SR * 0.45)) / SR);
  return {
    tick(x) {
      const y = r * (y1 + x - x1);
      x1 = x;
      y1 = y;
      return y;
    },
  };
}

function makeBiquadPeak(fc, q, gainDb) {
  const w0 = (TWO_PI * clamp(fc, 20, SR * 0.45)) / SR;
  const cosw = Math.cos(w0);
  const sinw = Math.sin(w0);
  const A = 10 ** (gainDb / 40);
  const alpha = sinw / (2 * q);
  const a0 = 1 + alpha / A;
  const ib0 = (1 + alpha * A) / a0;
  const ib1 = (-2 * cosw) / a0;
  const ib2 = (1 - alpha * A) / a0;
  const ia1 = (-2 * cosw) / a0;
  const ia2 = (1 - alpha / A) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return {
    tick(x) {
      const y = ib0 * x + ib1 * x1 + ib2 * x2 - ia1 * y1 - ia2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}

function makeBiquadLP(fc, q) {
  let ib0 = 1;
  let ib1 = 0;
  let ib2 = 0;
  let ia1 = 0;
  let ia2 = 0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  function set(f) {
    const w0 = (TWO_PI * clamp(f, 30, SR * 0.45)) / SR;
    const cosw = Math.cos(w0);
    const sinw = Math.sin(w0);
    const alpha = sinw / (2 * q);
    const a0 = 1 + alpha;
    ib0 = ((1 - cosw) * 0.5) / a0;
    ib1 = (1 - cosw) / a0;
    ib2 = ib0;
    ia1 = (-2 * cosw) / a0;
    ia2 = (1 - alpha) / a0;
  }
  set(fc);
  return {
    set,
    tick(x) {
      const y = ib0 * x + ib1 * x1 + ib2 * x2 - ia1 * y1 - ia2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}

function makeWander(rand, rateHz) {
  let y = 0;
  let v = 0;
  const a = Math.exp((-TWO_PI * rateHz) / SR);
  const g = Math.sqrt(1 - a * a) * 1.4;
  return {
    tick() {
      const n = (rand() + rand() + rand() - 1.5) * 1.15;
      v = a * v + g * n;
      y = a * y + (1 - a) * v;
      return clamp(y * 2.2, -1, 1);
    },
  };
}

const PRESETS = {
  chalumeau: {
    atkSec: 0.028,
    bloomSec: 0.11,
    fcLo: 1.15,
    fcHi: 6.2,
    driveBase: 0.8,
    driveSpan: 2.55,
    slap: 0,
    airAmt: 0.022,
    vibCents: 6.5,
    gain: 0.135,
  },
  legato: {
    atkSec: 0.052,
    bloomSec: 0.16,
    fcLo: 1.05,
    fcHi: 5.0,
    driveBase: 0.72,
    driveSpan: 2.2,
    slap: 0,
    airAmt: 0.028,
    vibCents: 7.5,
    gain: 0.145,
  },
  slap: {
    atkSec: 0.012,
    bloomSec: 0.075,
    fcLo: 1.25,
    fcHi: 6.8,
    driveBase: 0.9,
    driveSpan: 2.75,
    slap: 1.0,
    airAmt: 0.024,
    vibCents: 5.5,
    gain: 0.135,
  },
};

export function render({ midi = 53, velocity = 0.8, duration = 1.5, preset = 'chalumeau', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.chalumeau;
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const v = clamp(velocity, 0.05, 1.0);
  const dur = Math.max(0.05, duration);
  const f0 = midiToHz(m);

  const release = 0.085;
  const tail = 0.16;
  const n = Math.round((dur + release + tail) * SR);
  const holdN = Math.round(dur * SR);
  const relN = Math.round(release * SR);

  const rand = rng((seed | 0) * 65537 + Math.round(m * 29) + 5);
  const wanderP = makeWander(rand, 1.4);
  const wanderB = makeWander(rand, 1.2);

  // Register modeling: deep chalumeau (mostly odd harmonics) -> throat/clarion (gradual even harmonics)
  const throat = clamp((m - 52) / 10, 0, 1);
  const clarion = clamp((m - 60) / 8, 0, 1);
  const evenMix = 0.08 + 0.34 * throat + 0.28 * clarion;

  const vibRate = 4.6 + 0.35 * (rand() - 0.5);
  const vibDelay = Math.min(0.3, dur * 0.26);
  const breathRate = 1.5 + 0.5 * rand();
  const breathPh = TWO_PI * rand();

  // Upturned metal bell resonance (~310 Hz) + woody grenadilla bore (~860 Hz) + reed edge (~2100 Hz)
  const bellRes = makeBiquadPeak(315, 1.2, 3.4);
  const woodBody = makeBiquadPeak(860, 1.3, 2.4 - 1.2 * throat);
  const reedPres = makeBiquadPeak(2100, 1.5, 1.8);
  const vBr = v ** 1.75;
  const radLp = makeBiquadLP(clamp(f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr), 180, 6800), 0.6);
  const silkLp = makeOnePoleLP(3600);
  const outHp = makeOnePoleHP(32);
  const airLp = makeOnePoleLP(2800);
  const airHp = makeOnePoleHP(500);
  const slapBp = makeBiquadPeak(420, 2.2, 8);
  const slapLp = makeOnePoleLP(1600);

  const maxH = Math.min(15, Math.floor((SR * 0.42) / f0));
  const atkSec = P.atkSec * (1.15 - 0.25 * v);
  const bloomSec = P.bloomSec * (1.15 - 0.25 * v);
  const velGain = (0.04 + 0.96 * v ** 0.8) * P.gain * (175 / f0) ** 0.18;

  const dry = new Float64Array(n);
  let phase = rand() * TWO_PI;
  let slapPh = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const atk = smoothstep(t / atkSec);
    const rel = i < holdN ? 1 : i < holdN + relN ? 0.5 + 0.5 * Math.cos((Math.PI * (i - holdN)) / relN) : 0;
    const env = atk * rel;
    if (env <= 1e-6 && i >= holdN + relN) continue;

    const bloom = smoothstep(t / bloomSec);
    const vibEnv = i < holdN ? smoothstep((t - vibDelay) / 0.35) : 0;
    const vib = vibEnv * Math.sin(TWO_PI * vibRate * t);
    const wP = wanderP.tick();
    const wB = wanderB.tick();
    const breath = 0.045 * Math.sin(TWO_PI * breathRate * t + breathPh) * smoothstep(t / 0.15);

    // Subtle reed-slap pitch dip if slap preset
    const slapDip = P.slap ? -35 * Math.exp(-t / 0.012) : -5 * Math.exp(-t / 0.014);
    const pitchCents = slapDip + P.vibCents * vib + 1.5 * wP;
    const freq = f0 * 2 ** (pitchCents / 1200);
    phase += (TWO_PI * freq) / SR;
    if (phase >= TWO_PI) phase -= TWO_PI;

    const drive = (P.driveBase + P.driveSpan * vBr) * (0.42 + 0.58 * bloom) * (1 + 0.1 * vib + 0.08 * wB + breath);
    const c1 = Math.cos(phase);
    const s1 = Math.sin(phase);
    let sPrev2 = 0;
    let sPrev1 = s1;
    let oddSig = 1.15 * s1;
    let evenSig = 0;
    const bright = (0.14 + 0.86 * vBr) * (0.42 + 0.58 * bloom);
    let decay = bright;
    const step = 0.58 + 0.25 * v - 0.1 * throat;
    for (let h = 2; h <= maxH; h++) {
      const sh = 2 * c1 * sPrev1 - sPrev2;
      sPrev2 = sPrev1;
      sPrev1 = sh;
      if ((h & 1) === 1) oddSig += decay * sh;
      else evenSig += decay * 0.72 * sh;
      decay *= step;
    }
    // Cylindrical reed: symmetric clipping enhances odd harmonics, plus register-dependent even harmonics
    const reed = Math.tanh(oddSig * 0.5 * drive) + evenMix * Math.tanh(evenSig * 0.48 * drive);

    const nz = rand() * 2 - 1;
    const air = airLp.tick(airHp.tick(nz)) * (P.airAmt * (0.5 + 0.5 * v) + 0.16 * Math.exp(-t / 0.02));

    let slapSig = 0;
    if (P.slap && t < 0.06) {
      const slapFreq = f0 * (1.2 + 1.4 * Math.exp(-t / 0.008));
      slapPh += (TWO_PI * slapFreq) / SR;
      const popEnv = Math.exp(-t / 0.011);
      slapSig = P.slap * slapLp.tick(slapBp.tick(Math.sin(slapPh) * 0.85 + nz * 0.45)) * popEnv * (0.4 + 0.6 * v) * 0.9;
    }

    if ((i & 31) === 0) {
      const throatTrim = 1 - 0.18 * throat;
      const dynFc = f0 * (P.fcLo + (P.fcHi - P.fcLo) * vBr * throatTrim * (0.4 + 0.6 * bloom)) * (1 + 0.12 * vib + 0.08 * wB);
      radLp.set(clamp(dynFc, 175, 6800));
    }

    let o = (reed + air) * env * (0.3 + 0.7 * bloom) + slapSig;
    o = reedPres.tick(woodBody.tick(bellRes.tick(o)));
    o = silkLp.tick(radLp.tick(outHp.tick(o)));
    o *= 1 + 0.08 * vib + 0.06 * wB + breath;
    dry[i] = o * velGain;
  }

  const d1 = Math.round(0.01 * SR);
  const d2 = Math.round(0.019 * SR);
  const d3 = Math.round(0.03 * SR);
  const d4 = Math.round(0.041 * SR);
  const erLp = makeOnePoleLP(2100);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r1 = i >= d1 ? dry[i - d1] : 0;
    const r2 = i >= d2 ? dry[i - d2] : 0;
    const r3 = i >= d3 ? dry[i - d3] : 0;
    const r4 = i >= d4 ? dry[i - d4] : 0;
    const wet = erLp.tick(0.48 * r1 - 0.36 * r2 + 0.28 * r3 - 0.2 * r4);
    const s = dry[i] + 0.16 * wet;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.1 * Math.tanh((Math.abs(s) - 0.82) / 0.1)) : s;
  }

  const fadeIn = Math.min(28, n);
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.round(0.014 * SR), n);
  for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;

  return out;
}
