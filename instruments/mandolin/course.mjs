import { SR } from '../../lib/audio.mjs';
import { pluckExcitation, renderTwoPolarisations, dampCurve } from '../strings-plucked/string.mjs';
import { applyBody } from '../strings-plucked/body.mjs';
import { design, OnePole } from '../electric-guitar/dsp.mjs';

// Shared by the coursed plucked strings (mandolin, ukulele, lute, twelve-string, zither): strings
// in courses, several strokes per string, a modal body.

export function interp(f, f1, v1, f2, v2) {
  const t = Math.min(1.4, Math.max(-0.3, Math.log(f / f1) / Math.log(f2 / f1)));
  return Math.exp(Math.log(v1) + t * (Math.log(v2) - Math.log(v1)));
}

// Loop multiplier: the player's damping after `release`, and before each later stroke a dip where
// the plectrum catches the string. The dip is a Hann window two periods long, so every sample of the
// delay line passes it twice with weights that add up to one: the whole string keeps `keep` of its
// motion without a step in the output.
export function lossCurve(length, { release, releaseT60, f0, stops = [], keep = 0.3 }) {
  const m = dampCurve(length, release, releaseT60);
  const P = SR / f0, W = Math.max(4, Math.round(2 * P));
  for (const at of stops) {
    const end = Math.round(at * SR);
    for (let k = 0; k < W; k++) {
      const n = end - W + k;
      if (n < 0 || n >= length) continue;
      const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * (k + 0.5) / W);
      m[n] *= keep ** w;
    }
  }
  return m;
}

// One string: every stroke is a triangle release ({ at, amp, beta, widthSec, noise }), fed as bridge
// force into a two-polarisation waveguide (instruments/strings-plucked/string.mjs).
export function playString({
  f0, B, nDisp = 3, t60lo, t60hi, fh, strokes, length, damp, r,
  decayRatio = 0.6, weakGain = 0.6, detuneCents,
}) {
  const ex = new Float64Array(length);
  for (const s of strokes) {
    const e = pluckExcitation({ f0, beta: s.beta, widthSec: s.widthSec, noise: s.noise, rand: r });
    if (s.velCut) design('lp', s.velCut, 0.7).run(e);
    const i0 = Math.round(s.at * SR);
    for (let i = 0; i < e.length && i0 + i < length; i++) if (i0 + i >= 0) ex[i0 + i] += s.amp * e[i];
  }
  const dc = detuneCents ?? (0.65 + 0.75 * r());
  return renderTwoPolarisations({
    f0, B, nDisp, t60lo, t60hi, fh, excite: ex, length, damp,
    angle: Math.PI * (0.22 + 0.16 * r()), detuneCents: dc, decayRatio, weakGain,
  }).out;
}

// Plectrum, nail or ring scraping off the string: a few milliseconds of band-passed noise at the
// bridge.
export function addClick(y, { at, level, ms = 3, fc = 3500, q = 0.9, r }) {
  if (level <= 0) return;
  const bp = design('bp', fc, q), m = Math.max(4, Math.round(ms * 1e-3 * SR)), i0 = Math.round(at * SR);
  for (let i = 0; i < m + 64 && i0 + i < y.length; i++) {
    const x = i < m ? (r() * 2 - 1) * Math.sin(Math.PI * i / m) ** 2 : 0;
    y[i0 + i] += level * bp.step(x);
  }
}

// Bridge force -> radiated pressure: modal body, then the radiation filters of the instrument.
export function radiate(force, { modes, direct = 0.4, hp, tilt, lp }) {
  const y = applyBody(force, modes, direct);
  if (hp) design('hp', hp, 0.8).run(y);
  if (tilt) {
    const t = new OnePole(tilt);
    for (let i = 0; i < y.length; i++) y[i] = t.hp(y[i]);
  }
  if (lp) design('lp', lp, 0.7).run(y);
  return y;
}

// Chord tones as pitch classes over the root.
export const CHORDS = { major: [0, 4, 7], minor: [0, 3, 7], seventh: [0, 4, 7, 10] };
