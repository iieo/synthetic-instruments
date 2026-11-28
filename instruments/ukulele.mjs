import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { noteSeed } from './synth/dsp.mjs';
import { bodyModes } from './strings-plucked/body.mjs';
import { num, pick, edges } from './electric-guitar/dsp.mjs';
import { interp, lossCurve, playString, addClick, radiate, CHORDS } from './mandolin/course.mjs';

// Re-entrant tuning, strings in playing order from the top: g4 c4 e4 a4. The g string sits above
// the c, so a strum runs high, low, middle, high instead of low to high.
const OPEN = [67, 60, 64, 69];
const SCALE = 0.38;
const MAX_FRET = 15;
// Fluorocarbon strings: E about 6 GPa, so stiffness barely matters.
const B_OPEN = [1.8e-5, 3e-5, 2.4e-5, 1.6e-5];

const PRESETS = {
  // Flesh of thumb or finger over the end of the neck: a single, warm note that opens up when played hard.
  finger: { from: 0.085, contact: 0.0065, release: 0.00008, click: 0.12, out: 1.08 },
  // Index fingernail through all four strings, a chord on the root `midi`.
  strum: { from: 0.13, contact: 0.004, click: 0.25, out: 0.415, strum: true },
  // The same strum, muted by the fretting hand right after: the percussive chop.
  chunk: { from: 0.13, contact: 0.004, click: 0.9, out: 0.36, strum: true, mute: 0.035 },
};

export const meta = {
  name: 'Ukulele', range: [60, OPEN[3] + MAX_FRET], presets: Object.keys(PRESETS),
  chord: Object.keys(CHORDS), direction: ['down', 'up'],
};

const W = 'ukulele.render';
const OUT = 1.65;

// Small laminated body: air mode near 280 Hz, top modes from about 420 Hz.
const MODES = bodyModes({
  modes: [[280, 14, 1.1], [420, 18, 0.9], [520, 22, 0.5], [700, 26, 0.4], [900, 30, 0.3], [1150, 34, 0.25]],
  dense: { seed: 31, from: 1250, to: 5000, spacing: 0.08, q: 26, gain: 0.12 },
});

// Lowest fret that makes a chord tone on each string. Gives the usual first-position shapes:
// C 0003, F 2010, G 0232, Am 2000, G7 0212.
export function voicing(root, chord) {
  const pcs = CHORDS[chord];
  return OPEN.map((o) => {
    for (let f = 0; f < 12; f++) if (pcs.includes((((o + f - root) % 12) + 12) % 12)) return o + f;
    return o;
  });
}

export function render({
  midi = 60, velocity = 0.8, duration = 1, seed = 1, preset = 'finger', chord = 'major', direction = 'down', string,
} = {}) {
  preset = pick(W, 'preset', preset, 'finger', meta.presets);
  const P = PRESETS[preset];
  chord = pick(W, 'chord', chord, 'major', meta.chord);
  direction = pick(W, 'direction', direction, 'down', meta.direction);
  midi = num(W, 'midi', midi, 60, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1, 0, 30);
  num(W, 'seed', seed, 1, -1e15, 1e15);
  if (string !== undefined && string !== null) {
    if (!(Number.isInteger(string) && string >= 0 && string <= 3)) throw new Error(`${W}: string must be an integer from 0 to 3, got ${String(string)}`);
    if (!P.strum && (midi < OPEN[string] || midi - OPEN[string] > MAX_FRET)) throw new Error(`${W}: midi ${midi} is not playable on string ${string}`);
  }
  const r = rng(noteSeed(seed, [midi], `ukulele-${preset}-${chord}-${direction}-${string ?? -1}`));

  // Which strings sound, at which pitch, and when the finger reaches them.
  let notes;
  if (P.strum) {
    const pitches = voicing(Math.round(midi) % 12, chord);
    const order = direction === 'down' ? [0, 1, 2, 3] : [3, 2, 1, 0];
    const spread = (0.022 + 0.025 * (1 - v)) * (0.85 + 0.3 * r()) * (direction === 'up' ? 0.8 : 1);
    notes = order.map((s, k) => ({
      s, midi: pitches[s], at: (k / 3) * spread * (0.85 + 0.3 * r()), amp: (direction === 'up' ? 0.8 : 1) * (1 - 0.08 * k) * (0.9 + 0.2 * r()),
    }));
  } else {
    let s = string ?? -1;
    if (s < 0) {
      let best = Infinity;
      for (let i = 0; i < OPEN.length; i++) {
        const f = midi - OPEN[i];
        if (f >= 0 && f <= MAX_FRET && f < best) { best = f; s = i; }
      }
    }
    notes = [{ s, midi, at: 0, amp: 1 }];
  }

  const hold = P.mute ? P.mute : duration;
  const length = Math.round(((P.mute ? 0.25 : duration + 0.3)) * SR);
  const amp = v ** 1.3;
  const force = new Float64Array(length);
  for (const n of notes) {
    const fret = Math.max(0, n.midi - OPEN[n.s]);
    const L = SCALE * 2 ** (-fret / 12);
    const detuneCents = 2.4 + 1.6 * r();
    const f0 = midiToHz(n.midi) * 2 ** (((r() - 0.5) * 1 - 0.45 * detuneCents) / 1200);
    const beta = Math.min(0.45, P.from * (0.9 + 0.2 * r()) / L);
    const widthSec = P.contact * (1 + (1 - v)) * (0.85 + 0.3 * r()) / (2 * L * f0) + 0.00004 + (P.release || 0);
    const velCut = Math.min(7200, f0 * (0.95 + 15 * v ** 2.9));
    const stroke = { at: n.at, amp: amp * n.amp * (direction === 'up' && P.strum ? -1 : 1), beta, widthSec, noise: 0.045 * v ** 1.3, velCut };
    const damp = lossCurve(length, { release: n.at + hold, releaseT60: P.mute ? 0.04 : 0.1, f0 });
    const y = playString({
      f0, B: B_OPEN[n.s] * 2 ** (2 * fret / 12), nDisp: 2,
      t60lo: interp(f0, 262, 3.0, 880, 1.8) * (0.92 + 0.16 * r()), t60hi: interp(f0, 262, 1.1, 880, 0.85), fh: 4200,
      strokes: [stroke], length, damp, r, decayRatio: 0.88, weakGain: 0.82, detuneCents,
    });
    for (let i = 0; i < length; i++) force[i] += y[i];
    addClick(force, { at: n.at, level: P.click * v ** 1.5 * n.amp * 0.1, ms: 3, fc: 2600 + 1200 * r(), r });
  }
  // The fretting hand landing on the strings.
  if (P.mute) addClick(force, { at: P.mute, level: 0.5 * v, ms: 8, fc: 900, q: 0.7, r });

  const y = radiate(force, { modes: MODES, direct: 0.35, hp: 200, tilt: 900, lp: 7000 });
  const g = OUT * P.out;
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return edges(y, 0.0005, P.mute ? 0.05 : 0.02);
}
