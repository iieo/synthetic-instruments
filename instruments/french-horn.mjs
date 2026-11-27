import { midiToHz } from '../lib/audio.mjs';
import { seedInt } from './synth/dsp.mjs';
import { lipVoice, checker, tableLookup } from './french-horn/lips.mjs';
import { PRESETS, fingering } from './french-horn/presets.mjs';
import { TABLE, VS } from './french-horn/tuning.mjs';

// Double horn in F/B-flat, sounding B1 to F5.
export const meta = { name: 'French Horn', range: [35, 77], presets: Object.keys(PRESETS) };

// Output scale outside the feedback loop (does not change tuning), per preset, so the loudest note
// of each preset peaks near -3 dBFS.
const OUT_GAIN = { open: 0.46, stopped: 0.215, cuivre: 0.4 };
const lookup = tableLookup(TABLE, VS);
// Model switches for calibration: `correct` applies the tuning table, `cents` forces a fixed
// correction, `over` overrides preset fields.
export const tune = { correct: true, cents: null, over: null };
const { num, velocity: vel, tongue: tng, choice } = checker('french-horn');

/**
 * preset: 'open' | 'stopped' (hand-stopped) | 'cuivre' (forced, brassy).
 * velocity: 0..1 or [start, end]. vibrato: undefined = none (horn players rarely use it), else 0..2.
 * tongue: true, false or 0..1.
 */
export function render({ midi = 53, velocity = 0.8, duration = 1, seed = 1, preset = 'open', vibrato, tongue = true } = {}) {
  preset = choice('preset', preset, meta.presets, 'open');
  midi = num('midi', midi, 53, ...meta.range);
  duration = num('duration', duration, 1, 0.02, 30);
  const [v0, v1] = vel(velocity);
  const vib = vibrato === undefined || vibrato === null ? undefined : num('vibrato', vibrato, 0, 0, 2);
  const tg = tng(tongue);
  const s = seedInt(num('seed', seed, 1, -Infinity, Infinity));

  const { n } = fingering(Math.round(midi));
  const corr = tune.cents !== null ? () => tune.cents : tune.correct ? (v) => lookup(preset, midi, v) : () => 0;
  const y = lipVoice({
    P: tune.over ? { ...PRESETS[preset], ...tune.over } : PRESETS[preset], f: midiToHz(midi), partial: n, v0, v1, duration, vibrato: vib, tongue: tg, corr,
    seed: Math.imul(s, 104729) + Math.round(midi * 13) + preset.length * 7919, fTop: midiToHz(meta.range[1]),
  });
  const g = OUT_GAIN[preset];
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return y;
}
