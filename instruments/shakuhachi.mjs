import { midiToHz } from '../lib/audio.mjs';
import { num, pick, vibratoDepth } from './recorder/jet.mjs';
import { jetNote, tableCents } from './recorder/voice.mjs';
import { TUNING } from './shakuhachi/tuning.mjs';

// The standard 1.8 shaku in D: lowest note D4, otsu (first register) to C#5, kan (overblown octave)
// to C#6, the top notes on the third resonance.
export const meta = {
  name: 'Shakuhachi', range: [62, 93], presets: ['kinko', 'muraiki', 'jinashi'],
  articulation: ['tongue', 'legato'], bend: ['none', 'meri', 'kari', 'nayashi', 'fall'],
};

const BASE = {
  release: 0.09, ring: 0.3, attack: 0.032, vibDelay: 0.3, vibRise: 0.5, vibRate: 4.5, vibP: 0, wander: 0.016,
  breathMod: 0.036, pitchWander: 0.0022, roomWet: 0.2, roomDamp: 1900,
  kickT: 0.04, chiffT: 0.034, puffT: 0.004, yuriRate: 3.8,
};
const PRESETS = {
  // Lacquered bore, even tone with a steady stream of air.
  kinko: { ...BASE, p0: 0.5, p1: 0.5, kick: 0.5, chiff: 3, puff: 1.5,
    loopFc: 3400, breath: 0.035, noise: 0.07, bias: 0.7, gain: 0.7 },
  // Explosive breath: the player overblows the edge so the air noise covers the tone at the onset
  // and stays strong under it.
  muraiki: { ...BASE, p0: 0.6, p1: 0.5, kick: 0.8, kickT: 0.08, chiff: 1.8, chiffT: 0.12, puff: 2.5,
    loopFc: 3000, breath: 0.08, noise: 0.14, bias: 0.75, gain: 0.36, attack: 0.02 },
  // Raw bamboo without paste: darker, less steady.
  jinashi: { ...BASE, p0: 0.5, p1: 0.45, kick: 0.6, chiff: 4, puff: 1.5, wander: 0.02,
    loopFc: 2500, breath: 0.05, noise: 0.1, bias: 0.8, gain: 0.7 },
};

export const tune = { correct: true };

export const modeOf = (midi) => (midi >= 85.5 ? 3 : midi >= 73.5 ? 2 : 1);

// Jet travel time in periods. Towards the top of the first two registers the player brings the
// lips closer to the edge, which keeps the note from falling back onto a lower resonance.
function tauRatio(midi, mode) {
  if (mode === 3) return 0.45;
  return (mode === 1 ? 0.55 : 0.5) - 0.06 * Math.min(1, (midi - (mode === 1 ? 62 : 74)) / 11);
}

// Meri and kari: lowering the chin over the edge shades the embouchure and flattens the note,
// raising it sharpens it. Meri also darkens the tone. Nayashi starts deep meri and slowly lifts.
function bendCurve(kind, duration) {
  if (kind === 'nayashi') {
    const T = Math.min(0.9, 0.6 * duration + 0.05);
    return (t) => -1.2 * (1 - Math.min(1, t / T)) ** 1.5;
  }
  if (kind === 'fall') {
    const t0 = Math.max(0.05, duration - 0.3);
    return (t) => (t <= t0 ? 0 : -1.5 * Math.min(1, (t - t0) / 0.35) ** 2);
  }
  return null;
}

/**
 * preset: 'kinko' | 'muraiki' | 'jinashi'. velocity 0..1, duration in seconds.
 * vibrato: yuri, the pitch vibrato from moving the head, off by default: on (0.3 semitones) or a
 * depth factor 0..2.
 * bend: 'none' | 'meri' | 'kari' | 'nayashi' | 'fall'. articulation: 'tongue' | 'legato'.
 */
export function render({ midi = 69, velocity = 0.8, duration = 1, seed = 1, preset = 'kinko', vibrato, articulation = 'tongue', bend = 'none' } = {}) {
  preset = pick('shakuhachi', 'preset', preset ?? 'kinko', meta.presets);
  articulation = pick('shakuhachi', 'articulation', articulation, meta.articulation, 'tongue');
  bend = pick('shakuhachi', 'bend', bend, meta.bend, 'none');
  const P = PRESETS[preset];
  const n = num('shakuhachi');
  midi = n('midi', midi, 69, ...meta.range);
  const v = n('velocity', velocity, 0.8, 0, 1);
  const dur = n('duration', duration, 1, 0.02, 30);
  n('seed', seed, 1, -Infinity, Infinity);
  const yuri = vibrato === true || vibrato === 'on' ? 0.3 : vibratoDepth('shakuhachi', vibrato, 0) * 0.3;

  const f = midiToHz(midi), mode = modeOf(midi);
  // Held meri and kari retune the whole note. The darker loop of meri lets the third register jump
  // to the fourth resonance, so up there meri only lowers the pitch.
  const meri = bend === 'meri' && mode < 3;
  const held = bend === 'meri' ? -100 : bend === 'kari' ? 50 : 0;
  const engine = {
    loopFc: Math.max(P.loopFc * (meri ? 0.75 : 1) + 40 * (midi - 62), 2.5 * f), loopGain: 0.91, tauRatio: tauRatio(midi, mode),
    jetGain: 0.6, jetSlope: 1.5, jetBias: P.bias, dqAmt: 0.3, jetLpMul: 3,
    turbFc: 1200 + 2 * f, turbQ: 0.5, noiseAmt: P.noise * (meri ? 1.3 : 1) * (0.55 + 0.85 * v),
    breathAmt: P.breath * (meri ? 1.3 : 1) * (0.3 + 1.3 * v ** 1.6),
    breathFc: 1400 + f, breathQ: 0.8, breathFc2: 4500, breathQ2: 0.6, outFc: Math.min(4600, 3.0 * f + 700) * (meri ? 0.8 : 1),
  };
  const cents = held + (tune.correct ? -tableCents(TUNING[preset], midi, v) : 0);
  const gain = 1.55 * P.gain * (440 / f) ** 0.6 * (0.12 + 0.88 * v ** 1.4);
  const dynLp = [Math.max(650, 1.35 * f) * (meri ? 0.8 : 1), Math.min(4600, 3.4 * f + 800) * (meri ? 0.8 : 1)];
  return jetNote('shakuhachi-' + preset, P, {
    midi, v, duration: dur, seed, mode, cents, vibrato: 0, yuri, tongued: articulation === 'tongue',
    bend: bendCurve(bend, dur), engine, dynLp, gain,
  });
}
