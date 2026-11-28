import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, SVF, ceilPeak, noteSeed } from './synth/dsp.mjs';
import { Ladder, Biquad } from './rave/dsp.mjs';
import { sawInto, increments, envelope, finish } from './reese/osc.mjs';

const OS = 4, FS = SR * OS;

// LFO period in beats for each tempo division.
export const RATES = { '1/4': 1, '1/8': 0.5, '1/8T': 1 / 3, '1/16': 0.25 };
export const SHAPES = ['sine', 'triangle', 'saw', 'square'];

// Vowel formants (Hz) for the talking preset: the LFO morphs from "oo" through "oh" to "ah".
const VOWELS = [[320, 800, 2300], [520, 900, 2400], [760, 1150, 2500]];

// saws: detune in cents of the two saws; pulse: square amount mixed into each; sub: sine at the note.
// lo/hi: cutoff range swept by the LFO, in multiples of the note frequency plus an absolute floor.
// pm: phase-modulation index swept with the LFO (sine at the note frequency, so the pitch stays put).
const PRESETS = {
  classic: { rate: '1/8', shape: 'sine', saws: 9, pulse: 0.35, sub: 0.55, lo: 90, hi: 3600, res: 0.55, drive: 2.2, bias: 0.1, post: 7000, gain: 0.62 },
  talk: { rate: '1/8T', shape: 'triangle', saws: 6, pulse: 0.2, sub: 0.5, formant: true, lo: 300, hi: 5000, res: 0.2, drive: 1.8, bias: 0.05, post: 6000, gain: 0.72 },
  growl: { rate: '1/16', shape: 'saw', saws: 14, pulse: 0.5, sub: 0.45, lo: 160, hi: 4500, res: 0.7, drive: 4, bias: 0.2, pm: 2.2, post: 5200, gain: 0.72 },
  sub: { rate: '1/4', shape: 'sine', saws: 4, pulse: 0, sub: 0.9, lo: 60, hi: 900, res: 0.35, drive: 1.2, bias: 0, post: 3000, gain: 0.42 },
};

export const meta = { name: 'Wobble Bass', range: [24, 60], presets: Object.keys(PRESETS), rate: Object.keys(RATES), shape: SHAPES };

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`wobble-bass: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

function oneOf(name, v, def, list) {
  if (v === undefined || v === null) return def;
  if (!list.includes(v)) throw new Error(`wobble-bass: unknown ${name} ${v}, use one of ${list.join(', ')}`);
  return v;
}

// Unipolar LFO in [0, 1], starting at 0 on the note so every note opens from closed.
function lfoValue(shape, ph) {
  const p = ph - Math.floor(ph);
  if (shape === 'sine') return 0.5 - 0.5 * Math.cos(2 * Math.PI * p);
  if (shape === 'triangle') return p < 0.5 ? 2 * p : 2 - 2 * p;
  if (shape === 'saw') return 1 - p;
  return p < 0.5 ? 1 : 0;
}

// Asymmetric tanh stage, zero at zero input; the bias adds even harmonics.
const shaper = (x, d, b) => (Math.tanh(d * (x + b)) - Math.tanh(d * b)) / d;

/**
 * A dubstep wobble. The LFO is locked to `bpm` with `rate` ('1/4', '1/8', '1/8T', '1/16') and
 * restarts on every note; `shape` picks its waveform. Mono.
 */
export function render({
  midi = 36, velocity = 0.8, duration = 1, seed = 1, preset = 'classic', bpm = 140, rate, shape,
} = {}) {
  if (preset == null) preset = 'classic';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`wobble-bass: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  midi = num('midi', midi, 36, ...meta.range);
  const vel = num('velocity', velocity, 0.8, 0, 1);
  const dur = num('duration', duration, 1, 0.02, 30);
  num('seed', seed, 1, -Infinity, Infinity);
  const tempo = num('bpm', bpm, 140, 60, 200);
  const div = oneOf('rate', rate, P.rate, meta.rate);
  const shp = oneOf('shape', shape, P.shape, SHAPES);

  const rand = rng(noteSeed(seed, [midi], `wobble-bass-${preset}`));
  const f0 = midiToHz(midi), rel = 0.04;
  const n = Math.round((dur + rel + 0.01) * FS);
  const lfoHz = tempo / 60 / RATES[div];

  const x = new Float64Array(n);
  for (const s of [-1, 1]) {
    const inc = increments(n, FS, f0, null, () => s * P.saws / 2);
    sawInto(x, inc, { phase: rand(), gain: 0.5, pulse: P.pulse, pw: 0.5 });
  }

  const env = envelope({ a: 0.003, d: 0.4, s: 0.92, r: rel, gate: dur });
  const lad = new Ladder(FS), post = [Biquad.lowpass(P.post, 0.54, FS), Biquad.lowpass(P.post, 1.31, FS)];
  const fm = P.formant ? [0, 1, 2].map(() => new SVF(FS)) : null;
  const smooth = 1 - Math.exp(-1 / (0.0025 * FS));
  const d = P.drive * (0.45 + 0.75 * vel);
  const velAmp = 0.05 + 0.95 * vel ** 1.3;
  const hiEff = P.lo + (P.hi - P.lo) * (0.18 + 1.05 * vel * vel);
  const topScale = 0.55 + 0.65 * vel;
  const subScale = P.sub * (1.05 - 0.35 * vel);
  let lf = 0, subPh = 0, pmPh = 0;
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / FS;
    lf += smooth * (lfoValue(shp, lfoHz * t) - lf);
    let v = x[i];
    if (P.pm) {
      // Phase modulation of the saw stack by a sine at the note: sidebands stay harmonic.
      pmPh += f0 / FS; if (pmPh >= 1) pmPh -= 1;
      v = v * (1 - 0.3 * lf) + 0.3 * lf * Math.sin(2 * Math.PI * pmPh + P.pm * lf * v);
    }
    if (fm) {
      const k = lf * 2, a = Math.min(1, Math.floor(k)), u = k - a;
      let s = 0;
      for (let j = 0; j < 3; j++) {
        const f = VOWELS[a][j] + (VOWELS[Math.min(2, a + 1)][j] - VOWELS[a][j]) * u;
        fm[j].set(f, 6 + 2 * j);
        fm[j].tick(v);
        s += fm[j].bp * fm[j].k * [1, 0.7, 0.35][j];
      }
      v = 1.6 * s + 0.15 * v;
    }
    const fc = Math.min(P.lo + 2 * f0, 0.4 * FS) * ((hiEff + 4 * f0) / (P.lo + 2 * f0)) ** lf;
    lad.set(fc, P.res);
    v = lad.tick(v, 1.3);
    v = shaper(1.4 * v, d, P.bias);
    v = post[1].tick(post[0].tick(v));
    subPh += f0 / FS; if (subPh >= 1) subPh -= 1;
    y[i] = (v * topScale + subScale * Math.sin(2 * Math.PI * subPh)) * env(t) * velAmp;
  }
  const [out] = finish([y], OS, { gain: P.gain, dcHz: 12 });
  ceilPeak([out], -1);
  return out;
}
