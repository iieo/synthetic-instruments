import { SR, midiToHz, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Hurdy-Gurdy',
  range: [50, 81],
  presets: ['melody', 'drone', 'trompette'],
};

const PRESETS = {
  melody:    { droneGain: 0.0,  buzzGain: 0.0,  wheelMod: 0.12, bright: 1.05, out: 0.19 },
  drone:     { droneGain: 0.30, buzzGain: 0.0,  wheelMod: 0.15, bright: 1.00, out: 0.17 },
  trompette: { droneGain: 0.24, buzzGain: 0.42, wheelMod: 0.22, bright: 1.15, out: 0.16 },
};

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

function hashSeed(seed, midi, preset) {
  let h = (Math.imul(Math.round(seed) | 0, 2654435761) ^ Math.imul(Math.round(midi * 64), 2246822519)) >>> 0;
  for (let i = 0; i < preset.length; i++) {
    h = Math.imul(h ^ preset.charCodeAt(i), 16777619) >>> 0;
  }
  return h || 1;
}

function makeBiquad(type, fc, Q, gainDb = 0) {
  const f = clamp(fc, 20, SR * 0.45);
  const w0 = (2 * Math.PI * f) / SR;
  const cw = Math.cos(w0);
  const sw = Math.sin(w0);
  const alpha = sw / (2 * Math.max(0.1, Q));
  const A = 10 ** (gainDb / 40);
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === 'lp') {
    b0 = (1 - cw) * 0.5; b1 = 1 - cw; b2 = b0;
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (type === 'hp') {
    b0 = (1 + cw) * 0.5; b1 = -(1 + cw); b2 = b0;
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (type === 'bp') {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (type === 'peak') {
    b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A;
  }
  const st = { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
  return (x) => {
    const y = st.b0 * x + st.b1 * st.x1 + st.b2 * st.x2 - st.a1 * st.y1 - st.a2 * st.y2;
    st.x2 = st.x1; st.x1 = x; st.y2 = st.y1; st.y1 = y;
    return y;
  };
}

function softCeiling(x, thresh = 0.78, ceil = 0.91) {
  const ax = Math.abs(x);
  if (ax <= thresh) return x;
  const span = ceil - thresh;
  return Math.sign(x) * (thresh + span * Math.tanh((ax - thresh) / span));
}

function addEarlyReflections(buf, wet = 0.15) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0086 * SR), 0.44],
    [Math.round(0.0164 * SR), -0.34],
    [Math.round(0.0260 * SR), 0.26],
    [Math.round(0.0372 * SR), -0.18],
  ];
  const lp = makeBiquad('lp', 2900, 0.7);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let t = 0; t < taps.length; t++) {
      const idx = i - taps[t][0];
      if (idx >= 0) r += buf[idx] * taps[t][1];
    }
    out[i] = buf[i] + wet * lp(r);
  }
  return out;
}

export function render({ midi = 65, velocity = 0.8, duration = 1.5, preset = 'melody', seed = 1 } = {}) {
  const P = PRESETS[preset] || PRESETS.melody;
  const m = clamp(Number.isFinite(midi) ? midi : 65, meta.range[0], meta.range[1]);
  const v = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const dur = clamp(Number.isFinite(duration) ? duration : 1.5, 0.05, 15.0);
  const r = rng(hashSeed(seed, m, preset));

  const f0 = midiToHz(m);
  const regNorm = (m - 50) / 31;
  const nHold = Math.round(dur * SR);
  const nRel = Math.round(0.11 * SR);
  const nTotal = nHold + nRel + Math.round(0.06 * SR);

  // Dual chanterelle melody strings slightly detuned (typical French/German hurdy-gurdy)
  const chanDetune = 2.6 + 1.4 * r();
  const chanStrings = [
    { ratio: 2 ** (-chanDetune * 0.5 / 1200), phase: r() * 0.4, gain: 0.56 },
    { ratio: 2 ** (chanDetune * 0.5 / 1200),  phase: r() * 2 * Math.PI, gain: 0.44 },
  ];

  // Reedy, nasal wheel-bowed chanterelle harmonic spectrum
  const maxH = 16;
  const hWeights = new Float64Array(maxH);
  for (let k = 1; k <= maxH; k++) {
    if (f0 * k > SR * 0.43) break;
    const tilt = 1.04 - 0.40 * v;
    hWeights[k - 1] = 1 / (k ** tilt);
  }

  // Lute-shaped wooden hurdy-gurdy body formants + wheel rosin & chien buzz filters
  const hp = makeBiquad('hp', 85, 0.72);
  const body1 = makeBiquad('peak', 215, 2.4, 3.2);
  const body2 = makeBiquad('peak', 450, 2.6, 3.0);
  const nasal = makeBiquad('peak', 1050, 2.2, 3.8 + 1.8 * v);
  const topRes = makeBiquad('peak', 2150, 1.9, 2.5 + 1.8 * v);
  const velLp = makeBiquad('lp', clamp((1450 + 5400 * (v ** 1.65)) * P.bright * (0.88 + 0.25 * regNorm), 1000, 11000), 0.74);

  const rosinBp = makeBiquad('bp', 3100, 0.85);
  const keyBp = makeBiquad('bp', 1650, 1.4);
  const chienBp1 = makeBiquad('bp', 1480, 2.8);
  const chienBp2 = makeBiquad('bp', 2650, 3.2);

  // Wheel rotation rate (~2.1 Hz) imparts periodic amplitude, timbre, and tiny pitch wobble
  const wheelRate = 1.95 + 0.45 * r();
  const wheelPh = r() * 2 * Math.PI;
  const buzzRate = wheelRate * 2; // 2 coup-de-poignet accents per crank turn
  const atkTime = 0.032 - 0.014 * v;
  const keyLen = Math.round(0.008 * SR);

  let drone1Ph = r() * 2 * Math.PI; // Tonic octave below (f0 / 2)
  let drone2Ph = r() * 2 * Math.PI; // Fifth bourdon (f0 * 0.75)
  let drift = 0;

  const velGain = (0.022 + 0.978 * (v ** 1.50)) * P.out;
  const raw = new Float64Array(nTotal);

  for (let i = 0; i < nTotal; i++) {
    const t = i / SR;

    // Envelope with crisp wooden tangent onset
    let env = 1.0;
    if (t < atkTime) {
      const u = t / atkTime;
      env = 0.30 * Math.min(1, t / 0.006) + 0.70 * (0.5 - 0.5 * Math.cos(Math.PI * u));
    } else if (i >= nHold) {
      const u = clamp((i - nHold) / nRel, 0, 1);
      env = 0.5 + 0.5 * Math.cos(Math.PI * u);
    }

    // Rosined wheel rotation micro-modulation
    drift = 0.9992 * drift + 0.0008 * (r() * 2 - 1);
    const wheelWave = Math.sin(2 * Math.PI * wheelRate * t + wheelPh);
    const wheelAmp = 1 + P.wheelMod * wheelWave + 0.06 * drift;
    const wheelPitch = 2 ** ((2.6 * wheelWave + 12 * drift) / 1200);

    // Chanterelle melody strings
    let chan = 0;
    for (let si = 0; si < chanStrings.length; si++) {
      const st = chanStrings[si];
      const instF = f0 * st.ratio * wheelPitch;
      st.phase += (2 * Math.PI * instF) / SR;
      if (st.phase > 2 * Math.PI) st.phase -= 2 * Math.PI;
      const c1 = Math.cos(st.phase);
      const s1 = Math.sin(st.phase);
      let ck = c1, sk = s1;
      let ss = 0;
      for (let k = 0; k < maxH; k++) {
        const w = hWeights[k];
        if (w > 0) ss += w * sk;
        const nck = ck * c1 - sk * s1;
        sk = sk * c1 + ck * s1;
        ck = nck;
      }
      chan += st.gain * ss;
    }

    // Bourdon drone strings (tonic octave below + fifth)
    let drone = 0;
    if (P.droneGain > 0) {
      drone1Ph += (2 * Math.PI * (f0 * 0.5) * wheelPitch) / SR;
      drone2Ph += (2 * Math.PI * (f0 * 0.75) * wheelPitch) / SR;
      if (drone1Ph > 2 * Math.PI) drone1Ph -= 2 * Math.PI;
      if (drone2Ph > 2 * Math.PI) drone2Ph -= 2 * Math.PI;
      const d1 = Math.sin(drone1Ph) + 0.62 * Math.sin(2 * drone1Ph) + 0.42 * Math.sin(3 * drone1Ph) + 0.25 * Math.sin(4 * drone1Ph);
      const d2 = Math.sin(drone2Ph) + 0.55 * Math.sin(2 * drone2Ph) + 0.30 * Math.sin(3 * drone2Ph);
      drone = P.droneGain * (0.65 * d1 + 0.35 * d2);
    }

    // Rhythmic buzzing chien / trompette bridge (rattle triggered on crank accents)
    const wn = r() * 2 - 1;
    let buzz = 0;
    if (P.buzzGain > 0) {
      const pulsePhase = (buzzRate * t) % 1;
      const pulse = Math.exp(-pulsePhase / 0.16) * (0.35 + 0.65 * v);
      // Asymmetric buzzing rattle driven by drone oscillation + wood rattle noise
      const rattleCarrier = Math.sin(drone1Ph * 2) > 0.1 ? 1.0 : -0.35;
      const rawBuzz = (0.55 * rattleCarrier + 0.45 * wn) * pulse;
      buzz = P.buzzGain * (chienBp1(rawBuzz) + 0.85 * chienBp2(rawBuzz)) * 2.2;
    }

    // Wheel rosin grit + wooden tangent click
    const rosin = (0.055 + 0.05 * v) * rosinBp(wn) * env * wheelAmp;
    let click = 0;
    if (i < keyLen) {
      click = 0.18 * (0.4 + 0.6 * v) * keyBp(wn) * Math.sin((Math.PI * i) / keyLen) ** 2;
    }

    const combined = (chan + drone) * env * wheelAmp + buzz * env + rosin + click;
    const bodyOut = velLp(topRes(nasal(body2(body1(hp(Math.tanh(combined * 0.85)))))));
    raw[i] = bodyOut * velGain;
  }

  const wet = addEarlyReflections(raw, 0.15);
  const fadeOut = Math.round(0.018 * SR);
  for (let i = 0; i < nTotal; i++) {
    let s = wet[i];
    if (i >= nTotal - fadeOut) {
      const u = (nTotal - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    wet[i] = softCeiling(s);
  }
  wet[0] = 0;
  return wet;
}
