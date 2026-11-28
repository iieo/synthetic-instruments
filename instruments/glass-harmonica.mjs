import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, noteSeed, OnePole } from './synth/dsp.mjs';
import { frictionBank } from './glass-harmonica/friction.mjs';

export const meta = { name: 'Glass Harmonica', range: [55, 91] };

// Loss factor of the glass; the bowls ring for several seconds once the finger lifts.
const ETA = 7e-4;
// Effective modal mass at the rim (kg) at G4 and the sliding speed of the skin against the glass
// (m/s). Both are effective values: the soft fingertip takes up most of the rim speed of the
// turning bowl, and what slides is the wet skin at a few centimetres per second.
const MASS_REF = 0.012, F_REF = 392, SLIDE = 0.06;
const FRICTION = { muS: 0.95, muD: 0.4, v0: 0.03 };
// Inextensional ring modes of a hemispherical shell after Rayleigh: f_n ~ n (n^2 - 1) / sqrt(n^2 + 1).
const ring = (n) => (n * (n * n - 1)) / Math.sqrt(n * n + 1);
// Measured offset of the rubbed tone against the free bowl (cents) at MIDI 55, 61, ..., 91. Friction
// pulls the tone flat, most on the heavy low bowls, so each bowl is tuned sharp by this amount. Finger
// force and sliding speed rise together with velocity, which keeps the offset nearly independent of it.
const LOCK = [-14.8, -14.1, -12.7, -10.3, -6.9, -3.7, -1.6];

// Fixed output scale: balanced around -20 dBFS at velocity 0.85, peaking safely below 0 dBFS at 1.0.
const OUT_GAIN = 5.2;

function lockCents(midi) {
  const u = clamp((midi - 55) / 6, 0, LOCK.length - 1.001), i = Math.floor(u);
  return LOCK[i] + (LOCK[i + 1] - LOCK[i]) * (u - i);
}

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`glass-harmonica: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

/**
 * One bowl rubbed with a wet finger for `duration` seconds, then left to ring. `velocity` is how
 * firmly and how fast the finger rubs, which mainly sets the loudness.
 */
export function render({ midi, velocity = 0.7, duration = 1.5, seed = 1 } = {}) {
  midi = num('midi', midi, 72, ...meta.range);
  const vel = num('velocity', velocity, 0.7, 0.05, 1);
  const dur = num('duration', duration, 1.5, 0.25, 30);
  num('seed', seed, 1, -Infinity, Infinity);
  const rand = rng(noteSeed(seed, [midi], 'glass-harmonica'));

  const f0 = midiToHz(midi) * 2 ** ((-lockCents(midi) + (rand() * 2 - 1) * 0.5) / 1200);
  const mass = MASS_REF * (F_REF / f0) ** 0.25;
  const slide = SLIDE * (0.48 + 0.52 * vel);

  const modes = { f: [], t60: [], mass: [], phi: [], gout: [], order: [], angle: [] };
  const upperVel = 0.25 + 1.55 * vel ** 1.6;
  for (let n = 2; n <= 6; n++) {
    // The bowl thickens towards its base, which lowers the higher ring modes a little.
    const fn = ((f0 * ring(n)) / ring(2)) * 0.94 ** (n - 2);
    if (fn > 0.42 * SR) break;
    // Each ring mode is a pair (cos and sin n theta); the uneven glass splits it by a few per mille,
    // producing organic slow beating and crystalline shimmer in the sustain.
    const split = (0.0014 + 0.0018 * rand()) * (n === 2 ? 1 : 1.8);
    // The finger fixes where the pattern sits: one member has its antinode under it.
    for (const [s, ang] of [[0, 0], [1, Math.PI / (2 * n)]]) {
      const f = fn * (1 + s * split);
      modes.f.push(f);
      modes.t60.push(Math.min(6, 2.2 / (f * ETA)));
      modes.mass.push(mass);
      // The finger drives the tangential motion at the rim, which is 1/n of the radial one.
      modes.phi.push(1 / n);
      modes.order.push(n); modes.angle.push(ang + 0.08 * (rand() - 0.5));
      const radiate = f / (f + 150);
      modes.gout.push(radiate * (n === 2 ? 1 : (0.65 * upperVel) / (n - 1)));
    }
  }

  const fN = 0.85 + 0.95 * vel;
  const attack = 0.045 - 0.02 * vel, release = 0.08;
  const tail = 0.85 * Math.max(...modes.t60);
  const n = Math.round((dur + release + tail) * SR);
  const nOn = Math.round(dur * SR), nA = Math.round(attack * SR), nR = Math.round(release * SR);
  const wobRate = 2.6 + 1.8 * rand(), wobPhase = 2 * Math.PI * rand();
  const force = (i) => {
    if (i >= nOn + nR) return 0;
    let e = i < nA ? 0.5 - 0.5 * Math.cos((Math.PI * i) / nA) : 1;
    if (i > nOn) e *= 0.5 + 0.5 * Math.cos((Math.PI * (i - nOn)) / nR);
    const breath = 1 + 0.07 * Math.sin((2 * Math.PI * wobRate * i) / SR + wobPhase);
    return fN * e * breath;
  };
  // Ridges of the fingertip and the water film make the friction rough.
  const noise = new Float64Array(Math.min(n, nOn + nR));
  const lp = new OnePole(420);
  for (let i = 0; i < noise.length; i++) noise[i] = lp.lp((rand() * 2 - 1) * 0.1);
  const y = frictionBank(modes, {
    n, force, speed: () => slide, friction: FRICTION, theta: 0.05 * (rand() - 0.5), listen: 0.25 + 0.25 * rand(), noise,
    initKick: 0.016 * slide,
  });

  // Velocity-coupled amplitude curve (~10-11 dB dynamic range) + crystalline glass overtone shimmer
  // and delicate wet-finger rim air that opens up with firmer rubbing.
  const velScale = 0.14 + 0.86 * vel ** 1.4;
  const shimmerAmt = 0.62 * vel ** 2.1;
  const airAmt = 0.034 * vel ** 2.2;
  const out = new Float64Array(n);
  const hp = new OnePole(30);
  const airHp = new OnePole(2400), airLp = new OnePole(7200);
  const shimHp = new OnePole(Math.min(1800, f0 * 1.65));
  const modRate = 3.2 + 2.0 * rand(), modPh = 2 * Math.PI * rand();
  for (let i = 0; i < n; i++) {
    const base = hp.hp(y[i]) * OUT_GAIN;
    // Gentle asymmetric glass-rim nonlinear radiation adds crystalline 2nd/3rd harmonics at higher velocity.
    const drive = Math.tanh(base * 5.2);
    const shimMod = 1 + 0.25 * Math.sin((2 * Math.PI * modRate * i) / SR + modPh);
    const shim = shimHp.hp(drive * drive * 0.65 + drive * drive * drive * 0.55) * shimmerAmt * shimMod;
    let air = 0;
    if (i < nOn + nR) {
      const envA = i < nA ? i / Math.max(1, nA) : i > nOn ? Math.max(0, 1 - (i - nOn) / Math.max(1, nR)) : 1;
      air = airLp.lp(airHp.hp(rand() * 2 - 1)) * airAmt * envA;
    }
    const s = (base + shim + air) * velScale;
    out[i] = Math.abs(s) > 0.82 ? Math.sign(s) * (0.82 + 0.12 * Math.tanh((Math.abs(s) - 0.82) / 0.12)) : s;
  }
  const fade = Math.min(n, Math.round(0.08 * SR));
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
  // Smooth 6ms onset fade to keep click-free start while preserving prompt attack.
  const fi = Math.min(n, Math.round(0.006 * SR));
  for (let i = 0; i < fi; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fi);
  out[0] = 0;
  return out;
}
