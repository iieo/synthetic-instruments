import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { noteSeed } from './synth/dsp.mjs';
import { bodyModes } from './strings-plucked/body.mjs';
import { num, pick, edges } from './electric-guitar/dsp.mjs';
import { interp, lossCurve, playString, addClick, radiate } from './mandolin/course.mjs';

// Four courses of two steel strings in unison, tuned in fifths like a violin: G3 D4 A4 E5.
const OPEN = [55, 62, 69, 76];
const SCALE = 0.35;
const MAX_FRET = 20;
// B = pi^3 E d^4 / (64 T L^2) for a light mandolin set (wound G and D) on the short scale.
const B_OPEN = [8e-5, 9e-5, 1.4e-4, 6e-5];

const PRESETS = {
  // Flat pick 7 cm from the bridge, one downstroke through both strings of the course.
  pick: { from: 0.07, contact: 0.002, click: 0.5, out: 1 },
  // The same pick moving down and up through the course for as long as the note is held.
  tremolo: { from: 0.07, contact: 0.0025, click: 0.35, out: 1.02, tremolo: true },
  // Picked over the end of the fingerboard with a softer stroke: rounder, fewer high partials.
  warm: { from: 0.12, contact: 0.005, release: 0.0001, click: 0.2, out: 1.03, lp: 4200 },
};

export const meta = {
  name: 'Mandolin', range: [OPEN[0], OPEN[3] + MAX_FRET], presets: Object.keys(PRESETS),
};

const W = 'mandolin.render';
const OUT = 1.32;

// Carved spruce top over a shallow body. Estimated: the small body puts the air mode near 290 Hz,
// the first top modes above it, then a dense, fixed set of weaker plate modes.
const MODES = bodyModes({
  modes: [[290, 14, 1.0], [440, 18, 0.9], [560, 22, 0.6], [760, 26, 0.5], [990, 30, 0.42], [1250, 32, 0.32]],
  dense: { seed: 23, from: 1350, to: 7500, spacing: 0.06, q: 30, gain: 0.16 },
});

export function render({
  midi = 69, velocity = 0.8, duration = 1, seed = 1, preset = 'pick', tremoloRate, pluckPosition, string,
} = {}) {
  preset = pick(W, 'preset', preset, 'pick', meta.presets);
  const P = PRESETS[preset];
  midi = num(W, 'midi', midi, 69, meta.range[0], meta.range[1]);
  const v = num(W, 'velocity', velocity, 0.8, 0.05, 1);
  duration = num(W, 'duration', duration, 1, 0, 30);
  num(W, 'seed', seed, 1, -1e15, 1e15);
  const rate = num(W, 'tremoloRate', tremoloRate, 13, 4, 20);
  const pp = num(W, 'pluckPosition', pluckPosition, null, 0.02, 0.98);
  let s = string ?? -1;
  if (string !== undefined && string !== null) {
    if (!(Number.isInteger(string) && string >= 0 && string <= 3)) throw new Error(`${W}: string must be an integer from 0 to 3, got ${String(string)}`);
    if (midi < OPEN[s] || midi - OPEN[s] > MAX_FRET) throw new Error(`${W}: midi ${midi} is not playable on string ${s}`);
  } else {
    s = 0;
    for (let i = 0; i < OPEN.length; i++) if (OPEN[i] <= midi) s = i;
  }
  const r = rng(noteSeed(seed, [midi], `mandolin-${preset}-${s}`));

  const fret = midi - OPEN[s];
  const L = SCALE * 2 ** (-fret / 12);
  const B = B_OPEN[s] * 2 ** (2 * fret / 12);
  const f0 = midiToHz(midi) * 2 ** ((r() - 0.5) * 1 / 1200);
  const length = Math.round((duration + 0.3) * SR);
  const t60lo = interp(f0, 196, 4.0, 660, 2.5) * (0.92 + 0.16 * r());
  const t60hi = interp(f0, 196, 1.0, 660, 0.8);

  // Stroke times: one downstroke, or alternating strokes at `rate` with a little unevenness.
  const strokes = [{ t: 0, down: true, amp: 1 }];
  if (P.tremolo) {
    let t = 0, down = false;
    while ((t += (1 + 0.12 * (r() - 0.5)) / rate) < duration - 0.02) {
      strokes.push({ t, down, amp: (down ? 0.8 : 0.66) * (0.9 + 0.2 * r()) });
      down = !down;
    }
  }

  const c = 2 * L * f0;
  const amp = v ** 1.3;
  // The pick reaches the second string of the course 1.5 to 4 ms after the first.
  const gap = (0.0015 + 0.0025 * (1 - v)) * (0.8 + 0.4 * r());
  const detune = 0.4 + r();
  const force = new Float64Array(length);
  for (let k = 0; k < 2; k++) {
    const fk = f0 * 2 ** ((k ? 0.5 : -0.5) * detune / 1200);
    const list = strokes.map((st) => {
      const beta = pp == null ? Math.min(0.45, P.from * (0.9 + 0.2 * r()) / L) : Math.min(0.5, Math.min(pp, 1 - pp));
      const velCut = Math.min(P.lp ?? 9000, (320 + 8800 * v ** 2.2) * (0.75 + fk / 420));
      return {
        at: st.t + ((k === 0) === st.down ? 0 : gap),
        amp: amp * st.amp * (st.down ? 1 : -1),
        beta, widthSec: P.contact * (1 + (1 - v)) * (0.85 + 0.3 * r()) / c + 0.00002 + (P.release || 0),
        noise: 0.05 * v ** 1.3, velCut,
      };
    });
    const damp = lossCurve(length, { release: duration, releaseT60: 0.1, f0: fk, stops: list.slice(1).map((x) => x.at), keep: 0.3 });
    const y = playString({
      f0: fk, B, nDisp: 3, t60lo, t60hi, fh: 3500, strokes: list, length, damp, r, decayRatio: 0.55, weakGain: 0.55,
    });
    for (let i = 0; i < length; i++) force[i] += y[i];
  }
  for (const st of strokes) addClick(force, { at: st.t, level: P.click * v * st.amp * 0.12, ms: 2.5, fc: 3800 + 1500 * r(), r });

  const y = radiate(force, { modes: MODES, direct: 0.4, hp: 170, tilt: 1100, lp: P.lp ?? 9000 });
  const g = OUT * P.out;
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return edges(y, 0.0005, 0.02);
}
