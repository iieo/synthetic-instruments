import { midiToHz } from '../lib/audio.mjs';
import { num, pick, vibratoDepth } from './recorder/jet.mjs';
import { jetNote, tableCents } from './recorder/voice.mjs';
import { TUNING } from './piccolo/tuning.mjs';

// Sounding range D5 to C8, an octave above the concert flute.
export const meta = { name: 'Piccolo', range: [74, 108], presets: ['concert', 'wood', 'fife'], articulation: ['tongue', 'legato'] };

const BASE = {
  release: 0.05, ring: 0.25, attack: 0.018, vibDelay: 0.18, vibRise: 0.28, wander: 0.018,
  vibAmp: 0.075, breathMod: 0.026, pitchWander: 0.001, roomWet: 0.18, roomDamp: 2600,
  p0: 0.5, p1: 0.5, kickT: 0.025, chiffT: 0.014, puffT: 0.0025, yuriRate: 0,
};
const PRESETS = {
  // Metal tube, thin wall: bright, fast vibrato.
  concert: { ...BASE, vibRate: 5.6, vib: 1, vibP: 0.05, kick: 0.6, chiff: 2.5, puff: 3,
    loopFc: 6500, outFc: 5000, breath: 0.008, noise: 0.035, gain: 1 },
  // Grenadilla body: rounder, a little more air in the tone.
  wood: { ...BASE, vibRate: 5.3, vib: 0.8, vibP: 0.05, kick: 0.5, chiff: 2.5, puff: 2.5,
    loopFc: 5200, outFc: 3800, breath: 0.011, noise: 0.045, gain: 1.4 },
  // Marching fife: no vibrato, hard tongue, lots of air.
  fife: { ...BASE, vibRate: 5, vib: 0, vibP: 0, kick: 0.9, chiff: 4, chiffT: 0.016, puff: 4, attack: 0.01,
    loopFc: 6000, outFc: 4500, breath: 0.02, noise: 0.06, gain: 1, p0: 0.65, p1: 0.35 },
};

// Model switch for calibration: false renders without the measured tuning correction.
export const tune = { correct: true };

// Same fingering scheme as the flute: low octave on the first resonance, second octave overblown
// on the second, third octave on the third.
export const modeOf = (midi) => (midi >= 97.5 ? 3 : midi >= 85.5 ? 2 : 1);

/**
 * preset: 'concert' | 'wood' | 'fife'. velocity 0..1 is breath pressure, duration in seconds.
 * vibrato: on/off or a depth factor 0..2, articulation: 'tongue' | 'legato'.
 */
export function render({ midi = 86, velocity = 0.8, duration = 1, seed = 1, preset = 'concert', vibrato, articulation = 'tongue' } = {}) {
  preset = pick('piccolo', 'preset', preset ?? 'concert', meta.presets);
  articulation = pick('piccolo', 'articulation', articulation, meta.articulation, 'tongue');
  const P = PRESETS[preset];
  const n = num('piccolo');
  midi = n('midi', midi, 86, ...meta.range);
  const v = n('velocity', velocity, 0.8, 0, 1);
  const dur = n('duration', duration, 1, 0.02, 30);
  n('seed', seed, 1, -Infinity, Infinity);
  const vib = vibratoDepth('piccolo', vibrato, P.vib);

  const f = midiToHz(midi), mode = modeOf(midi);
  const engine = {
    loopFc: Math.max(P.loopFc + 60 * (midi - 74), 2.5 * f), loopGain: 0.92, tauRatio: mode === 3 ? 0.45 : 0.55,
    jetGain: 0.4, jetSlope: 1.5, jetBias: 0.8, dqAmt: 0.3, jetLpMul: 3,
    turbFc: 2500 + 2 * f, turbQ: 0.6, noiseAmt: P.noise,
    breathAmt: P.breath * (0.45 + 0.95 * v ** 1.3), breathFc: 4500, breathQ: 0.5, outFc: P.outFc,
  };
  const cents = tune.correct ? -tableCents(TUNING[preset], midi, v) : 0;
  // Scaled so that the loudest note over all presets peaks near -3 dBFS.
  const gain = 0.82 * P.gain * (587 / f) ** 0.25 * (0.12 + 0.88 * v ** 1.4);
  const dynLp = [Math.min(P.outFc, 1.35 * f), Math.min(P.outFc, 3.0 * f)];
  return jetNote('piccolo-' + preset, P, {
    midi, v, duration: dur, seed, mode, cents, vibrato: vib, tongued: articulation === 'tongue', engine, dynLp, gain,
  });
}
