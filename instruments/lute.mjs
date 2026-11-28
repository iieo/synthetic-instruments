import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { noteSeed } from './synth/dsp.mjs';
import { bodyModes } from './strings-plucked/body.mjs';
import { num, pick, edges } from './electric-guitar/dsp.mjs';
import { interp, lossCurve, playString, addClick, radiate } from './mandolin/course.mjs';

// Renaissance lute in G, six courses: G2 C3 F3 A3 D4 g4. The three low courses carry an octave
// string beside the main string, the next two are unison pairs, the top course (chanterelle) is single.
const OPEN = [43, 48, 53, 57, 62, 67];
const COURSE = [[0, 12], [0, 12], [0, 12], [0, 0], [0, 0], [0]];
const SCALE = 0.6;
const MAX_FRET = 10;
// Gut: E about 5 GPa, so stiffness is small even on the thick basses.
const B_MAIN = [2.2e-5, 1.8e-5, 1.5e-5, 1.2e-5, 1.0e-5, 0.9e-5];
const B_OCT = 0.9e-5;

const PRESETS = {
  // Flesh of the finger tip near the rose, about a fifth of the string from the bridge.
  finger: { from: 0.12, contact: 0.012, release: 0.00025, click: 0.06, t60: 1, fh: 2200, lp: 5000, out: 1.15 },
  // Close to the bridge: thin and nasal, the octave strings stand out.
  ponticello: { from: 0.035, contact: 0.007, click: 0.12, t60: 1, fh: 2600, lp: 6500, out: 1.32 },
  // The heel of the plucking hand rests on the strings at the bridge.
  muted: { from: 0.1, contact: 0.012, release: 0.0003, click: 0.08, t60: 0.14, fh: 1200, lp: 2600, out: 1.26 },
};

export const meta = { name: 'Lute', range: [OPEN[0], OPEN[5] + MAX_FRET], presets: Object.keys(PRESETS) };

const W = 'lute.render';
const OUT = 1.48;

// Thin spruce belly with a carved rose over a stiff bowl of ribs: air mode near 120 Hz, then belly
// modes from 200 Hz on that are less damped than on a guitar.
const MODES = bodyModes({
  modes: [[118, 12, 0.9], [205, 16, 1.0], [270, 20, 0.7], [345, 24, 0.6], [430, 26, 0.55], [560, 28, 0.5],
    [700, 30, 0.42], [880, 32, 0.36], [1100, 34, 0.3]],
  dense: { seed: 41, from: 1200, to: 5000, spacing: 0.07, q: 30, gain: 0.14 },
});

export function render({
  midi = 57, velocity = 0.8, duration = 1, seed = 1, preset = 'finger', pluckPosition, course,
} = {}) {
  preset = pick(W, 'preset', preset, 'finger', meta.presets);
  const P = PRESETS[preset];
  midi = num(W, 'midi', midi, 57, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1, 0, 30);
  num(W, 'seed', seed, 1, -1e15, 1e15);
  const pp = num(W, 'pluckPosition', pluckPosition, null, 0.02, 0.98);
  let c = course ?? -1;
  if (course !== undefined && course !== null) {
    if (!(Number.isInteger(course) && course >= 0 && course <= 5)) throw new Error(`${W}: course must be an integer from 0 to 5, got ${String(course)}`);
    if (midi < OPEN[c] || midi - OPEN[c] > MAX_FRET) throw new Error(`${W}: midi ${midi} is not playable on course ${c}`);
  } else {
    c = 0;
    for (let i = 0; i < OPEN.length; i++) if (OPEN[i] <= midi) c = i;
  }
  const r = rng(noteSeed(seed, [midi], `lute-${preset}-${c}`));

  const fret = midi - OPEN[c];
  const L = SCALE * 2 ** (-fret / 12);
  const fNote = midiToHz(midi) * 2 ** ((r() - 0.5) * 1 / 1200);
  const length = Math.round((duration + 0.3) * SR);
  const amp = v ** 1.3;
  const beta0 = pp == null ? P.from * (0.88 + 0.24 * r()) / L : Math.min(pp, 1 - pp);
  // Tight double-course finger release (independent of velocity to avoid phase comb-filtering).
  const gap = (0.0004 + 0.0004 * r());
  const detune = 0.8 + 1.0 * r();
  const strings = COURSE[c];
  const force = new Float64Array(length);
  strings.forEach((oct, k) => {
    const f0 = fNote * 2 ** (oct / 12) * (strings.length > 1 && !oct ? 2 ** ((k ? 0.5 : -0.5) * detune / 1200) : 1);
    const octave = oct > 0;
    const B = (octave ? B_OCT : B_MAIN[c]) * 2 ** (2 * fret / 12);
    const t60lo = interp(f0, 98, 4.5, 392, 2.5) * P.t60 * (0.92 + 0.16 * r());
    const t60hi = interp(f0, 98, 0.6, 392, 0.5) * Math.max(0.4, P.t60);
    // Thin octave strings are lighter and are hit a little harder for the same finger force.
    const g = octave ? 0.7 : 1;
    const velCut = Math.min(P.lp, f0 * (0.92 + 15 * v ** 2.9));
    const stroke = {
      at: strings.length === 1 ? 0 : strings[1] === 12 ? (octave ? 0 : gap) : (k ? gap : 0),
      amp: amp * g, beta: Math.min(0.5, beta0 * (0.95 + 0.1 * r())),
      widthSec: P.contact * (1 + (1 - v)) * (0.85 + 0.3 * r()) / (2 * L * f0) + 0.00004 + (P.release || 0),
      noise: 0.035 * v ** 1.3, velCut,
    };
    const damp = lossCurve(length, { release: duration, releaseT60: 0.1, f0 });
    const y = playString({
      f0, B, nDisp: 2, t60lo, t60hi, fh: P.fh, strokes: [stroke], length, damp, r, decayRatio: 0.8, weakGain: 0.7,
    });
    for (let i = 0; i < length; i++) force[i] += y[i];
  });
  addClick(force, { at: 0, level: P.click * v ** 1.5 * 0.12, ms: 3, fc: 2000 + 800 * r(), r });

  const y = radiate(force, { modes: MODES, direct: 0.3, hp: 95, tilt: 700, lp: P.lp });
  const g = OUT * P.out;
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return edges(y, 0.0005, 0.02);
}
