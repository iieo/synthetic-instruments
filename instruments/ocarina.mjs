import { midiToHz } from '../lib/audio.mjs';
import { num, pick, vibratoDepth } from './recorder/jet.mjs';
import { jetNote, tableCents } from './recorder/voice.mjs';
import { TUNING } from './ocarina/tuning.mjs';

// Twelve-hole ocarinas in C: soprano A5 to F7, alto A4 to F6, bass A3 to F5 (sounding).
const RANGES = { soprano: [81, 101], alto: [69, 89], bass: [57, 77] };
export const meta = { name: 'Ocarina', range: [57, 101], presets: Object.keys(RANGES), ranges: RANGES, articulation: ['tongue', 'legato'] };

const BASE = {
  vessel: true, release: 0.05, ring: 0.2, attack: 0.022, vibRate: 5.2, vibDelay: 0.26, vibRise: 0.38, vibP: 0.055, vib: 0.7,
  vibAmp: 0.06, breathMod: 0.026, pitchWander: 0.001, roomWet: 0.16, roomDamp: 2000,
  wander: 0.015, kickT: 0.025, chiffT: 0.014, puffT: 0.004, puff: 1.5, yuriRate: 0,
  p0: 0.6, p1: 0.4, kick: 0.3, chiff: 2.2,
};
// Q: quality of the cavity resonance. Small vessels lose more through the window, large ones have
// thicker clay walls and a darker voice.
const PRESETS = {
  soprano: { ...BASE, Q: 22, breath: 0.2, noise: 0.03, edge: 0.3, gain: 0.35 },
  alto: { ...BASE, Q: 28, breath: 0.25, noise: 0.03, edge: 0.25, gain: 0.27 },
  bass: { ...BASE, Q: 35, breath: 0.35, noise: 0.035, edge: 0.2, gain: 0.2, attack: 0.03 },
};

export const tune = { correct: true };

/**
 * preset: 'soprano' | 'alto' | 'bass'. velocity 0..1, duration in seconds.
 * vibrato: on/off or a depth 0..2 (breath vibrato), articulation: 'tongue' | 'legato'.
 */
export function render({ midi = 76, velocity = 0.8, duration = 1, seed = 1, preset = 'alto', vibrato, articulation = 'tongue' } = {}) {
  preset = pick('ocarina', 'preset', preset ?? 'alto', meta.presets);
  articulation = pick('ocarina', 'articulation', articulation, meta.articulation, 'tongue');
  const P = PRESETS[preset];
  const n = num('ocarina');
  midi = n('midi', midi, 76, ...meta.range);
  const v = n('velocity', velocity, 0.8, 0, 1);
  const dur = n('duration', duration, 1, 0.02, 30);
  n('seed', seed, 1, -Infinity, Infinity);
  const vib = vibratoDepth('ocarina', vibrato, P.vib);

  const f = midiToHz(midi);
  const engine = {
    Q: P.Q, tauRatio: 0.45, jetGain: 0.15, jetSlope: 1.5, jetBias: 0.5, dqAmt: 0.3, jetLpMul: 3,
    turbFc: 1500 + 2 * f, turbQ: 0.6, noiseAmt: P.noise,
    breathAmt: P.breath * (0.15 + 2.4 * v ** 2.0), breathFc: 2900, breathQ: 0.55,
    edgeAmt: P.edge * (0.15 + 2.1 * v ** 1.8), outFc: Math.min(6800, 5.5 * f),
  };
  const cents = tune.correct ? -tableCents(TUNING[preset], midi, v) : 0;
  const gain = 0.19 * P.gain * (0.1 + 0.9 * v ** 1.45);
  const dynLp = [Math.min(4000, 1.05 * f), Math.min(6800, 5.5 * f)];
  return jetNote('ocarina-' + preset, P, {
    midi, v, duration: dur, seed, cents, vibrato: vib, tongued: articulation === 'tongue', engine, dynLp, gain,
  });
}
