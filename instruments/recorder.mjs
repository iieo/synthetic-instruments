import { midiToHz } from '../lib/audio.mjs';
import { num, pick, vibratoDepth } from './recorder/jet.mjs';
import { jetNote, tableCents } from './recorder/voice.mjs';
import { TUNING } from './recorder/tuning.mjs';

// Soprano C5 to D7, alto F4 to G6, tenor C4 to D6 (sounding). Every preset plays the whole span,
// outside its usual compass the model simply lengthens or shortens the bore.
const RANGES = { soprano: [72, 98], alto: [65, 91], tenor: [60, 86] };
export const meta = { name: 'Recorder', range: [60, 98], presets: Object.keys(RANGES), ranges: RANGES, articulation: ['tongue', 'legato'] };

const BASE = {
  release: 0.04, ring: 0.25, attack: 0.014, vibRate: 5, vibDelay: 0.3, vibRise: 0.4, vib: 0, vibP: 0.04,
  vibAmp: 0.05, breathMod: 0.038, pitchWander: 0.0014, roomWet: 0.18, roomDamp: 2200, wander: 0.02,
  p0: 0.75, p1: 0.25, kick: 0.35, kickT: 0.02, chiff: 4, chiffT: 0.012, puffT: 0.002, puff: 2.5, yuriRate: 0,
};
// The windway fixes the jet, so the player has little room for dynamics: velocity changes the
// pressure only a little (p1), most of it shows up in the level.
const PRESETS = {
  soprano: { ...BASE, loopFc: 5500, outFc: 4500, breath: 0.004, noise: 0.03, bias: 0.45, gain: 0.92, outMul: 2 },
  alto: { ...BASE, loopFc: 4200, outFc: 3600, breath: 0.005, noise: 0.03, bias: 0.5, gain: 0.91, outMul: 2.2 },
  tenor: { ...BASE, loopFc: 3200, outFc: 3000, breath: 0.006, noise: 0.035, bias: 0.55, gain: 0.88, outMul: 2.6, chiff: 3.5, chiffT: 0.014 },
};

export const tune = { correct: true };

// Low octave on the first resonance, second octave with the thumb hole half open on the second,
// the top notes on the third.
export function modeOf(preset, midi) {
  const lo = RANGES[preset][0];
  return midi >= lo + 20.5 ? 3 : midi >= lo + 13.5 ? 2 : 1;
}

// Jet travel time in periods, shortened a little towards the top of each register so the note does
// not fall back onto a lower resonance.
function tauRatio(preset, midi, mode) {
  const lo = RANGES[preset][0], start = [lo, lo + 14, lo + 21][mode - 1], span = mode === 2 ? 7 : 6;
  return (mode === 3 ? 0.45 : 0.52) - 0.05 * Math.min(1, Math.max(0, (midi - start) / span));
}

/**
 * preset: 'soprano' | 'alto' | 'tenor'. velocity 0..1, duration in seconds.
 * vibrato: off by default (baroque style), on or a depth 0..2 adds breath vibrato.
 * articulation: 'tongue' | 'legato'.
 */
export function render({ midi = 79, velocity = 0.8, duration = 1, seed = 1, preset = 'soprano', vibrato, articulation = 'tongue' } = {}) {
  preset = pick('recorder', 'preset', preset ?? 'soprano', meta.presets);
  articulation = pick('recorder', 'articulation', articulation, meta.articulation, 'tongue');
  const P = PRESETS[preset];
  const n = num('recorder');
  midi = n('midi', midi, 79, ...meta.range);
  const v = n('velocity', velocity, 0.8, 0, 1);
  const dur = n('duration', duration, 1, 0.02, 30);
  n('seed', seed, 1, -Infinity, Infinity);
  const vib = vibrato === true || vibrato === 'on' ? 0.6 : vibratoDepth('recorder', vibrato, 0) * 0.6;

  const f = midiToHz(midi), mode = modeOf(preset, midi);
  const engine = {
    loopFc: Math.max(P.loopFc + 50 * (midi - RANGES[preset][0]), 2.5 * f), loopGain: 0.93, tauRatio: tauRatio(preset, midi, mode),
    jetGain: 0.4, jetSlope: 1.6, jetBias: P.bias, dqAmt: 0.2, jetLpMul: 3,
    turbFc: 2000 + 2 * f, turbQ: 0.7, noiseAmt: P.noise,
    breathAmt: P.breath * (0.25 + 1.65 * v ** 1.6), breathFc: 3500, breathQ: 0.6,
    edgeAmt: 0.25 + 0.55 * v ** 1.4, outFc: Math.min(P.outFc, (P.outMul + 0.8) * f),
  };
  const cents = tune.correct ? -tableCents(TUNING[preset], midi, v) : 0;
  const gain = 1.3 * P.gain * (523 / f) ** 0.75 * (0.11 + 0.89 * v ** 1.4);
  const dynLp = [Math.min(P.outFc, 1.25 * f), Math.min(P.outFc, (P.outMul + 0.8) * f)];
  return jetNote('recorder-' + preset, P, {
    midi, v, duration: dur, seed, mode, cents, vibrato: vib, tongued: articulation === 'tongue', engine, dynLp, gain,
  });
}
