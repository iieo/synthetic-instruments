import { midiToHz } from '../lib/audio.mjs';
import { seedInt } from './synth/dsp.mjs';
import { reedVoice } from './bassoon/reed.mjs';
import { PRESETS } from './bassoon/presets.mjs';
import { checker, tableLookup } from './french-horn/lips.mjs';
import { TABLE, VS } from './bassoon/tuning.mjs';

// Sounding range of both presets together: contrabassoon B-flat 0 up to bassoon E-flat 5. Each
// preset plays its own span (meta.ranges); notes outside it are moved into it by octaves.
export const meta = {
  name: 'Bassoon',
  range: [22, 75],
  presets: Object.keys(PRESETS),
  ranges: Object.fromEntries(Object.entries(PRESETS).map(([k, p]) => [k, [...p.nominal]])),
  articulation: ['tongue', 'legato', 'staccato'],
};

// Output scale outside the feedback loop, so the loudest note of each preset peaks near -3 dBFS.
const OUT_GAIN = { bassoon: 3.05, contrabassoon: 2.6 };
const lookup = tableLookup(TABLE, VS);
// Model switches for calibration: `correct` applies the tuning table, `cents` forces a fixed
// correction, `over` overrides preset fields.
export const tune = { correct: true, cents: null, over: null };
const { num, velocity: vel, choice } = checker('bassoon');

const modeOf = (P, m) => (m >= P.second && m < P.third ? 2 : 1);

export function foldIntoRange(midi, [lo, hi]) {
  while (midi > hi) midi -= 12;
  while (midi < lo) midi += 12;
  return midi;
}

/**
 * preset: 'bassoon' | 'contrabassoon'. velocity 0..1 (breath pressure) or [start, end].
 * articulation: 'tongue' (default), 'legato' (no tongue stroke) or 'staccato' (tongued, at most
 * 0.12 s). vibrato: undefined = automatic delayed vibrato on notes longer than 0.6 s, else 0..1.5.
 * breath: turbulence noise 0..2.
 */
export function render({ midi, velocity = 0.7, duration = 1, seed = 1, preset = 'bassoon', vibrato, articulation = 'tongue', breath = 1 } = {}) {
  preset = choice('preset', preset, meta.presets, 'bassoon');
  articulation = choice('articulation', articulation, meta.articulation, 'tongue');
  const P = tune.over ? { ...PRESETS[preset], ...tune.over } : PRESETS[preset];
  midi = foldIntoRange(num('midi', midi, preset === 'bassoon' ? 46 : 34, ...meta.range), P.nominal);
  const [v0, v1] = vel(velocity);
  duration = num('duration', duration, 1, 0.02, 30);
  if (articulation === 'staccato') duration = Math.min(duration, 0.12);
  const vib = vibrato === undefined || vibrato === null ? undefined : num('vibrato', vibrato, 0, 0, 1.5);
  const br = num('breath', breath, 1, 0, 2);
  const s = seedInt(num('seed', seed, 1, -Infinity, Infinity));

  const corr = tune.cents !== null ? tune.cents : tune.correct ? lookup(preset, midi, (v0 + v1) / 2) : 0;
  const f = midiToHz(midi);
  const y = reedVoice({
    P, segments: [{ t: 0, f, mode: modeOf(P, Math.round(midi)), midi, cents: corr }],
    v0, v1, duration, vibrato: vib, breath: br, articulation: articulation === 'legato' ? 'legato' : 'tongue',
    seed: (Math.imul(s, 104729) + Math.round(midi * 31) + preset.length * 17) >>> 0,
  });
  // The radiation filters favour high notes by about 6 dB per octave; take most of that back.
  const gain = OUT_GAIN[preset] * (220 / f) ** 0.8 * (0.16 + 0.84 * Math.max(v0, v1) ** 1.28);
  for (let i = 0; i < y.length; i++) y[i] *= gain;
  const SRo = 48000, fi = Math.round(0.001 * SRo), fo = Math.round(0.02 * SRo);
  for (let i = 0; i < fi; i++) y[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / fi);
  for (let i = 0; i < fo; i++) y[y.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / fo);
  y[0] = 0; y[y.length - 1] = 0;
  return y;
}
