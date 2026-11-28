import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { renderTwoPolarisations, dampCurve, fadeEdges } from './strings-plucked/string.mjs';
import { bodyModes, applyBody } from './strings-plucked/body.mjs';
import { highpass, lowpass, dcBlock } from './strings-plucked/filters.mjs';

export const meta = {
  name: 'Hackbrett (hammered dulcimer, modal waveguide)', range: [43, 91],
  presets: ['wood', 'leather', 'tremolo'],
};

// Hammer contact time in seconds: harder blows compress the hammer tip less long. The bare wooden
// side is short and bright, the leather-covered side about three times longer.
// Like piano hammers, the contact gets shorter towards the treble.
const HAMMER = {
  wood: { tau: (v, f) => clamp(0.24 / f, 0.00022, 0.0009) * (1 - 0.52 * v), knock: 0.06, gain: 1 },
  leather: { tau: (v, f) => clamp(0.55 / f, 0.0004, 0.0028) * (1 - 0.45 * v), knock: 0.012, gain: 2 },
};
// the blows of a roll pile up in the ringing strings
HAMMER.tremolo = { ...HAMMER.wood, gain: 0.6 };

// Soundboard of a trapezoidal box with two rose holes: air mode, low plate modes, then a dense
// field of weaker modes. Orders of magnitude for boxes of this size, no measurement of one instrument.
const BOARD = bodyModes({
  modes: [[118, 9, 0.8], [176, 14, 0.9], [232, 16, 1.0], [301, 18, 0.8], [372, 20, 0.7], [455, 22, 0.6],
    [560, 24, 0.5], [690, 26, 0.45], [820, 28, 0.35]],
  dense: { seed: 61, from: 900, to: 5200, spacing: 0.07, q: 26, gain: 0.25 },
});

// Output scale and a register balance: short treble strings would otherwise peak about 12 dB
// above the bass for the same blow.
const OUT_GAIN = 30;
const balance = (f0) => Math.min(1, (f0 / 100) ** -0.5);

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`hackbrett: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

// One hammer blow seen at the bridge: a half-sine force pulse of the contact time, combed by the
// strike point beta. The comb 1 - z^-(beta P) gives harmonic n the weight |sin(n pi beta)|.
function addBlow(ex, at, f0, beta, tau, amp) {
  const P = SR / f0, D = beta * P, Di = Math.floor(D), fr = D - Di;
  const W = Math.max(2, Math.round(tau * SR));
  for (let i = 0; i <= W; i++) {
    const p = amp * Math.max(0, Math.sin(Math.PI * i / W)) ** 1.5 / W;
    const j = at + i;
    if (j < ex.length) ex[j] += p;
    if (j + Di < ex.length) ex[j + Di] -= (1 - fr) * p;
    if (j + Di + 1 < ex.length) ex[j + Di + 1] -= fr * p;
  }
}

/**
 * One course struck by the hammers. `preset` 'wood' | 'leather' | 'tremolo'. Without `duration`
 * the strings ring freely, as on an instrument without dampers; with it, the player's hand stops
 * them after that time. For 'tremolo', `duration` is the length of the roll (default 1.2 s).
 */
export function render({ midi = 67, velocity = 0.8, duration, seed = 1, preset = 'wood' } = {}) {
  if (preset == null) preset = 'wood';
  if (typeof preset !== 'string' || !Object.hasOwn(HAMMER, preset)) {
    throw new Error(`hackbrett: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  }
  midi = Math.round(num('midi', midi, 67, ...meta.range));
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const dur = num('duration', duration, Infinity, 0.05, 30);
  seed = num('seed', seed, 1, -Infinity, Infinity);
  const r = rng(noteSeed(seed, [midi], `hackbrett-${preset}`));
  const H = HAMMER[preset];

  const f0 = midiToHz(midi);
  // long, thin steel strings (wound bronze in the bass) ring long; the treble dies sooner
  const t60lo = 7.5 * clamp((110 / f0) ** 0.45, 0.35, 1.2);
  const t60hi = 0.9 * clamp((220 / f0) ** 0.3, 0.5, 1.2);
  const roll = preset === 'tremolo' ? (Number.isFinite(dur) ? dur : 1.2) : 0;
  const stopAt = preset === 'tremolo' ? Infinity : dur;
  const ring = Math.min(t60lo * 0.9, 6);
  const total = Math.min(roll + ring, Number.isFinite(stopAt) ? stopAt + 0.5 : Infinity);
  const length = Math.round((total + 0.05) * SR);

  // Strike point: the player hits the course a little beside the bridge, about 1/8 of the
  // vibrating length, so the 8th harmonic is nearly missing.
  const beta = 0.11 + 0.04 * r();
  const ex = new Float64Array(length);
  const pre = Math.round(0.002 * SR);
  if (preset === 'tremolo') {
    // alternating hands about 13 strokes per second, the leading hand a little stronger
    let t = 0, k = 0;
    while (t < roll) {
      const v = vel * (k % 2 ? 0.78 : 0.92) * (0.9 + 0.2 * r()) * (0.75 + 0.25 * Math.min(1, t / 0.15 + 0.4));
      addBlow(ex, pre + Math.round(t * SR), f0, beta, H.tau(v, f0), v ** 1.2);
      t += (1 / 13) * (0.92 + 0.16 * r());
      k++;
    }
  } else {
    addBlow(ex, pre, f0, beta, H.tau(vel, f0), vel ** 1.05);
  }
  const velCut = Math.min(8800, f0 * (1.45 + 14 * vel ** 2.5));
  lowpass(velCut, 0.7).run(ex);

  // A course of three (bass) or four (treble) unison strings, each with two polarisations. The
  // small mistuning makes the slow beats and the two-stage decay of a free-ringing course.
  const count = midi < 55 ? 3 : 4;
  const damp = dampCurve(length, stopAt, 0.12, 0.05);
  const B = 6e-5 * clamp(f0 / 300, 0.5, 3);
  const course = new Float64Array(length);
  for (let s = 0; s < count; s++) {
    const cents = (s - (count - 1) / 2) * 1.1 + (r() - 0.5) * 0.8;
    const { out } = renderTwoPolarisations({
      f0: f0 * 2 ** (cents / 1200), B, nDisp: 2, t60lo: t60lo * (0.9 + 0.2 * r()), t60hi, fh: 3000,
      excite: ex, length, damp,
      angle: Math.PI * (0.2 + 0.15 * r()), detuneCents: 0.2 + 0.3 * r(), decayRatio: 0.55, weakGain: 0.6,
    });
    for (let i = 0; i < length; i++) course[i] += out[i] / count;
  }

  // The bridge divides each treble course; the segment on the other side sounds a fifth higher
  // and is driven through the bridge, so its partials ring along with the 3rd, 6th, 9th harmonic.
  if (midi >= 55) {
    const drive = new Float64Array(length);
    for (let i = 0; i < length; i++) drive[i] = 0.015 * course[i];
    const { out } = renderTwoPolarisations({
      f0: f0 * 1.5, B, nDisp: 0, t60lo: t60lo * 0.8, t60hi, fh: 3000,
      excite: drive, length, damp,
      angle: 0.3, detuneCents: 0.4, decayRatio: 0.6, weakGain: 0.5,
    });
    for (let i = 0; i < length; i++) course[i] += out[i];
  }

  // The hammer head knocking on the string: a very short, band-limited click.
  const nk = Math.round(0.0015 * SR);
  let k1 = 0, k2 = 0;
  for (let i = 0; i < nk; i++) {
    k1 += 0.5 * ((r() * 2 - 1) - k1);
    k2 += 0.5 * (k1 - k2);
    course[pre + i] += H.knock * vel ** 1.6 * k2 * Math.sin(Math.PI * i / nk) ** 2;
  }

  const y = applyBody(course, BOARD, 0.6);
  highpass(70, 0.7).run(y);
  lowpass(9000, 0.7).run(y);
  dcBlock(y, 10);
  const g = OUT_GAIN * H.gain * balance(f0);
  for (let i = 0; i < length; i++) {
    const sOut = y[i] * g;
    y[i] = Math.abs(sOut) > 0.78 ? Math.sign(sOut) * (0.78 + 0.11 * Math.tanh((Math.abs(sOut) - 0.78) / 0.11)) : sOut;
  }
  return fadeEdges(y, 0.0005, 0.05);
}
