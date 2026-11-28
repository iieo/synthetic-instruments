import { SR, rng, midiToHz } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { addMode, hertzPulse, contactTime, freeFreeRatios, freeFreeShape } from './mallets/core.mjs';
import { biquad } from './drums/dsp.mjs';
import { strikerHits } from './wind-chimes/clapper.mjs';

export const meta = {
  name: 'Wind Chimes',
  voices: ['breeze', 'wind', 'gust', 'strike', 'bar-up', 'bar-down'],
  tunings: ['pentatonic', 'minor-pentatonic', 'hirajoshi'],
  sizes: ['small', 'medium', 'large'],
};

const ALU = { E: 69e9, rho: 2700 };
const C_BAR = Math.sqrt(ALU.E / ALU.rho);
const BETA1 = 4.73004;
// Eight tubes on a ring. Outer radius and wall (m), root note, ring radius of the striker's travel,
// level trim that keeps the sizes equally loud.
const SIZES = {
  small: { ro: 0.00635, wall: 0.0009, root: 84, trim: 0.3 },
  medium: { ro: 0.0127, wall: 0.0015, root: 72, trim: 1 },
  large: { ro: 0.01905, wall: 0.00165, root: 60, trim: 1.5 },
};
const SCALES = {
  pentatonic: [0, 2, 4, 7, 9, 12, 14, 16],
  'minor-pentatonic': [0, 3, 5, 7, 10, 12, 15, 17],
  hirajoshi: [0, 2, 3, 7, 8, 12, 14, 15],
};
const R_STRIKER = 0.035, GAP = 0.03;
// Wind speed in m/s over the time t of the gesture.
const WIND = {
  breeze: { speed: () => 2.0, gusty: 0.6, len: 7 },
  wind: { speed: () => 2.6, gusty: 0.5, len: 7 },
  gust: { speed: (t) => 1.2 + 3.8 * Math.sin(Math.PI * Math.min(1, t / 5)) ** 2, gusty: 0.3, len: 6 },
};
// Bar chimes: 28 solid rods, 10 mm, from 24 cm down to 7.5 cm, hung by one end.
const BAR = { rods: 28, r: 0.005, L0: 0.24, L1: 0.075, t60: 3.2 };
const MODES = 5, MAX_LEN = 14;
// Fixed output scale with soft-ceiling headroom across all voices.
const OUT_GAIN = 2.6e-4;
const VOICE_GAIN = {
  breeze: 2.3,
  wind: 1.4,
  gust: 0.95,
  strike: 1.25,
  'bar-up': 0.55,
  'bar-down': 0.55,
};

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`wind-chimes: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function pick(name, v, def, list) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'string' || !list.includes(v)) throw new Error(`wind-chimes: unknown ${name} "${String(v)}" (${list.join(', ')})`);
  return v;
}

// Free-free Euler-Bernoulli bar: f_n = β_n² k c / (2π L²) with radius of gyration k.
const lengthFor = (f1, k) => Math.sqrt((BETA1 * BETA1 * k * C_BAR) / (2 * Math.PI * f1));

// A rod or tube: its modes, decay and the weight of each mode for a hit at x (fraction of length
// from the top). The suspension at xh damps every mode by its amplitude there.
function bar({ f1, mass, x, xh, t60, rand }) {
  return freeFreeRatios.slice(0, MODES).map((r, n) => {
    const f = f1 * r * (1 + (n ? 0.003 * (2 * rand() - 1) : 0));
    const sus = freeFreeShape(n, xh) ** 2;
    const tau = t60 / 6.91 / (1 + 0.5 * n + 1.5 * sus);
    // Pressure ∝ ω² · displacement, displacement ∝ φ(x) / (M ω); radiation grows with frequency.
    const amp = (freeFreeShape(n, x) * 2 * Math.PI * f * Math.sqrt(r)) / mass;
    return { f, tau, amp };
  });
}

export function render({ voice = 'wind', velocity = 0.8, seed = 1, tuning = 'pentatonic', size = 'medium' } = {}) {
  voice = pick('voice', voice, 'wind', meta.voices);
  tuning = pick('tuning', tuning, 'pentatonic', meta.tunings);
  size = pick('size', size, 'medium', meta.sizes);
  const vel = num('velocity', velocity, 0.8, 0.01, 1);
  num('seed', seed, 1, -Infinity, Infinity);
  const bars = voice.startsWith('bar');
  const rand = rng(noteSeed(seed, [], bars ? `wind-chimes-${voice}` : `wind-chimes-${voice}-${tuning}-${size}`));

  // Each sounding body: its modes, its stereo position and its force signal.
  const bodies = [];
  let tLast = 0;
  // Nonlinear velocity curve for ~10-11 dB dynamic range and brighter, crisper impacts at high velocity.
  const velGain = 0.1 + 0.9 * vel ** 1.15;
  const velT0Scale = 1.65 - 0.95 * vel;
  // Hertz contact of the striker (mass m, contact time T0 at 1 m/s) with speed `speed`.
  const pulseInto = (buf, t, speed, m, T0 = 2e-4) => {
    const i = Math.round(t * SR);
    if (i < 0 || i >= buf.length) return;
    const effSpeed = Math.max(speed * velGain, 0.01);
    const p = hertzPulse(contactTime(T0 * velT0Scale, 1.5, Math.max(effSpeed, 0.02)), 1.5, m * effSpeed * 1.5);
    for (let k = 0; k < p.length && i + k < buf.length; k++) buf[i + k] += p[k];
  };
  let n;

  if (bars) {
    n = Math.round(Math.min(MAX_LEN, 2.2 + BAR.t60 + 0.5) * SR);
    const k = BAR.r / 2, A = Math.PI * BAR.r * BAR.r;
    const dur = 1.5 - 0.9 * vel, sweep = 0.55;
    for (let j = 0; j < BAR.rods; j++) {
      const L = BAR.L0 + (BAR.L1 - BAR.L0) * (j / (BAR.rods - 1));
      const f1 = (BETA1 * BETA1 * k * C_BAR) / (2 * Math.PI * L * L);
      bodies.push({ modes: bar({ f1, mass: ALU.rho * A * L, x: 0.88, xh: 0.02, t60: BAR.t60 * Math.sqrt(1500 / f1), rand }),
        pan: -0.8 + 1.6 * (j / (BAR.rods - 1)), F: new Float64Array(n) });
    }
    // A finger runs along the rods; every rod swings off and knocks its neighbours a few times.
    const order = [...bodies.keys()];
    if (voice === 'bar-down') order.reverse();
    order.forEach((j, i) => {
      const t = 0.008 + (dur * i) / (BAR.rods - 1) + 0.006 * (2 * rand() - 1);
      pulseInto(bodies[j].F, Math.max(0.002, t), sweep * (0.85 + 0.3 * rand()), 0.025, 5e-4);
      for (let b = 0; b < 3; b++) {
        const nb = j + (rand() < 0.5 ? -1 : 1);
        if (nb < 0 || nb >= BAR.rods) continue;
        const tb = t + 0.08 + 0.5 * rand() + 0.3 * b;
        const s = sweep * 0.15 * (0.4 + rand()) / (1 + b);
        pulseInto(bodies[nb].F, tb, s, 0.02);
        pulseInto(bodies[j].F, tb, s, 0.02);
      }
      tLast = Math.max(tLast, t + 1.2);
    });
  } else {
    const S = SIZES[size], ri = S.ro - S.wall, k = Math.hypot(S.ro, ri) / 2;
    const A = Math.PI * (S.ro * S.ro - ri * ri);
    const R = GAP + S.ro + R_STRIKER;
    const steps = SCALES[tuning];
    // Tubes are hung around the ring in a shuffled order, as on most chimes.
    const ringOrder = [0, 3, 6, 1, 4, 7, 2, 5];
    const hits = voice === 'strike'
      ? strikerHits({ tubes: 8, R, rTube: S.ro, rStriker: R_STRIKER, wind: null, push: { speed: 0.55 }, len: 3, rand })
      : strikerHits({ tubes: 8, R, rTube: S.ro, rStriker: R_STRIKER, len: WIND[voice].len + 1.5, rand,
        wind: { speed: (t) => WIND[voice].speed(t) * 1.15 * (t < WIND[voice].len ? 1 : Math.max(0, 1 - (t - WIND[voice].len))), gusty: WIND[voice].gusty } });
    // Trim leading pendulum dead-time so the first chime speaks promptly (~12 ms) instead of silence.
    const tShift = hits.length > 0 && hits[0].t > 0.02 ? hits[0].t - 0.012 : 0;
    for (const h of hits) h.t = Math.max(0, h.t - tShift);
    for (const h of hits) tLast = Math.max(tLast, h.t);
    const t60max = 8 * (523 / midiToHz(S.root)) ** 0.4;
    n = Math.round(Math.min(MAX_LEN, tLast + t60max * 0.8 + 0.3) * SR);
    for (let slot = 0; slot < 8; slot++) {
      const f1 = midiToHz(S.root + steps[ringOrder[slot]]) * (1 + 0.002 * (2 * rand() - 1));
      const L = lengthFor(f1, k);
      const ang = (2 * Math.PI * (slot + 0.5)) / 8;
      bodies.push({
        modes: bar({ f1, mass: ALU.rho * A * L, x: 0.5 + 0.08 * (2 * rand() - 1), xh: 0.224, t60: 8 * (523 / f1) ** 0.4, rand }),
        pan: 0.75 * Math.sin(ang), F: new Float64Array(n), trim: S.trim,
      });
    }
    for (const h of hits) pulseInto(bodies[h.tube].F, h.t + 0.004, h.speed, 0.05);
  }

  const L = new Float64Array(n), Rch = new Float64Array(n), tmp = new Float64Array(n);
  for (const b of bodies) {
    let any = false;
    for (let i = 0; i < n; i++) if (b.F[i] !== 0) { any = true; break; }
    if (!any) continue;
    tmp.fill(0);
    for (const md of b.modes) if (md.f < 0.42 * SR) addMode(tmp, b.F, md);
    const th = ((b.pan + 1) * Math.PI) / 4, gl = Math.cos(th) * (b.trim ?? 1), gr = Math.sin(th) * (b.trim ?? 1);
    for (let i = 0; i < n; i++) { L[i] += tmp[i] * gl; Rch[i] += tmp[i] * gr; }
  }
  const gain = OUT_GAIN * (VOICE_GAIN[voice] ?? 1);
  const velLpHz = 3600 + 12400 * vel ** 1.3;
  return [L, Rch].map((x) => {
    let y = biquad(x, 'hp', 60, 0.7);
    y = biquad(y, 'lp', velLpHz, 0.65);
    for (let i = 0; i < n; i++) {
      const s = y[i] * gain;
      y[i] = Math.abs(s) > 0.8 ? Math.sign(s) * (0.8 + 0.14 * Math.tanh((Math.abs(s) - 0.8) / 0.14)) : s;
    }
    const fo = Math.min(n, Math.round(1.5 * SR));
    for (let i = 0; i < fo; i++) y[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fo);
    y[0] = 0; y[n - 1] = 0;
    return y;
  });
}
