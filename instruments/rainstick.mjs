import { SR, rng } from '../lib/audio.mjs';
import { clamp, noteSeed, ceilPeak } from './synth/dsp.mjs';
import { addMode } from './mallets/core.mjs';
import { biquad } from './drums/dsp.mjs';
import { simulate } from './rainstick/particles.mjs';

export const meta = {
  name: 'Rainstick',
  voices: ['tilt-short', 'tilt-long', 'shake'],
  fills: ['light', 'normal', 'full'],
};

const DEG = Math.PI / 180, C_AIR = 343;
// Dried cactus skeleton, 1 m long, 5 cm inside, about 70 thorns met per metre of path.
const TUBE = { L: 1.0, lambda: 70, mu: 0.15 };
const FILL = { light: 120, normal: 220, full: 340 };
// Wall modes of the woody tube (Hz, T60 s), thin and lossy.
const WALL = [[420, 0.06], [760, 0.05], [1130, 0.045], [1580, 0.04], [2050, 0.035], [2610, 0.03], [3300, 0.025], [4100, 0.02]];
// Thorns are short cantilevers of different length; eight length classes stand in for all of them.
const THORNS = 8, CANT2 = 6.267;
const MAXLEN = { 'tilt-short': 8, 'tilt-long': 15, shake: 1.8 };
// Fixed output scale with transparent ceiling protection across fills and gestures.
const OUT_GAIN = 960;

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`rainstick: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function pick(name, v, def, list) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'string' || !list.includes(v)) throw new Error(`rainstick: unknown ${name} "${String(v)}" (${list.join(', ')})`);
  return v;
}

export function render({ voice = 'tilt-short', velocity = 0.8, seed = 1, fill = 'normal' } = {}) {
  voice = pick('voice', voice, 'tilt-short', meta.voices);
  fill = pick('fill', fill, 'normal', meta.fills);
  const vel = num('velocity', velocity, 0.8, 0.01, 1);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [], `rainstick-${voice}-${fill}`));
  const N = FILL[fill];

  let theta, tubeAcc = null, pile = null;
  if (voice === 'shake') {
    // Held level and shaken along its axis, turning round sharply at both ends.
    const f = 4 + 1.5 * vel, A = 0.007 + 0.011 * vel, k = 1 + vel, span = 1.1, dt = 1 / 4000;
    const X = (t) => (t < span ? Math.sin((Math.PI * t) / span) ** 2 * A * Math.tanh(k * Math.sin(2 * Math.PI * f * t)) / Math.tanh(k) : 0);
    theta = () => 2 * DEG;
    tubeAcc = (t) => (X(t + dt) - 2 * X(t) + X(t - dt)) / (dt * dt);
  } else {
    // Begins right past the angle of repose so pebbles start cascading immediately, then tilts steeper.
    const base = 24 * DEG;
    const top = voice === 'tilt-short' ? (46 + 34 * vel) * DEG : (28 + 10 * vel) * DEG;
    theta = (t) => {
      const u = Math.min(1, t / 0.14);
      return base + (top - base) * u * u * (3 - 2 * u);
    };
    pile = { repose: 16 * DEG, rate: 26 * (0.45 + 1.55 * vel), u0: 0.35 + 0.9 * vel };
  }
  const simLen = MAXLEN[voice];
  const events = simulate({ ...TUBE, N, theta, tubeAcc, pile, len: simLen, rand });

  // The sound ends when the last pebble has settled (or at the length limit).
  let tEnd = 0.3;
  for (const e of events) tEnd = Math.max(tEnd, e.t);
  const n = Math.round(Math.min(simLen, tEnd + 0.35) * SR);

  // Impulses into the thorn classes, the tube wall and the air column, panned by position along the
  // tube (the stick is held across the listener).
  const thornL = Array.from({ length: THORNS }, () => new Float64Array(n));
  const thornR = Array.from({ length: THORNS }, () => new Float64Array(n));
  const wallL = new Float64Array(n), wallR = new Float64Array(n);
  const clickL = new Float64Array(n), clickR = new Float64Array(n);
  for (const e of events) {
    const i = Math.round(e.t * SR);
    if (i < 2 || i >= n - 6) continue;
    const pan = (0.2 + 0.6 * (e.x / TUBE.L)) * Math.PI / 2, gl = Math.cos(pan), gr = Math.sin(pan);
    // Harder hits are shorter contacts and brighter.
    const w = e.amp < 3e-5 ? 4 : e.amp < 8e-5 ? 3 : 2;
    const a = e.amp ** 1.1;
    for (let k = 0; k < w; k++) {
      const s = a * Math.sin((Math.PI * (k + 0.5)) / w) * 2 / w;
      clickL[i + k] += s * gl; clickR[i + k] += s * gr;
      if (e.kind === 0) {
        const c = Math.floor(rand() * THORNS);
        thornL[c][i + k] += s * gl; thornR[c][i + k] += s * gr;
      }
      wallL[i + k] += s * gl; wallR[i + k] += s * gr;
    }
  }

  const outs = [new Float64Array(n), new Float64Array(n)];
  const sides = [[thornL, wallL, clickL], [thornR, wallR, clickR]];
  const tf = Array.from({ length: THORNS }, (_, c) => 1500 * 2 ** ((c + rand()) / 3));
  const wallF = WALL.map(([f, t60]) => [f * (1 + 0.03 * (2 * rand() - 1)), t60]);
  sides.forEach(([th, wall, click], ch) => {
    const out = outs[ch];
    for (let c = 0; c < THORNS; c++) {
      const f = tf[c];
      addMode(out, th[c], { f, tau: 0.012 / Math.sqrt(f / 2000), amp: 1 });
      if (f * CANT2 < 0.42 * SR) addMode(out, th[c], { f: f * CANT2, tau: 0.004, amp: 0.35 });
    }
    wallF.forEach(([f, t60], k) => addMode(out, wall, { f, tau: t60 / 6.91, amp: 0.2 / Math.sqrt(1 + k) }));
    // Air column, closed at both ends: f_n = n c / 2L.
    for (let k = 1; k <= 12; k++) addMode(out, wall, { f: (k * C_AIR) / (2 * TUBE.L), tau: 0.025, amp: 0.06 / k });
    const hiss = biquad(click, 'bp', 7000, 1.2);
    for (let i = 0; i < n; i++) out[i] += 0.5 * hiss[i];
  });

  const velGain = 0.06 + 0.94 * vel ** 1.45;
  const lpHz = clamp(3600 + 10400 * vel ** 1.15, 3000, 14000);
  const res = outs.map((x) => {
    let y = biquad(x, 'hp', 80, 0.7);
    y = biquad(y, 'lp', lpHz, 0.6);
    const fi = Math.round(0.004 * SR), fo = Math.min(n, Math.round((tEnd + 0.35 > simLen ? 0.8 : 0.3) * SR));
    const gTot = OUT_GAIN * velGain;
    for (let i = 0; i < n; i++) y[i] *= gTot;
    for (let i = 0; i < fi; i++) y[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fi);
    for (let i = 0; i < fo; i++) y[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fo);
    y[0] = 0; y[n - 1] = 0;
    return y;
  });
  return ceilPeak(res, -0.9);
}
