import { midiToHz } from '../lib/audio.mjs';
import { num, pick, vibratoDepth } from './recorder/jet.mjs';
import { jetNote, tableCents } from './recorder/voice.mjs';
import { TUNING } from './pan-flute/tuning.mjs';

// One stopped pipe per note. A large pan flute reaches down to G3, the top pipes of a nai to A6.
export const meta = {
  name: 'Pan Flute', range: [55, 93], presets: ['nai', 'siku', 'soft'],
  articulation: ['tongue', 'legato'], bend: ['none', 'scoop', 'fall'],
};

const BASE = {
  release: 0.07, ring: 0.3, attack: 0.026, vibDelay: 0.22, vibRise: 0.34, wander: 0.012,
  vibAmp: 0.07, breathMod: 0.028, pitchWander: 0.0012, roomWet: 0.2, roomDamp: 2000,
  kickT: 0.03, chiffT: 0.028, puffT: 0.004, yuriRate: 0,
};
const PRESETS = {
  // Romanian nai: curved row of cane pipes, clear core with a breathy edge, wide vibrato.
  nai: { ...BASE, vibRate: 5.5, vib: 1, vibP: 0.07, p0: 0.5, p1: 0.5, kick: 0.7, chiff: 5, puff: 2.5,
    loopFc: 5000, breath: 0.02, noise: 0.06, bias: 0.6, gain: 1.8 },
  // Andean siku: wider bamboo tubes, played with a hard "tu" and lots of air, no vibrato.
  siku: { ...BASE, vibRate: 5, vib: 0, vibP: 0, p0: 0.6, p1: 0.4, kick: 1, chiff: 5, chiffT: 0.035, puff: 3.5,
    loopFc: 3800, breath: 0.035, noise: 0.1, bias: 0.7, gain: 1.3, wander: 0.012 },
  // Soft blowing across the pipe: mostly breath around a quiet tone.
  soft: { ...BASE, vibRate: 5, vib: 0.5, vibP: 0.05, p0: 0.42, p1: 0.25, kick: 0.3, chiff: 3, chiffT: 0.04, puff: 1, attack: 0.05,
    loopFc: 3500, breath: 0.045, noise: 0.08, bias: 0.6, gain: 2 },
};

export const tune = { correct: true };

// Pitch gestures of the player: tilting the pipe against the lip shades the opening and lowers
// the pitch. 'scoop' starts a semitone low and rises, 'fall' drops at the end of the note.
function bendCurve(kind, duration) {
  if (kind === 'scoop') return (t) => -1 * (1 - Math.min(1, t / 0.18)) ** 2;
  if (kind === 'fall') {
    const t0 = Math.max(0.05, duration - 0.25);
    return (t) => (t <= t0 ? 0 : -2 * Math.min(1, (t - t0) / 0.3) ** 2);
  }
  return null;
}

/**
 * preset: 'nai' | 'siku' | 'soft'. velocity 0..1, duration in seconds.
 * vibrato: on/off or a depth 0..2, articulation: 'tongue' | 'legato', bend: 'none' | 'scoop' | 'fall'.
 */
export function render({ midi = 72, velocity = 0.8, duration = 1, seed = 1, preset = 'nai', vibrato, articulation = 'tongue', bend = 'none' } = {}) {
  preset = pick('pan-flute', 'preset', preset ?? 'nai', meta.presets);
  articulation = pick('pan-flute', 'articulation', articulation, meta.articulation, 'tongue');
  bend = pick('pan-flute', 'bend', bend, meta.bend, 'none');
  const P = PRESETS[preset];
  const n = num('pan-flute');
  midi = n('midi', midi, 72, ...meta.range);
  const v = n('velocity', velocity, 0.8, 0, 1);
  const dur = n('duration', duration, 1, 0.02, 30);
  n('seed', seed, 1, -Infinity, Infinity);
  const vib = vibratoDepth('pan-flute', vibrato, P.vib);

  const f = midiToHz(midi);
  // Shading the opening also darkens the tone a little; the model keeps the loop filter fixed.
  const engine = {
    loopFc: Math.max(P.loopFc + 40 * (midi - 55), 3 * f), loopGain: 0.9, tauRatio: 0.5,
    jetGain: 0.42, jetSlope: 1.5, jetBias: P.bias, dqAmt: 0.25, jetLpMul: 3,
    turbFc: 1500 + 2 * f, turbQ: 0.5, noiseAmt: P.noise,
    breathAmt: P.breath * (0.45 + 0.9 * v ** 1.25) * Math.min(1, (f / 520) ** 0.7), breathFc: 1800 + f, breathQ: 0.7,
    breathFc2: 5000, breathQ2: 0.5, outFc: Math.min(5200, 3.2 * f + 800),
  };
  const cents = tune.correct ? -tableCents(TUNING[preset], midi, v) : 0;
  // Low pipes radiate less (the output is the derivative of the flow); this evens the rows out.
  const gain = 0.74 * P.gain * (523 / f) ** 0.8 * (0.12 + 0.88 * v ** 1.4);
  const dynLp = [Math.max(850, 1.5 * f), Math.min(5200, 3.4 * f + 800)];
  return jetNote('pan-flute-' + preset, P, {
    midi, v, duration: dur, seed, mode: 1, stopped: true, cents, vibrato: vib, tongued: articulation === 'tongue',
    bend: bendCurve(bend, dur), engine, dynLp, gain,
  });
}
