import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { noteSeed } from './synth/dsp.mjs';
import { bodyModes } from './strings-plucked/body.mjs';
import { num, pick, edges } from './electric-guitar/dsp.mjs';
import { interp, lossCurve, playString, addClick, radiate, CHORDS } from './mandolin/course.mjs';

// Concert zither in Munich tuning. Five melody strings over a fretted fingerboard, from the bass
// side: c g d1 a1 (brass) a1 (steel). Beside them run the free strings, plucked open with the
// fingers: twelve accompaniment strings g#3 to g4 in the circle of fifths, the basses an octave
// lower and the contrabasses another octave down.
const MELODY = [48, 55, 62, 69, 69];
const MELODY_B = [1.3e-4, 9e-5, 4e-5, 3.5e-5, 3e-5];
// Brass loses its high partials faster than steel.
const MELODY_HI = [0.7, 0.8, 1, 0.65, 1];
const SCALE = 0.43;
const MAX_FRET = 29;
const FREE_LO = 32, FREE_HI = 67;

function freeString(midi) {
  if (midi >= 56) return { L: 0.42, B: 4e-5, hi: 1 };
  if (midi >= 44) return { L: 0.48, B: 1.1e-4, hi: 0.75 };
  return { L: 0.52, B: 1.6e-4, hi: 0.6 };
}

const PRESETS = {
  // Thumb ring (Zitherring) close to the bridge: the bright, metallic melody tone.
  melody: { from: 0.055, contact: 0.0015, release: 0, click: 0.4, out: 1 },
  // A single free string plucked with the flesh of a finger.
  accompaniment: { from: 0.08, contact: 0.01, release: 0.0002, click: 0.05, out: 1.27, free: true },
  // Three fingers pull a triad on the accompaniment strings at once.
  chord: { from: 0.08, contact: 0.01, release: 0.0002, click: 0.05, out: 0.62, free: true, chord: true },
};

export const meta = {
  name: 'Zither', range: [FREE_LO, MELODY[4] + MAX_FRET], presets: Object.keys(PRESETS),
  ranges: { melody: [MELODY[0], MELODY[4] + MAX_FRET], accompaniment: [FREE_LO, FREE_HI], chord: [44, FREE_HI] },
  chord: Object.keys(CHORDS),
};

const W = 'zither.render';
const OUT = 1.98;

// Flat box of spruce on a table, sound hole in the middle: a plate whose low modes sit closer
// together than on a guitar, with the table adding mass and some damping.
const MODES = bodyModes({
  modes: [[170, 12, 0.8], [235, 15, 1.0], [310, 18, 0.75], [395, 22, 0.6], [480, 24, 0.55], [610, 26, 0.45],
    [780, 28, 0.4], [960, 30, 0.32]],
  dense: { seed: 61, from: 1050, to: 7500, spacing: 0.06, q: 32, gain: 0.16 },
});

// The open strings that ring along through the bridge: free strings and open melody strings.
// Each harmonic is a narrow resonator with the string's own decay time.
const SYMPATHETIC = [];
for (let m = FREE_LO; m <= FREE_HI; m++) SYMPATHETIC.push(m);
SYMPATHETIC.push(...MELODY.slice(0, 4));

function sympathetic(force, playing, level) {
  const out = new Float64Array(force.length);
  if (level <= 0) return out;
  const modes = [];
  for (const m of SYMPATHETIC) {
    if (playing.includes(m)) continue;
    const f = midiToHz(m);
    for (let h = 1; h <= 5 && f * h < 2600; h++) {
      const fh = f * h, t60 = interp(fh, 131, 5, 880, 2.5);
      modes.push([fh, Math.PI * fh * t60 / Math.log(1000), level / h]);
    }
  }
  // The same two-pole resonators as strings-plucked/filters.mjs resonator(), run side by side: they
  // share the input, so x[n] - x[n-2] is computed once per sample.
  const K = modes.length, g = new Float64Array(K), a1 = new Float64Array(K), a2 = new Float64Array(K);
  const y1 = new Float64Array(K), y2 = new Float64Array(K);
  modes.forEach(([f, q, gain], k) => {
    const w = 2 * Math.PI * f / SR, rr = Math.exp(-w / (2 * q));
    a1[k] = -2 * rr * Math.cos(w); a2[k] = rr * rr; g[k] = gain * (1 - rr * rr) / 2;
  });
  let x1 = 0, x2 = 0;
  for (let i = 0; i < force.length; i++) {
    const d = force[i] - x2;
    x2 = x1; x1 = force[i];
    let acc = 0;
    for (let k = 0; k < K; k++) {
      const y = g[k] * d - a1[k] * y1[k] - a2[k] * y2[k];
      y2[k] = y1[k]; y1[k] = y; acc += y;
    }
    out[i] = acc;
  }
  return out;
}

export function render({
  midi = 69, velocity = 0.8, duration = 1, seed = 1, preset = 'melody', chord = 'major', resonance, string,
} = {}) {
  preset = pick(W, 'preset', preset, 'melody', meta.presets);
  const P = PRESETS[preset];
  chord = pick(W, 'chord', chord, 'major', meta.chord);
  const [lo, hi] = meta.ranges[preset];
  midi = num(W, 'midi', midi, P.free ? 60 : 69, lo, hi);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1, 0, 30);
  num(W, 'seed', seed, 1, -1e15, 1e15);
  const res = num(W, 'resonance', resonance, 0.5, 0, 1);
  if (string !== undefined && string !== null) {
    if (P.free) throw new Error(`${W}: string only applies to the melody preset`);
    if (!(Number.isInteger(string) && string >= 0 && string <= 4)) throw new Error(`${W}: string must be an integer from 0 to 4, got ${String(string)}`);
    if (midi < MELODY[string] || midi - MELODY[string] > MAX_FRET) throw new Error(`${W}: midi ${midi} is not playable on string ${string}`);
  }
  const r = rng(noteSeed(seed, [midi], `zither-${preset}-${chord}-${string ?? -1}`));

  // Each sounding string: pitch, vibrating length, stiffness, high-frequency loss factor, onset.
  let notes;
  if (!P.free) {
    let s = string ?? -1;
    if (s < 0) { s = 0; for (let i = 0; i < MELODY.length; i++) if (MELODY[i] <= midi && i !== 3) s = i; }
    const fret = midi - MELODY[s];
    notes = [{ midi, L: SCALE * 2 ** (-fret / 12), B: MELODY_B[s] * 2 ** (2 * fret / 12), hi: MELODY_HI[s], at: 0, amp: 1 }];
  } else if (P.chord) {
    const root = Math.round(midi);
    notes = CHORDS[chord].map((pc, k) => {
      const m = 56 + ((((root + pc - 56) % 12) + 12) % 12);
      return { midi: m, ...freeString(m), at: k * 0.002 * (0.5 + r()), amp: (k ? 0.85 : 1) * (0.9 + 0.2 * r()) };
    });
  } else {
    notes = [{ midi, ...freeString(midi), at: 0, amp: 1 }];
  }

  const length = Math.round((duration + 0.6) * SR);
  const amp = v ** 1.3;
  const force = new Float64Array(length);
  for (const n of notes) {
    const detuneCents = 0.9 + 0.9 * r();
    const f0 = midiToHz(n.midi) * 2 ** (((r() - 0.5) * 1 - 0.5 * detuneCents) / 1200);
    const velCut = Math.min(8800, (280 + 8500 * v ** 2.3) * (0.72 + f0 / 380));
    const stroke = {
      at: n.at, amp: amp * n.amp, beta: Math.min(0.45, P.from * (0.9 + 0.2 * r()) / n.L),
      widthSec: P.contact * (1 + (1 - v)) * (0.85 + 0.3 * r()) / (2 * n.L * f0) + 0.00002 + P.release,
      noise: 0.045 * v ** 1.3, velCut,
    };
    const damp = lossCurve(length, { release: duration, releaseT60: 0.15, f0 });
    const y = playString({
      f0, B: n.B, nDisp: 3, fh: 5000, strokes: [stroke], length, damp, r, decayRatio: 0.42, weakGain: 0.58, detuneCents,
      t60lo: interp(f0, 131, 8, 880, 3.5) * (0.92 + 0.16 * r()), t60hi: interp(f0, 131, 1.6, 880, 1.0) * n.hi,
    });
    for (let i = 0; i < length; i++) force[i] += y[i];
    addClick(force, { at: n.at, level: P.click * v ** 1.5 * n.amp * 0.12, ms: P.free ? 3 : 1.5, fc: P.free ? 2200 : 5200 + 1500 * r(), q: P.free ? 0.8 : 1.4, r });
  }
  const sym = sympathetic(force, notes.map((n) => n.midi), 0.12 * res);
  for (let i = 0; i < length; i++) force[i] += sym[i];

  const y = radiate(force, { modes: MODES, direct: 0.45, hp: 110, tilt: 1000, lp: 9000 });
  const g = OUT * P.out;
  for (let i = 0; i < y.length; i++) {
    const sOut = y[i] * g;
    y[i] = Math.abs(sOut) > 0.85 ? Math.sign(sOut) * (0.85 + 0.1 * Math.tanh((Math.abs(sOut) - 0.85) / 0.1)) : sOut;
  }
  return edges(y, 0.0005, 0.15);
}
