import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Karplus Synth',
  range: [36, 96],
  presets: ['crystal', 'warm', 'bowed'],
};

const PRESETS = {
  crystal: {
    damp: 0.22,
    disp: 0.42,
    detuneCents: 6.5,
    decaySec: 2.2,
    pickPos: 0.19,
    excBright: 1.0,
    bowed: false,
    hallMix: 0.24,
    gain: 0.72,
  },
  warm: {
    damp: 0.48,
    disp: 0.18,
    detuneCents: 4.5,
    decaySec: 1.75,
    pickPos: 0.27,
    excBright: 0.68,
    bowed: false,
    hallMix: 0.18,
    gain: 0.78,
  },
  bowed: {
    damp: 0.34,
    disp: 0.28,
    detuneCents: 7.5,
    decaySec: 2.4,
    pickPos: 0.23,
    excBright: 0.75,
    bowed: true,
    hallMix: 0.28,
    gain: 0.68,
  },
};

function clamp(x, lo, hi) {
  if (!Number.isFinite(x)) return lo;
  return x < lo ? lo : x > hi ? hi : x;
}

function softCeiling(buf, ceiling = 0.86) {
  const knee = ceiling * 0.85;
  const span = ceiling - knee;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const ax = Math.abs(x);
    if (ax > knee) {
      buf[i] = Math.sign(x) * (knee + span * Math.tanh((ax - knee) / span));
    }
  }
}

function createWaveguide(freq, damp, disp, decaySec) {
  const period = SR / freq;
  // Exact phase delay at f0 for the 1-pole LP and 1st-order dispersion allpass in the loop
  const w = (2 * Math.PI * freq) / SR;
  const lpDelay = Math.atan2(damp * Math.sin(w), 1 - damp * Math.cos(w)) / w;
  const dispDelay = (w - 2 * Math.atan2(disp * Math.sin(w), 1 + disp * Math.cos(w))) / w;
  const delayF = Math.max(2.0, period - lpDelay - dispDelay);
  const bufLen = Math.ceil(delayF) + 8;
  const buf = new Float64Array(bufLen);
  const intDel = Math.floor(delayF);
  const frac = delayF - intDel;
  // Allpass fractional delay coefficient (Thiran 1st order)
  const apC = (1 - frac) / (1 + frac);
  const fb = Math.pow(0.001, 1 / Math.max(0.15, decaySec * freq));
  return {
    buf,
    bufLen,
    idx: 0,
    intDel,
    apC,
    apState: 0,
    lpState: 0,
    dispX: 0,
    dispY: 0,
    damp,
    disp,
    fb: clamp(fb, 0.92, 0.9993),
  };
}

function tickWaveguide(wg, exc, fbScale) {
  const readIdx = (wg.idx - wg.intDel + wg.bufLen) % wg.bufLen;
  const raw = wg.buf[readIdx];

  // Fractional delay allpass
  const fracOut = wg.apC * (raw - wg.apState) + wg.buf[(readIdx - 1 + wg.bufLen) % wg.bufLen];
  wg.apState = fracOut;

  // 1-pole loop damping
  const lpOut = wg.lpState + (1 - wg.damp) * (fracOut - wg.lpState);
  wg.lpState = lpOut;

  // Dispersion allpass for crystalline stiffness
  const dispOut = wg.disp * (lpOut - wg.dispY) + wg.dispX;
  wg.dispX = lpOut;
  wg.dispY = dispOut;

  const next = Math.tanh((exc + dispOut * wg.fb * fbScale) * 1.05);
  wg.buf[wg.idx] = next;
  wg.idx = (wg.idx + 1) % wg.bufLen;
  return dispOut;
}

export function render({
  midi = 64,
  velocity = 0.8,
  duration = 1.0,
  seed = 1,
  preset = 'crystal',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'crystal';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.05, 20.0);

  const rand = rng((seed * 48271) ^ (m * 16807) ^ (presetName.charCodeAt(0) * 65537));
  const f0 = midiToHz(m);

  const velAmp = 0.05 + 0.95 * Math.pow(vel, 1.55);
  const velBright = Math.pow(vel, 1.5);

  const relSec = p.bowed ? 0.45 : 0.35;
  const totalN = Math.ceil((dur + relSec + 0.08) * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  // Velocity-modulated loop damping (harder pluck = brighter, less damped)
  const damp = clamp(p.damp * (1.42 - 0.75 * velBright), 0.06, 0.78);
  const detRatio = 2 ** (p.detuneCents / 1200);
  const wgL = createWaveguide(f0 / Math.sqrt(detRatio), damp, p.disp, p.decaySec);
  const wgR = createWaveguide(f0 * Math.sqrt(detRatio), damp * 1.04, p.disp * 0.95, p.decaySec * 1.03);

  // Burst length (~1.5 periods for pluck, continuous for bowed)
  const burstN = Math.max(Math.round(0.004 * SR), Math.round((1.4 * SR) / f0));
  const pickDelay = Math.max(1, Math.round((p.pickPos * SR) / f0));
  const pickBuf = new Float64Array(pickDelay + 2);
  let pickIdx = 0;

  // Exciter lowpass strongly driven by velocity
  const excCut = clamp((360 + 9800 * velBright) * p.excBright, 260, 14000);
  const excLpA = 1 - Math.exp((-2 * Math.PI * excCut) / SR);
  let excLp = 0;

  // Subtle stereo hall early reflections
  const erLen = Math.ceil(0.048 * SR);
  const erL = new Float64Array(erLen);
  const erR = new Float64Array(erLen);
  let erIdx = 0;
  const tapsL = [Math.round(0.013 * SR), Math.round(0.027 * SR), Math.round(0.041 * SR)];
  const tapsR = [Math.round(0.017 * SR), Math.round(0.031 * SR), Math.round(0.045 * SR)];
  let erLpL = 0, erLpR = 0;
  const erLpA = 1 - Math.exp((-2 * Math.PI * 3400) / SR);

  let dcXL = 0, dcYL = 0, dcXR = 0, dcYR = 0;
  const dcR = 1 - (2 * Math.PI * 20) / SR;
  let modPh = rand();

  for (let i = 0; i < totalN; i++) {
    const t = i / SR;
    const gate = i < gateN;

    let exc = 0;
    if (p.bowed) {
      if (gate) {
        const bowAtk = Math.min(1, t / 0.14);
        modPh += 4.2 / SR;
        if (modPh >= 1) modPh -= 1;
        const bowMod = 0.78 + 0.22 * Math.sin(2 * Math.PI * modPh);
        const n = (rand() * 2 - 1) * 0.11 * bowAtk * bowMod;
        excLp += (n - excLp) * excLpA;
        exc = excLp;
      }
    } else if (i < burstN) {
      const env = Math.sin((Math.PI * i) / burstN);
      const imp = i < 6 ? (1 - i / 6) * 0.45 * velBright : 0;
      const n = ((rand() * 2 - 1) * 0.85 + imp) * env;
      excLp += (n - excLp) * excLpA;
      // Pick position comb filter
      pickBuf[pickIdx] = excLp;
      const comb = excLp - 0.65 * pickBuf[(pickIdx - pickDelay + pickBuf.length) % pickBuf.length];
      pickIdx = (pickIdx + 1) % pickBuf.length;
      exc = comb;
    }

    const fbScale = gate ? 1.0 : 0.992;
    const yL = tickWaveguide(wgL, exc, fbScale);
    const yR = tickWaveguide(wgR, exc * 0.96 + (rand() * 2 - 1) * (i < burstN ? 0.04 : 0), fbScale);

    // Subtle stereo cross-blend so mono sum preserves rich dual-line beating
    const mL = (0.76 * yL + 0.24 * yR) * velAmp * p.gain;
    const mR = (0.76 * yR + 0.24 * yL) * velAmp * p.gain;

    const oL = mL - dcXL + dcR * dcYL;
    dcXL = mL;
    dcYL = oL;
    const oR = mR - dcXR + dcR * dcYR;
    dcXR = mR;
    dcYR = oR;

    erL[erIdx] = oL;
    erR[erIdx] = oR;
    const rL =
      0.45 * erR[(erIdx - tapsL[0] + erLen) % erLen] +
      0.35 * erL[(erIdx - tapsL[1] + erLen) % erLen] +
      0.2 * erR[(erIdx - tapsL[2] + erLen) % erLen];
    const rR =
      0.45 * erL[(erIdx - tapsR[0] + erLen) % erLen] +
      0.35 * erR[(erIdx - tapsR[1] + erLen) % erLen] +
      0.2 * erL[(erIdx - tapsR[2] + erLen) % erLen];
    erIdx = (erIdx + 1) % erLen;

    erLpL += (rL - erLpL) * erLpA;
    erLpR += (rR - erLpR) * erLpA;

    L[i] = oL + erLpL * p.hallMix;
    R[i] = oR + erLpR * p.hallMix;
  }

  const fadeInN = Math.min(Math.round(0.001 * SR), totalN);
  const fadeOutN = Math.min(Math.round(0.012 * SR), totalN);
  for (let i = 0; i < fadeInN; i++) {
    const w = i / fadeInN;
    L[i] *= w;
    R[i] *= w;
  }
  for (let i = 0; i < fadeOutN; i++) {
    const w = i / fadeOutN;
    L[totalN - 1 - i] *= w;
    R[totalN - 1 - i] *= w;
  }

  softCeiling(L, 0.86);
  softCeiling(R, 0.86);
  return [L, R];
}
