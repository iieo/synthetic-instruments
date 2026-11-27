import { SR, rng, midiToHz } from '../../lib/audio.mjs';
import { SVF } from '../synth/dsp.mjs';

// The gong is a fixed object, so its modes come from a fixed seed and are the same for every note.
const MODES = (() => {
  const r = rng(1913), list = [];
  for (let k = 0; k < 64; k++) {
    const f = 155 * (1 + 0.55 * k) ** 1.28 * (1 + 0.04 * (r() - 0.5));
    if (f > 12000) break;
    const t60 = 0.45 / (1 + f / 3000);
    const rad = Math.exp(-6.91 / (t60 * SR)), w = 2 * Math.PI * f / SR;
    list.push({ a1: 2 * rad * Math.cos(w), a2: rad * rad, b0: (1 - rad * rad) / 2, g: (r() < 0.5 ? -1 : 1) / Math.sqrt(1 + f / 900) });
  }
  return list;
})();

// Métallique: the voice coil drives a metal gong instead of a paper cone. What reaches the ear is
// the gong's response: a bank of two-pole resonators at its inharmonic modes, plus the little the
// thin plate radiates directly. Works in place.
export function gongModes(x) {
  const n = x.length, wet = new Float64Array(n);
  const hp = new SVF(); hp.set(110, 0.7);
  const direct = new Float64Array(n);
  for (let i = 0; i < n; i++) { hp.tick(x[i]); direct[i] = hp.hp; }
  for (const m of MODES) {
    let y1 = 0, y2 = 0, x1 = 0, x2 = 0;
    for (let i = 0; i < n; i++) {
      const v = direct[i];
      const y = m.b0 * (v - x2) + m.a1 * y1 - m.a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y;
      wet[i] += m.g * y;
    }
  }
  const lp = new SVF(); lp.set(9000, 0.7);
  for (let i = 0; i < n; i++) x[i] = lp.tick(0.3 * direct[i] + 3 * wet[i]);
}

// Palme: twelve strings tuned chromatically from C3 over a soundboard that the speaker coil drives.
// Each string is a feedback delay line with a damping low-pass in the loop; it rings when the tone
// or one of its harmonics meets one of the string's own. Works in place.
export function palmeStrings(x) {
  const n = x.length, wet = new Float64Array(n);
  const T60 = 1.8;
  for (let k = 0; k < 12; k++) {
    const D = SR / midiToHz(48 + k), Di = Math.floor(D), fr = D - Di;
    const size = 1 << Math.ceil(Math.log2(Di + 4)), mask = size - 1, buf = new Float64Array(size);
    const g = 10 ** (-3 * D / (T60 * SR)), drive = 0.06;
    let lpState = 0;
    for (let i = 0; i < n; i++) {
      const a = buf[(i - Di) & mask], b = buf[(i - Di - 1) & mask];
      const d = a + fr * (b - a);
      lpState += 0.55 * (d - lpState);
      const y = drive * x[i] + g * lpState;
      buf[i & mask] = y;
      wet[i] += y;
    }
  }
  const body = new SVF(), hp = new SVF(); body.set(3500, 0.7); hp.set(70, 0.7);
  for (let i = 0; i < n; i++) {
    hp.tick(0.6 * x[i] + 0.5 * wet[i]);
    x[i] = body.tick(hp.hp);
  }
}
