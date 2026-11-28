import { SR, rng } from '../lib/audio.mjs';
import { clamp, noteSeed, ceilPeak } from './synth/dsp.mjs';
import { addMode, hertzPulse } from './mallets/core.mjs';
import { biquad, edges, trimTail } from './drums/dsp.mjs';
import { membraneModes, besselJ } from './drums/membrane.mjs';
import { jinglePair } from './tambourine/jingles.mjs';

export const meta = {
  name: 'Tambourine',
  voices: ['hit', 'shake', 'thumb-roll', 'headless'],
  jingleTypes: ['steel', 'brass'],
};

// Goatskin head, 25 cm, tension set for f01 = 280 Hz. Frame with hand: effective mass, hand
// spring and damping.
const HEAD = { a: 0.125, sigma: 0.28, f01: 280, maxRatio: 9 };
const FRAME = { M: 0.55, fHand: 5, zeta: 0.5, modes: [[410, 0.05], [930, 0.035], [1650, 0.025], [2480, 0.02]] };
// Five slots with two pairs each. Disc mass (kg), free play along the pin (m), restitution against
// the wood and against the other disc, friction on the pin, first mode (Hz), its T60 and a level
// trim that keeps both kinds equally loud.
const JINGLES = {
  steel: { m: 0.004, play: 0.006, eW: 0.35, eD: 0.6, mu: 0.25, f1: [3300, 4600], t60: 0.32, g: 1 },
  brass: { m: 0.0045, play: 0.006, eW: 0.3, eD: 0.5, mu: 0.3, f1: [2600, 3700], t60: 0.22, g: 0.75 },
};
const PAIRS = 10;
// Disc modes above this are left out: air absorption and the soft edges of the cup take them anyway.
const F_TOP = 16000;
// Cupped disc: mode ratios and weights of what reaches the listener.
const DISC = { ratios: [1, 1.52, 2.07, 2.71, 3.38, 4.18], w: [1, 0.85, 0.75, 0.6, 0.5, 0.4] };
const LEN = { hit: 0.95, shake: 1.25, 'thumb-roll': 1.9, headless: 0.85 };
// Jingles relative to the head, and the fixed output scale with transparent ceiling protection.
const G_JINGLE = 0.16, OUT_GAIN = 0.024;

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`tambourine: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function pick(name, v, def, list) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'string' || !list.includes(v)) throw new Error(`tambourine: unknown ${name} "${String(v)}" (${list.join(', ')})`);
  return v;
}

function halfSine(buf, i0, T, J) {
  const nT = Math.max(2, Math.round(T * SR));
  for (let i = 0; i < nT && i0 + i < buf.length; i++) buf[i0 + i] += (J * Math.PI / (2 * nT)) * Math.sin((Math.PI * (i + 0.5)) / nT);
}

// Head modes driven by the force signal F at radius rho (fraction of a). Returns the radiated sound
// and the force the head puts on the frame (rim reaction of the axisymmetric modes).
function head(F, rho, theta, rand) {
  const n = F.length, { a, sigma, f01, maxRatio } = HEAD;
  const A = Math.PI * a * a, out = new Float64Array(n), react = new Float64Array(n);
  for (const md of membraneModes(maxRatio)) {
    const f = f01 * md.ratio * (1 + 0.006 * (2 * rand() - 1));
    if (f > 0.42 * SR) continue;
    const Jm1 = besselJ(md.m + 1, md.j);
    const mk = sigma * A * Jm1 * Jm1 * (md.m === 0 ? 1 : 0.5);
    const phi = besselJ(md.m, md.j * rho) * Math.cos(md.m * theta);
    const w = 2 * Math.PI * f;
    // Skin loses more at high frequencies; the open frame radiates the higher multipoles poorly.
    const tau = 0.22 / Math.sqrt(md.ratio) / 6.91 * (0.9 + 0.2 * rand());
    const rad = [1, 0.5, 0.3, 0.2][Math.min(md.m, 3)];
    addMode(out, F, { f, tau, amp: (phi / mk) * rad * 0.02 * w / (2 * Math.PI * f01) });
    if (md.m === 0) {
      // Net volume ∫φ dA = 2πa² J1(j)/j; rim force = −σ ν q̈ ≈ σ ν ω² q.
      const nu = (2 * A * Jm1) / md.j;
      addMode(react, F, { f, tau, amp: (sigma * nu * w * phi) / mk });
    }
  }
  return { out, react };
}

export function render({ voice = 'hit', velocity = 0.8, seed = 1, jingles = 'steel' } = {}) {
  voice = pick('voice', voice, 'hit', meta.voices);
  jingles = pick('jingles', jingles, 'steel', meta.jingleTypes);
  const vel = num('velocity', velocity, 0.8, 0.01, 1);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [], `tambourine-${voice}-${jingles}`));
  const n = Math.round(LEN[voice] * SR);
  const at = (s) => Math.round(s * SR);
  const F = new Float64Array(n);      // force on the head
  const Ff = new Float64Array(n);     // force straight on the frame
  let X = null;                       // prescribed frame displacement (shake)

  if (voice === 'hit') {
    halfSine(F, at(0.004), 0.003 * (1.3 - 0.35 * vel) * vel ** -0.15, 0.1 + 1.75 * vel ** 1.48);
  } else if (voice === 'headless') {
    halfSine(Ff, at(0.004), 0.0022 * (1.3 - 0.35 * vel) * vel ** -0.15, 0.14 + 2.46 * vel ** 1.48);
  } else if (voice === 'thumb-roll') {
    // A moist thumb slides along the head near the rim and sticks and slips 30 to 45 times a second.
    let t = 0.004;
    const rate = 30 + 15 * vel;
    while (t < 1.45) {
      const env = Math.sin(Math.PI * Math.min(1, (t + 0.05) / 1.5)) ** 0.7;
      halfSine(F, at(t), 0.0012, (0.02 + 0.24 * vel ** 1.4) * env * (0.7 + 0.6 * rand()));
      t += (1 / rate) * (0.8 + 0.4 * rand());
    }
  } else {
    // Shaking: the hand moves the frame back and forth along the drum axis and turns round
    // abruptly at both ends, harder the stronger the shake.
    X = new Float64Array(n);
    const fs = 7.5 + 1.5 * vel, A = 0.004 + 0.016 * vel ** 1.35, k = 1 + 3 * vel, span = 0.75, ph = 0.2 * rand();
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const e = t < span ? Math.sin((Math.PI * t) / span) ** 2 : 0;
      X[i] = (A * e * Math.tanh(k * Math.sin(2 * Math.PI * fs * t + ph))) / Math.tanh(k);
    }
  }

  const rho = voice === 'thumb-roll' ? 0.88 : 0.3 + 0.25 * rand();
  const hd = voice === 'headless' || voice === 'shake' ? null : head(F, rho, 2 * Math.PI * rand(), rand);

  // Frame acceleration along the axis.
  const accel = new Float64Array(n);
  if (X) {
    for (let i = 1; i < n - 1; i++) accel[i] = (X[i + 1] - 2 * X[i] + X[i - 1]) * SR * SR;
  } else {
    const wh = 2 * Math.PI * FRAME.fHand;
    let x = 0, v = 0;
    for (let i = 0; i < n; i++) {
      const f = F[i] * SR + Ff[i] * SR + (hd ? hd.react[i] : 0);
      const acc = f / FRAME.M - wh * wh * x - 2 * FRAME.zeta * wh * v;
      v += acc / SR; x += v / SR;
      accel[i] = acc;
    }
  }

  const J = JINGLES[jingles];
  const disc = new Float64Array(n);
  const shimmerEnv = new Float64Array(n);
  for (let p = 0; p < PAIRS; p++) {
    const forces = [new Float64Array(n), new Float64Array(n)];
    jinglePair({ accel, play: J.play * (0.85 + 0.3 * rand()), mass: J.m, eW: J.eW, eD: J.eD, mu: J.mu, rand, forces });
    for (const fb of forces) {
      const f1 = J.f1[0] + (J.f1[1] - J.f1[0]) * rand();
      DISC.ratios.forEach((r, k) => {
        const f = f1 * r * (1 + 0.01 * (2 * rand() - 1));
        if (f > F_TOP) return;
        addMode(disc, fb, { f, tau: (J.t60 / 6.91) / r ** 0.6, amp: (J.g * DISC.w[k] * (f / f1)) / J.m });
      });
      for (let i = 0; i < n; i++) shimmerEnv[i] += Math.abs(fb[i]);
    }
  }
  // Broadband metallic jingle sizzle/shimmer driven by actual disc-to-disc impacts.
  const shimDec = Math.exp(-1 / (0.018 * SR));
  let sEnv = 0, sPk = 0, dPk = 0;
  for (let i = 0; i < n; i++) {
    sEnv = Math.max(shimmerEnv[i], sEnv * shimDec);
    shimmerEnv[i] = sEnv * (2 * rand() - 1);
    if (sEnv > sPk) sPk = sEnv;
    const da = Math.abs(disc[i]);
    if (da > dPk) dPk = da;
  }
  const shimmer = biquad(biquad(shimmerEnv, 'hp', 6200, 0.7), 'lp', 15500, 0.7);
  if (sPk > 0 && dPk > 0) {
    const sg = (0.35 + 0.45 * vel) * (dPk / sPk);
    for (let i = 0; i < n; i++) disc[i] += sg * shimmer[i];
  }

  const out = new Float64Array(n);
  if (hd) {
    for (let i = 0; i < n; i++) out[i] += hd.out[i];
    if (voice === 'hit') {
      // Crisp skin contact slap transient scaled with velocity.
      const nSlap = Math.min(n, at(0.024));
      const sl = new Float64Array(nSlap);
      const i0 = at(0.004), kDec = Math.exp(-1 / (0.0022 * SR));
      let e = 1;
      for (let i = i0; i < nSlap; i++) { sl[i] = (2 * rand() - 1) * e; e *= kDec; }
      const slBp = biquad(sl, 'bp', 2200 + 1800 * vel, 0.9);
      let hPk = 0;
      for (let i = 0; i < nSlap; i++) hPk = Math.max(hPk, Math.abs(hd.out[i]));
      const gSl = hPk * (0.18 + 0.32 * vel);
      for (let i = 0; i < nSlap; i++) out[i] += gSl * slBp[i];
    }
  }
  const jGain = G_JINGLE * (0.65 + 0.55 * vel);
  for (let i = 0; i < n; i++) out[i] += jGain * disc[i];
  if (voice === 'headless') {
    for (const [f, t60] of FRAME.modes) addMode(out, Ff, { f: f * (1 + 0.02 * (2 * rand() - 1)), tau: t60 / 6.91, amp: 15 });
  }
  let y = biquad(out, 'hp', 70, 0.7);
  y = biquad(y, 'lp', clamp(6000 + 9500 * vel, 5500, 15500), 0.6);
  for (let i = 0; i < n; i++) y[i] *= OUT_GAIN;
  const trimmed = trimTail(y, -60);
  return ceilPeak([edges(trimmed, 6, Math.min(0.05 * SR, trimmed.length * 0.2))], -0.9)[0];
}
