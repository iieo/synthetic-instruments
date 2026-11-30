import { SR, rng } from '../lib/audio.mjs';
import { biquad, hertzT, addInto, edges, trimTail } from './drums/dsp.mjs';
import { membrane } from './drums/membrane.mjs';
import { cymbal } from './drums/cymbal.mjs';
import { shaker } from './drums/shaker.mjs';

export const meta = {
  name: 'Drums',
  voices: ['kick', 'snare', 'rim', 'hihatClosed', 'hihatOpen', 'ride', 'crash', 'tomLow', 'tomMid', 'tomHigh', 'shaker'],
};

// LEVEL is the target peak of seed 1; soft-limiting in render() keeps all seeds safely below -1 dBFS.
const OUT_GAIN = 0.72;
const LEVEL = {
  kick: 0.98, snare: 0.68, rim: 0.64, hihatClosed: 0.22, hihatOpen: 0.22, ride: 0.17, crash: 0.76,
  tomLow: 0.78, tomMid: 0.84, tomHigh: 0.94, shaker: 0.25,
};

const jit = (r, x, amt) => x * (1 + amt * (2 * r() - 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function saturate(x, drive) {
  let pk = 0;
  for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
  if (pk <= 0) return x;
  const inv = drive / pk;
  const norm = pk / Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * inv) * norm;
  return x;
}

function noise(n, r) {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = 2 * r() - 1;
  return x;
}

// Upper head modes are dense and strongly damped: during and just after contact they sum to
// band-limited noise that rises with the contact force and rings out within milliseconds.
function slapBurst(n, T, ring, r) {
  const x = new Float64Array(n), nc = Math.round(T * SR), m = Math.min(n, nc + Math.round(ring * 6 * SR));
  for (let i = 0; i < m; i++) {
    const env = i < nc ? Math.sin((Math.PI * i) / (2 * nc)) ** 2 : Math.exp(-(i - nc) / (ring * SR));
    x[i] = (2 * r() - 1) * env;
  }
  return x;
}

function kick(vel, r) {
  const f0 = jit(r, 64, 0.01);
  const T = hertzT(jit(r, 0.0017, 0.08), vel);
  const { out } = membrane({
    f0, maxRatio: 22, rho: jit(r, 0.3, 0.18), T, amp: vel, len: 1.25, r,
    massLoad: 0.12, glide: 0.16 * vel * vel, glideTau: 0.04,
    radM: [0.85, 0.85, 0.65, 0.45],
    t60: (f, m) => (m.m === 0 && m.n === 1 ? 0.9 : clamp(0.85 * (f0 / f) ** 0.35 * (m.m === 0 ? 0.8 : 1), 0.08, 0.85)),
  });
  // Resonant front head & shell chest warmth (~120-280 Hz) + felt beater punch.
  const punch = biquad(slapBurst(out.length, T * 1.4, 0.025, r), 'bp', jit(r, 220, 0.06), 1.1);
  addInto(out, punch, 4.5 * vel ** 1.3);
  const click = biquad(biquad(slapBurst(out.length, T, 0.007, r), 'bp', jit(r, 2400, 0.05), 0.9), 'lp', 5000, 0.7);
  addInto(out, click, 5.0 * vel ** 1.5);
  let y = biquad(out, 'hp', 40, 0.75);
  y = biquad(y, 'peak', 160, 0.9, 6.0);
  y = biquad(y, 'lp', 7500, 0.6);
  y = saturate(y, 2.2);
  return { y, a: Math.max(8, T * SR) };
}

function snareHead(f0, vel, r, rho, T, amp) {
  return membrane({
    f0, maxRatio: 16, rho, T, amp, len: 1.25, r, massLoad: 0.08, airStiff: 0.05,
    glide: 0.04 * vel * vel, glideTau: 0.03,
    t60: (f, m) => {
      if (m.m === 0 && m.n === 1) return 0.62;
      // Batter & shell overtones in 280-1000 Hz ring well into the sustain.
      return clamp(0.86 * (f0 / f) ** 0.35 * (m.m === 0 ? 0.75 : 1), 0.08, 0.82);
    },
  });
}

// Snare wires rattle when the snare-side head moves faster than the wires can follow; the head's
// motion is driven through the enclosed air, which mainly transmits axisymmetric (m=0) and m=1 modes.
function wires(head, vel, r, level, bright) {
  const { out, modes, phi } = head;
  const n = out.length, h = new Float64Array(n);
  for (const md of modes.slice(0, 14)) {
    if (md.m > 2) continue;
    const w = md.m === 0 ? 1 : md.m === 1 ? 0.55 : 0.3;
    let e = md.a * w;
    const d = md.d ** 1.15;
    for (let i = 0; i < n; i++) { h[i] += e * Math.sin(md.f * phi[i]); e *= d; }
  }
  let vpk = 0;
  const v = new Float64Array(n);
  for (let i = 1; i < n; i++) { v[i] = Math.abs(h[i] - h[i - 1]); vpk = Math.max(vpk, v[i]); }
  const th = (0.014 * vpk) / Math.max(vel, 0.05);
  const att = Math.exp(-1 / (0.0004 * SR)), rel = Math.exp(-1 / (0.075 * SR));
  let env = 0;
  const nz = noise(n, r), wire = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const dr = Math.max(0, v[i] - th);
    env = dr > env ? att * env + (1 - att) * dr : rel * env + (1 - rel) * dr;
    wire[i] = nz[i] * env;
  }
  let pk = 0; for (const x of out) pk = Math.max(pk, Math.abs(x));
  const scale = (pk / vel) / ((vpk / vel) + 1e-12);
  let y = biquad(wire, 'hp', 480, 0.7);
  y = biquad(y, 'peak', jit(r, 720, 0.05), 1.1, 3.0);
  y = biquad(y, 'peak', jit(r, 3200, 0.05), 1.0, 2.0);
  y = biquad(y, 'lp', bright, 0.6);
  return addInto(out, y, level * scale);
}

function snare(vel, r) {
  const f0 = jit(r, 208, 0.01);
  const T = hertzT(jit(r, 0.00055, 0.1), vel);
  const head = snareHead(f0, vel, r, jit(r, 0.36, 0.2), T, vel);
  // Subtle wood/metal snare shell modes in 320-920 Hz that ring with the batter head.
  const shell = cymbal({
    count: 16, fLo: 320, fHi: 920, env: (f) => bump(f, 540, 0.65),
    t60: (f) => clamp(0.88 * (500 / f) ** 0.35, 0.3, 0.92),
    bloom: () => 0, bloomAmp: () => 0, T, amp: vel * 2.2, len: 1.25, r, shimmer: 0.08,
  });
  addInto(head.out, shell, 1);
  let y = wires(head, vel, r, 0.55, 4200 + 2400 * vel);
  y = biquad(y, 'hp', 90, 0.7);
  y = biquad(y, 'lp', 9500, 0.6);
  return { y, a: Math.max(6, T * SR) };
}

function rim(vel, r) {
  // Rim/cross-stick: free-free stick bar modes, resonant hoop/shell ring (350-1100 Hz), and light wire buzz.
  const T = hertzT(0.00022, vel), n = Math.round(1.15 * SR), out = new Float64Array(n);
  const f1 = jit(r, 520, 0.03);
  const bar = [[1, 1.0, 0.22], [1.62, 0.85, 0.28], [2.756, 0.55, 0.14], [5.404, 0.3, 0.06], [8.933, 0.15, 0.03]];
  for (const [ratio, a, t] of bar) {
    const f = f1 * ratio, w = (2 * Math.PI * f) / SR, d = Math.exp(-6.9 / (t * SR));
    let e = vel * a * (0.9 + 0.2 * r());
    for (let i = 0; i < n; i++) { out[i] += e * Math.sin(w * i); e *= d; }
  }
  const shell = cymbal({
    count: 36, fLo: 360, fHi: 1800, env: (f) => bump(f, 700, 0.65) + 0.25 * bump(f, 1500, 0.6),
    t60: (f) => clamp(0.82 * (650 / f) ** 0.45, 0.15, 0.9),
    bloom: () => 0, bloomAmp: () => 0, T, amp: vel * 3.8, len: 1.15, r, shimmer: 0.28,
  });
  addInto(out, shell, 1);
  // Subtle sympathetic snare head & wire sizzle (low level so 208 Hz never dominates sustain).
  const head = snareHead(jit(r, 208, 0.01), vel * 0.12, r, 0.85, 0.001, vel * 0.08);
  addInto(out, wires(head, vel * 0.22, r, 2.4, 4200), 1);
  let y = biquad(out, 'hp', 240, 0.7);
  y = biquad(y, 'lp', 7000, 0.7);
  return { y, a: Math.max(6, T * SR) };
}

function tom(f0base, vel, r, highRing = false) {
  const f0 = jit(r, f0base, 0.008);
  const T = hertzT(jit(r, 0.0008, 0.1), vel);
  const fund = 1.38 * (100 / f0) ** 0.25;
  const batter = membrane({
    f0, maxRatio: 12, rho: jit(r, highRing ? 0.45 : 0.36, 0.15), T, amp: vel, len: 2.0, r,
    massLoad: 0.1, airStiff: 0.04,
    radM: highRing ? [0.6, 1.15, 0.85, 0.55] : [1, 0.7, 0.45, 0.3],
    glide: 0.08 * vel * vel, glideTau: 0.07,
    t60: (f, m) => (m.m === 0 && m.n === 1 ? fund : clamp((highRing ? 1.15 : 0.92) * (f0 / f) ** (highRing ? 0.25 : 0.42) * (m.m === 0 ? 0.75 : 1), 0.08, fund * 0.98)),
  });
  // Resonant head, tuned slightly higher and driven through the shell air.
  const reso = membrane({
    f0: f0 * jit(r, 1.035, 0.005), maxRatio: 6, rho: highRing ? 0.32 : 0.18, T: 0.0018, amp: vel * 0.42, len: 2.0, r,
    massLoad: 0.1, airStiff: 0.04, t60: (f) => clamp(fund * 0.9 * (f0 / f) ** 0.45, 0.08, 1.2),
  });
  let y = addInto(batter.out, reso.out, 1);
  addInto(y, biquad(slapBurst(y.length, T, 0.006, r), 'bp', jit(r, 2200, 0.05), 0.8), 4.0 * vel ** 1.4);
  y = biquad(y, 'hp', 45, 0.7);
  y = biquad(y, 'lp', 6000, 0.7);
  y = saturate(y, 1.7);
  return { y, a: Math.max(6, T * SR) };
}

const bump = (f, fc, oct) => Math.exp(-0.5 * (Math.log2(f / fc) / oct) ** 2);

function hat(vel, r, open) {
  const T = hertzT(jit(r, 0.0001, 0.1), vel);
  let y;
  if (!open) {
    const fc = jit(r, 8200, 0.05);
    const env = (f) => bump(f, fc, 0.95) + 0.18 * bump(f, 650, 0.9) + 0.14 * bump(f, 2400, 0.85);
    y = cymbal({
      count: 260, fLo: 220, fHi: 14500, env, T, amp: vel, len: 0.85, r, shimmer: 1.35,
      t60: (f) => jit(r, 0.36, 0.08) * (4000 / f) ** 0.14,
      bloom: (f) => 0.003 * (f / 4000), bloomAmp: (f) => 0.32 * vel * bump(f, 8000, 1),
    });
    y = biquad(y, 'hp', 160, 0.7);
  } else {
    // Loosely touching plates chatter against each other: slow random amplitude modulation.
    const n = Math.round(2.3 * SR), mod = new Float64Array(n);
    let a = 0, b = 0;
    const k = Math.exp(-1 / (0.006 * SR));
    for (let i = 0; i < n; i++) { a = k * a + (1 - k) * (2 * r() - 1); b = k * b + (1 - k) * a; mod[i] = 1 + 14 * b * Math.exp(-i / (0.45 * SR)); }
    const fc = jit(r, 4300, 0.05);
    const env = (f) => bump(f, fc, 1.15) + 0.75 * bump(f, 660, 0.8);
    y = cymbal({
      count: 340, fLo: 260, fHi: 14000, env, T, amp: vel, len: 2.25, r, shimmer: 0.95,
      t60: (f) => clamp(1.65 * (1800 / f) ** 0.35, 0.45, 1.9),
      bloom: (f) => 0.025 * (f / 4500), bloomAmp: (f) => 0.32 * vel * bump(f, 4800, 1), am: (i) => mod[i],
    });
    y = biquad(y, 'hp', 260, 0.7);
  }
  y = biquad(y, 'lp', 13500, 0.7);
  y = biquad(y, 'hshelf', 9500, 0.7, -1);
  return { y, a: Math.max(6, T * SR) };
}

function ride(vel, r) {
  const T = hertzT(jit(r, 0.0001, 0.1), vel);
  const env = (f) => 0.85 * bump(f, 2300, 1.05) + 0.62 * bump(f, 680, 0.8) + 0.48 * bump(f, 6400, 0.85);
  const ping = [jit(r, 560, 0.03), jit(r, 1230, 0.03), jit(r, 2090, 0.03), jit(r, 3170, 0.03), jit(r, 6100, 0.04)]
    .map((f, k) => ({ f, a: [3.2, 2.8, 2.5, 2.0, 5.2][k] }));
  let y = cymbal({
    count: 420, fLo: 280, fHi: 13000, env, T, amp: vel, len: 3.3, r, extra: ping, shimmer: 1.2,
    t60: (f) => clamp(2.35 * (1200 / f) ** 0.42, 0.45, 2.5),
    bloom: (f) => 0.018 * (f / 4500), bloomAmp: (f) => 0.22 * vel * bump(f, 3200, 1.0),
  });
  // Crisp wood-tip stick ping on the ride bow (~5.5-8.5 kHz, short decay).
  addInto(y, biquad(slapBurst(y.length, T * 2.5, 0.016, r), 'bp', jit(r, 6800, 0.06), 1.3), 3.6 * vel ** 1.3);
  y = biquad(y, 'hp', 250, 0.7);
  y = biquad(y, 'lp', 12500, 0.7);
  y = biquad(y, 'hshelf', 8000, 0.7, -1.5);
  return { y, a: Math.max(6, T * SR) };
}

function crash(vel, r) {
  const T = hertzT(jit(r, 0.00018, 0.1), vel);
  const env = (f) => bump(f, 3700, 1.25) + 0.3 * bump(f, 820, 0.85);
  let y = cymbal({
    count: 580, fLo: 220, fHi: 13500, env, T, amp: vel, len: 3.7, r, shimmer: 1.3,
    t60: (f) => clamp(2.7 * (1000 / f) ** 0.28, 0.85, 3.0),
    bloom: (f) => 0.16 * (f / 3400) / (0.5 + vel), bloomAmp: (f) => 1.35 * vel * bump(f, 4400, 1.15),
  });
  y = biquad(y, 'hp', 210, 0.7);
  y = biquad(y, 'lp', 12000, 0.7);
  y = biquad(y, 'hshelf', 7500, 0.7, -1);
  y = saturate(y, 1.4);
  return { y, a: Math.max(8, T * SR) };
}

function shake(vel, r) {
  let y = shaker({ vel, r });
  y = biquad(y, 'lp', 9000, 0.7);
  return { y, a: 6 };
}

const VOICES = {
  kick, snare, rim, crash, ride, shaker: shake,
  hihatClosed: (v, r) => hat(v, r, false),
  hihatOpen: (v, r) => hat(v, r, true),
  tomLow: (v, r) => tom(92, v, r, false),
  tomMid: (v, r) => tom(132, v, r, false),
  tomHigh: (v, r) => tom(195, v, r, true),
};

function raw(voice, velocity, seed) {
  const fn = typeof voice === 'string' && Object.hasOwn(VOICES, voice) ? VOICES[voice] : null;
  if (!fn) throw new Error(`unknown voice ${voice}`);
  const r = rng(((seed * 2654435761) ^ (voice.length * 40503) ^ voice.charCodeAt(0)) >>> 0);
  for (let i = 0; i < 4; i++) r();
  const { y, a } = fn(clamp(velocity, 0.02, 1), r);
  return { y, a };
}

const calib = new Map();
function calibration(voice) {
  if (!calib.has(voice)) {
    const { y } = raw(voice, 1, 1);
    let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v));
    calib.set(voice, (OUT_GAIN * LEVEL[voice]) / pk);
  }
  return calib.get(voice);
}

export function render({ voice, velocity = 0.8, seed = 1 }) {
  const { y, a } = raw(voice, velocity, seed);
  const g = calibration(voice);
  for (let i = 0; i < y.length; i++) {
    const s = y[i] * g;
    // Soft ceiling at 0.92 so high-variance seeds never clip.
    y[i] = Math.abs(s) > 0.78 ? Math.sign(s) * (0.78 + 0.14 * Math.tanh((Math.abs(s) - 0.78) / 0.14)) : s;
  }
  const t = trimTail(y, -75);
  return edges(t, a, Math.min(0.04 * SR, t.length * 0.2));
}
