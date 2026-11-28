import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, noteSeed } from './synth/dsp.mjs';
import { lossDesign, runVarLoop } from './koto/varloop.mjs';
import { pluckExcitation, dampCurve, fadeEdges } from './strings-plucked/string.mjs';
import { highpass, lowpass, dcBlock, Biquad } from './strings-plucked/filters.mjs';

export const meta = {
  name: 'Pedal Steel Guitar (sliding waveguide, magnetic pickup)', range: [40, 88],
  presets: ['swell', 'slide', 'pedal', 'picked'], vibrato: ['on', 'off'],
};

// E9 neck, strings 10 to 1: B2 D3 E3 F#3 G#3 B3 E4 G#4 D#4 F#4.
const OPEN = [47, 50, 52, 54, 56, 59, 64, 68, 63, 66].sort((a, b) => a - b);

// from: start offset in semitones, glide: [start, length] of the pitch change in seconds,
// swell: volume pedal rise time (0 = pedal already down), vib: bar vibrato in cents.
const PRESETS = {
  swell: { from: 0, glide: [0, 0], swell: 0.55, vib: 9 },
  slide: { from: -2, glide: [0.06, 0.2], swell: 0, vib: 8 },
  pedal: { from: -2, glide: [0.16, 0.24], swell: 0.35, vib: 0 },
  picked: { from: 0, glide: [0, 0], swell: 0, vib: 7 },
};

// pickup distance from the bridge as a fraction of the 24.5 inch scale
const PICKUP = 0.075;
const AMP_IN = 1.15, OUT_GAIN = 0.56;

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`pedal-steel: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function onOff(name, v, def) {
  if (v === undefined || v === null) return def;
  if (v === true || v === 'on') return true;
  if (v === false || v === 'off') return false;
  throw new Error(`pedal-steel: ${name} must be 'on' or 'off', got ${String(v)}`);
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * One note. `preset` 'swell' (volume pedal swells in) | 'slide' (bar glides up a whole tone into
 * the note) | 'pedal' (a pedal raises the string a whole tone, with swell) | 'picked'.
 */
export function render({ midi = 64, velocity = 0.8, duration = 1.5, seed = 1, preset = 'swell', vibrato = 'on' } = {}) {
  if (preset == null) preset = 'swell';
  if (typeof preset !== 'string' || !Object.hasOwn(PRESETS, preset)) {
    throw new Error(`pedal-steel: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  }
  midi = Math.round(num('midi', midi, 64, ...meta.range));
  const vel = num('velocity', velocity, 0.8, 0.02, 1);
  const dur = num('duration', duration, 1.5, 0.05, 20);
  seed = num('seed', seed, 1, -Infinity, Infinity);
  const vib = onOff('vibrato', vibrato, true);
  const P = PRESETS[preset];
  const r = rng(noteSeed(seed, [midi], `pedal-steel-${preset}`));

  const f0 = midiToHz(midi);
  const start = midi + P.from;
  // the string whose open pitch lies closest below the lowest pitch of the note
  let open = OPEN[0];
  for (const o of OPEN) if (o <= start) open = o;
  if (start < OPEN[0]) open = start;
  const Popen = SR / midiToHz(open);

  const length = Math.round((dur + 0.45) * SR);
  const ratio = new Float64Array(length);
  const [g0, gl] = P.glide;
  const vibRate = 5.2 + 0.4 * r(), vibPh = r() * 2 * Math.PI;
  for (let i = 0; i < length; i++) {
    const t = i / SR;
    const u = gl > 0 ? (t - g0) / gl : 1;
    // the bar decelerates into the target, the pedal rod moves more evenly
    const g = preset === 'slide' ? 1 - (1 - clamp(u, 0, 1)) ** 2.2 : smooth(u);
    const vd = vib ? P.vib * smooth((t - 0.35 - g0 - gl) / 0.4) * Math.sin(2 * Math.PI * vibRate * t + vibPh) : 0;
    ratio[i] = 2 ** ((P.from * (1 - g) + vd / 100) / 12);
  }

  // Steel string plucked with a metal fingerpick about 12 % of the open length from the bridge.
  const fStart = f0 * 2 ** (P.from / 12);
  const beta = clamp((0.12 + 0.02 * r()) * (SR / fStart) / Popen, 0.05, 0.45);
  const excite = pluckExcitation({ f0: fStart, beta, widthSec: 0.00018 + 0.00025 * (1 - vel), noise: 0.018 * vel ** 1.3, rand: r });
  const velCut = Math.min(7200, (360 + 7000 * vel ** 2.1) * (0.75 + fStart / 340));
  lowpass(velCut, 0.7).run(excite);
  // treble strings are thinner and their sustain lower; even out the register a little
  const amp = vel ** 1.35 * clamp((f0 / 165) ** 0.5, 1, 3);
  for (let i = 0; i < excite.length; i++) excite[i] *= amp;

  // Bar and steel strings: long sustain, treble dies sooner. Two polarisations slightly apart.
  const t60lo = 7 * clamp((150 / f0) ** 0.35, 0.45, 1.3), t60hi = 1.3;
  const damp = dampCurve(length, dur, 0.08, 0.04);
  const out = new Float64Array(length);
  for (const [cents, decay, gain] of [[0, 0.75, 1], [0.4 + 0.3 * r(), 1, 0.55]]) {
    const loss = lossDesign({ f0, t60lo: t60lo * decay, t60hi: t60hi * decay, fh: 3500, fs: SR });
    const y = runVarLoop({ fs: SR, f0: f0 * 2 ** (cents / 1200), ratio, loss, excite, length, damp });
    for (let i = 0; i < length; i++) out[i] += gain * y[i];
  }

  // Magnetic pickup: string velocity at a fixed distance from the bridge, which is a fixed delay
  // of the travelling wave no matter where the bar sits.
  const D = PICKUP * Popen, Di = Math.floor(D), fr = D - Di;
  const y = new Float64Array(length);
  for (let i = 0; i < length; i++) {
    const a = i - Di >= 0 ? out[i - Di] : 0, b = i - Di - 1 >= 0 ? out[i - Di - 1] : 0;
    y[i] = out[i] - ((1 - fr) * a + fr * b);
  }
  // Pickup coil with cable capacitance: resonant low-pass near 4.5 kHz.
  lowpass(4500, 1.4).run(y);

  // Volume pedal (a pot before the amp), then a clean valve amp, a little soft at the top,
  // and an open-back speaker.
  if (P.swell > 0) {
    const s0 = Math.round(0.02 * SR);
    for (let i = 0; i < length; i++) {
      const u = (i - s0) / (P.swell * SR);
      y[i] *= u <= 0 ? 0 : u >= 1 ? 1 : Math.sin(0.5 * Math.PI * u) ** 2;
    }
  }
  // the amp stays clean for the sustained tone and only rounds off the pick transient
  for (let i = 0; i < length; i++) y[i] = Math.tanh(AMP_IN * y[i]);
  highpass(75, 0.7).run(y);
  presence(y);
  lowpass(5200, 0.8).run(y);
  dcBlock(y, 10);
  for (let i = 0; i < length; i++) y[i] *= OUT_GAIN;
  return fadeEdges(y, 0.0005, 0.03);
}

// Speaker cone breakup: a broad bump near 2.5 kHz.
function presence(y) {
  const w = 2 * Math.PI * 2500 / SR, A = 10 ** (3 / 40), al = Math.sin(w) / (2 * 0.9);
  const a0 = 1 + al / A;
  new Biquad((1 + al * A) / a0, -2 * Math.cos(w) / a0, (1 - al * A) / a0, -2 * Math.cos(w) / a0, (1 - al / A) / a0).run(y);
}
