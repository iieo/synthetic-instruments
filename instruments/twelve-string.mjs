import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { noteSeed } from './synth/dsp.mjs';
import { bodyModes } from './strings-plucked/body.mjs';
import { num, pick, edges } from './electric-guitar/dsp.mjs';
import { interp, lossCurve, playString, addClick, radiate, CHORDS } from './mandolin/course.mjs';

// Six courses in standard tuning E2 A2 D3 G3 B3 E4. The four low courses pair the main string with
// a thin string an octave higher, the B and E courses are unison pairs.
const OPEN = [40, 45, 50, 55, 59, 64];
const OCTAVE = [true, true, true, true, false, false];
const SCALE = 0.645;
const MAX_FRET = 19;
const B_MAIN = [1.0e-4, 7.0e-5, 5.0e-5, 4.0e-5, 3.0e-5, 2.8e-5];
// Plain octave strings, 0.2 to 0.36 mm.
const B_OCT = [2.6e-5, 2.8e-5, 3.0e-5, 2.8e-5];

const PRESETS = {
  // Flat pick 10 cm from the bridge, one course.
  pick: { from: 0.1, contact: 0.002, click: 0.35, out: 0.89 },
  // Thumb and fingers over the sound hole.
  finger: { from: 0.14, contact: 0.011, release: 0.00025, click: 0.08, out: 1.24 },
  // Flat pick across the strings: a barre chord on the root `midi`.
  strum: { from: 0.12, contact: 0.003, click: 0.25, out: 0.535, strum: true },
};

export const meta = {
  name: 'Twelve-string guitar', range: [OPEN[0], OPEN[5] + MAX_FRET], presets: Object.keys(PRESETS),
  chord: Object.keys(CHORDS), direction: ['down', 'up'],
};

const W = 'twelve-string.render';
const OUT = 1.65;

// Jumbo body with a heavier top braced for the extra tension: the modes of the steel-string guitar
// moved a little lower, air mode near 95 Hz, a dense set of weaker modes up to 8 kHz.
const MODES = bodyModes({
  modes: [[95, 14, 1.0], [180, 18, 0.9], [215, 20, 0.5], [360, 28, 0.42], [430, 30, 0.36], [575, 32, 0.3],
    [730, 36, 0.24], [1000, 40, 0.2]],
  dense: { seed: 53, from: 1100, to: 8000, spacing: 0.06, q: 32, gain: 0.15 },
});

// Frets of a barre chord: E shape (root on the low E string) or A shape (root on the A string,
// low E silent), whichever sits lower on the neck. Fret 0 gives the open E and A chords.
const SHAPE_E = { major: [0, 2, 2, 1, 0, 0], minor: [0, 2, 2, 0, 0, 0], seventh: [0, 2, 0, 1, 0, 0] };
const SHAPE_A = { major: [null, 0, 2, 2, 2, 0], minor: [null, 0, 2, 2, 1, 0], seventh: [null, 0, 2, 0, 2, 0] };
export function voicing(root, chord) {
  const rE = (((root - 40) % 12) + 12) % 12, rA = (((root - 45) % 12) + 12) % 12;
  const [shape, base] = rE <= rA ? [SHAPE_E[chord], rE] : [SHAPE_A[chord], rA];
  return shape.map((f, s) => (f === null ? null : OPEN[s] + base + f));
}

export function render({
  midi = 52, velocity = 0.8, duration = 1, seed = 1, preset = 'pick', chord = 'major', direction = 'down', string,
} = {}) {
  preset = pick(W, 'preset', preset, 'pick', meta.presets);
  const P = PRESETS[preset];
  chord = pick(W, 'chord', chord, 'major', meta.chord);
  direction = pick(W, 'direction', direction, 'down', meta.direction);
  midi = num(W, 'midi', midi, 52, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1, 0, 30);
  num(W, 'seed', seed, 1, -1e15, 1e15);
  if (string !== undefined && string !== null) {
    if (!(Number.isInteger(string) && string >= 0 && string <= 5)) throw new Error(`${W}: string must be an integer from 0 to 5, got ${String(string)}`);
    if (!P.strum && (midi < OPEN[string] || midi - OPEN[string] > MAX_FRET)) throw new Error(`${W}: midi ${midi} is not playable on string ${string}`);
  }
  const r = rng(noteSeed(seed, [midi], `twelve-string-${preset}-${chord}-${direction}-${string ?? -1}`));

  // Courses that sound, their pitch and the moment the pick reaches them.
  let notes;
  if (P.strum) {
    const pitches = voicing(Math.round(midi) % 12, chord);
    // An upstroke mostly catches the four high courses.
    let order = [0, 1, 2, 3, 4, 5].filter((s) => pitches[s] !== null);
    if (direction === 'up') order = order.filter((s) => s >= 2).reverse();
    const spread = (0.03 + 0.035 * (1 - v)) * (0.85 + 0.3 * r());
    notes = order.map((s, k) => ({
      s, midi: pitches[s], at: (k / (order.length - 1)) * spread * (0.85 + 0.3 * r()),
      amp: (direction === 'up' ? 0.75 : 1) * (0.88 + 0.24 * r()),
    }));
  } else {
    let s = string ?? -1;
    if (s < 0) { s = 0; for (let i = 0; i < OPEN.length; i++) if (OPEN[i] <= midi) s = i; }
    notes = [{ s, midi, at: 0, amp: 1 }];
  }

  const length = Math.round((duration + 0.3) * SR);
  const amp = v ** 1.12;
  const sign = direction === 'up' && P.strum ? -1 : 1;
  const force = new Float64Array(length);
  for (const n of notes) {
    const fret = Math.max(0, n.midi - OPEN[n.s]);
    const L = SCALE * 2 ** (-fret / 12);
    const fNote = midiToHz(n.midi) * 2 ** ((r() - 0.5) * 1 / 1200);
    const beta = Math.min(0.45, P.from * (0.9 + 0.2 * r()) / L);
    const gap = 0.0006 + 0.0006 * r();
    const detune = 0.8 + 1.0 * r();
    // On a downstroke the pick meets the thin octave string first; on an upstroke the main string.
    for (let k = 0; k < 2; k++) {
      const octave = OCTAVE[n.s] && k === 1;
      const f0 = octave ? fNote * 2 : fNote * (OCTAVE[n.s] ? 1 : 2 ** ((k ? 0.5 : -0.5) * detune / 1200));
      const first = OCTAVE[n.s] ? octave : k === 0;
      const velCut = Math.min(9200, f0 * (1.55 + 14 * v ** 2.5));
      const stroke = {
        at: n.at + (first === (sign > 0) ? 0 : gap), amp: sign * amp * n.amp * (octave ? 0.75 : 1),
        beta: Math.min(0.5, beta * (0.95 + 0.1 * r())),
        widthSec: P.contact * (1 + (1 - v)) * (0.85 + 0.3 * r()) / (2 * L * f0) + 0.00002 + (P.release || 0),
        noise: 0.05 * v ** 1.3, velCut,
      };
      const t60lo = interp(f0, 82, 12, 660, 4) * (0.92 + 0.16 * r());
      const t60hi = interp(f0, 82, 1.2, 660, 1.7) * (n.s < 3 && !octave ? 0.6 : 1);
      const damp = lossCurve(length, { release: duration, releaseT60: 0.12, f0 });
      const y = playString({
        f0, B: (octave ? B_OCT[n.s] : B_MAIN[n.s]) * 2 ** (2 * fret / 12), nDisp: octave ? 0 : 3,
        t60lo, t60hi, fh: 5000, strokes: [stroke], length, damp, r, decayRatio: 0.6, weakGain: 0.6,
      });
      for (let i = 0; i < length; i++) force[i] += y[i];
    }
    addClick(force, { at: n.at, level: P.click * v * n.amp * 0.1, ms: 3, fc: 3500 + 1500 * r(), r });
  }

  const y = radiate(force, { modes: MODES, direct: 0.5, hp: 90, tilt: 1200, lp: 9500 });
  const g = OUT * P.out;
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return edges(y, 0.0005, 0.02);
}
