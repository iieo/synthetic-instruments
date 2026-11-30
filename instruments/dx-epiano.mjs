import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'DX E-Piano',
  range: [36, 96],
  presets: ['tine', 'bell', 'chorus'],
};

const PRESETS = {
  tine: {
    tineRatio: 14.0,
    tineIdx: 2.35,
    tineDec: 0.14,
    bodyIdx: 1.45,
    bodyDec: 0.85,
    shimmerRatio: 1.0,
    shimmerIdx: 0.95,
    shimmerDetune: 1.0022,
    fb: 0.14,
    carDec: 1.65,
    rel: 0.35,
    chorusMix: 0.34,
    chorusRate: 0.9,
    chorusDepth: 0.0024,
    gain: 0.62,
  },
  bell: {
    tineRatio: 14.0,
    tineIdx: 3.4,
    tineDec: 0.32,
    bodyIdx: 1.15,
    bodyDec: 0.65,
    shimmerRatio: 7.0,
    shimmerIdx: 1.55,
    shimmerDetune: 1.003,
    fb: 0.18,
    carDec: 2.1,
    rel: 0.45,
    chorusMix: 0.4,
    chorusRate: 1.15,
    chorusDepth: 0.0028,
    gain: 0.58,
  },
  chorus: {
    tineRatio: 14.0,
    tineIdx: 2.1,
    tineDec: 0.18,
    bodyIdx: 1.65,
    bodyDec: 1.05,
    shimmerRatio: 2.0,
    shimmerIdx: 1.15,
    shimmerDetune: 1.0035,
    fb: 0.16,
    carDec: 1.85,
    rel: 0.42,
    chorusMix: 0.62,
    chorusRate: 1.35,
    chorusDepth: 0.0036,
    gain: 0.6,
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

export function render({
  midi = 64,
  velocity = 0.8,
  duration = 1.0,
  seed = 1,
  preset = 'tine',
} = {}) {
  const presetName = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? preset : 'tine';
  const p = PRESETS[presetName];
  const m = clamp(midi, meta.range[0], meta.range[1]);
  const vel = clamp(velocity, 0.02, 1.0);
  const dur = clamp(duration, 0.05, 20.0);

  const rand = rng((seed * 1103515245) ^ (m * 12345) ^ (presetName.charCodeAt(0) * 997));
  const f0 = midiToHz(m);

  // Nonlinear velocity curve + strong velocity-to-FM-index scaling
  const velAmp = 0.04 + 0.96 * Math.pow(vel, 1.65);
  const velMod = 0.18 + 1.35 * Math.pow(vel, 1.65);

  // Keyboard rate scaling (higher notes decay faster, lower notes longer)
  const keyScale = Math.pow(261.63 / f0, 0.35);
  const tineDec = clamp(p.tineDec * keyScale, 0.05, 0.6);
  const bodyDec = clamp(p.bodyDec * keyScale, 0.25, 2.2);
  const carDec = clamp(p.carDec * keyScale, 0.45, 3.8);

  // Keyboard level scaling for high-ratio tine operator to prevent aliasing on very high notes
  const tineNyqScale = clamp((SR * 0.42 - f0 * p.tineRatio) / (SR * 0.18), 0.12, 1.0);

  const totalN = Math.ceil((dur + p.rel + 0.06) * SR);
  const gateN = Math.floor(dur * SR);

  const L = new Float64Array(totalN);
  const R = new Float64Array(totalN);

  // 6 operators (3 carrier-modulator pairs, DX7 Algorithm 5 style):
  // Pair A: Op1 (carrier 1.0) <- Op2 (modulator 14.0 glassy tine)
  // Pair B: Op3 (carrier 1.0) <- Op4 (modulator 1.0 warm body)
  // Pair C: Op5 (carrier detuned) <- Op6 (modulator shimmer + self-feedback)
  let p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0, p6 = 0;
  let op6Prev = 0;

  const w1 = (2 * Math.PI * f0) / SR;
  const w2 = (2 * Math.PI * f0 * p.tineRatio) / SR;
  const w3 = (2 * Math.PI * f0 * 0.9992) / SR;
  const w4 = (2 * Math.PI * f0 * 1.0) / SR;
  const w5 = (2 * Math.PI * f0 * p.shimmerDetune) / SR;
  const w6 = (2 * Math.PI * f0 * p.shimmerRatio) / SR;

  const tineDecMul = Math.exp(-1 / (tineDec * SR));
  const bodyDecMul = Math.exp(-1 / (bodyDec * SR));
  const carDecMul = Math.exp(-1 / (carDec * SR));
  const relMul = Math.exp(-1 / (p.rel * 0.32 * SR));
  const atkA = 1 - Math.exp(-1 / (0.0018 * SR));

  let envAtk = 0;
  let envCar = 1.0;
  let envTine = 1.0;
  let envBody = 1.0;
  let envRel = 1.0;

  // Stereo chorus
  const maxDel = Math.ceil(0.022 * SR);
  const chBuf = new Float64Array(maxDel);
  let chIdx = 0;
  let chPh1 = rand();
  let chPh2 = (chPh1 + 0.33) % 1;
  let tremPh = rand();

  let lpState = 0;
  const lpA = 1 - Math.exp(-2 * Math.PI * clamp(2800 + 8500 * vel, 1800, 12000) / SR);

  for (let i = 0; i < totalN; i++) {
    const gate = i < gateN;
    envAtk += (1 - envAtk) * atkA;
    envCar *= carDecMul;
    envTine *= tineDecMul;
    envBody *= bodyDecMul;
    if (!gate) envRel *= relMul;

    const env = envAtk * envCar * envRel;

    p1 += w1; p2 += w2; p3 += w3; p4 += w4; p5 += w5; p6 += w6;

    // Pair A: Glassy tine
    const op2 = Math.sin(p2) * (p.tineIdx * velMod * tineNyqScale * envTine);
    const op1 = Math.sin(p1 + op2);

    // Pair B: Warm sine body
    const op4 = Math.sin(p4) * (p.bodyIdx * velMod * (0.28 + 0.72 * envBody));
    const op3 = Math.sin(p3 + op4);

    // Pair C: Detuned harmonic shimmer with feedback
    const op6Raw = Math.sin(p6 + p.fb * op6Prev);
    op6Prev = 0.5 * (op6Prev + op6Raw);
    const op6 = op6Raw * (p.shimmerIdx * velMod * (0.35 + 0.65 * envBody));
    const op5 = Math.sin(p5 + op6);

    // Gentle autopan/tremolo motion
    tremPh += 2.4 / SR;
    if (tremPh >= 1) tremPh -= 1;
    const trem = Math.sin(2 * Math.PI * tremPh);

    const mix = (0.36 * op1 + 0.44 * op3 + 0.32 * op5) * env * velAmp * p.gain;
    lpState += (mix - lpState) * lpA;

    // Stereo BBD chorus
    chBuf[chIdx] = lpState;
    chPh1 += p.chorusRate / SR;
    if (chPh1 >= 1) chPh1 -= 1;
    chPh2 += (p.chorusRate * 1.29) / SR;
    if (chPh2 >= 1) chPh2 -= 1;

    const dL = (0.0058 + p.chorusDepth * Math.sin(2 * Math.PI * chPh1)) * SR;
    const dR = (0.0079 + p.chorusDepth * Math.cos(2 * Math.PI * chPh2)) * SR;

    const readD = (d) => {
      const pos = chIdx - d + maxDel;
      const i0 = Math.floor(pos) % maxDel;
      const i1 = (i0 + 1) % maxDel;
      const frac = pos - Math.floor(pos);
      return chBuf[i0] * (1 - frac) + chBuf[i1] * frac;
    };

    const wL = readD(dL);
    const wR = readD(dR);
    chIdx = (chIdx + 1) % maxDel;

    const dryAmt = 1 - p.chorusMix * 0.35;
    L[i] = (lpState * dryAmt + wL * p.chorusMix) * (1 + 0.08 * trem);
    R[i] = (lpState * dryAmt + wR * p.chorusMix) * (1 - 0.08 * trem);
  }

  const fadeInN = Math.min(Math.round(0.001 * SR), totalN);
  const fadeOutN = Math.min(Math.round(0.01 * SR), totalN);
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
