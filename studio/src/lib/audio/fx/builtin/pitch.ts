import type { FxDefinition } from '../types';
import { disposeWorklet, prepareWorklet, setAP, stereoGain, stereoWorklet, workletParam } from './util';

const SCALE: Record<string, number> = { mix: 0.01 };

// public/worklets/character.js, 'fx-pitch'. No formant correction: large shifts sound like
// chipmunk or giant, which is the point for vocal chops. Use its own mix for blends; the wet path
// runs a few ms late, so the slot mix would comb-filter.
export const pitchFx: FxDefinition = {
  type: 'pitch',
  name: 'Pitch-Shifter',
  category: 'Stimme',
  params: [
    { id: 'semitones', name: 'Halbtöne', min: -24, max: 24, default: 0, unit: 'HT', step: 1 },
    { id: 'cents', name: 'Fein', min: -100, max: 100, default: 0, unit: 'ct', step: 1 },
    { id: 'window', name: 'Fenster', min: 10, max: 120, default: 50, unit: 'ms', scale: 'log' },
    { id: 'mix', name: 'Mix', min: 0, max: 100, default: 100, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'Oktave hoch', params: { semitones: 12, window: 35, mix: 100 } },
    { name: 'Oktave tief', params: { semitones: -12, window: 70, mix: 100 } },
    { name: 'Vocal Chop hoch', params: { semitones: 7, window: 30, mix: 100 } },
    { name: 'Dunkle Stimme', params: { semitones: -5, window: 60, mix: 100 } },
    { name: 'Verstimmt breit', params: { semitones: 0, cents: 12, window: 40, mix: 40 } },
    { name: 'Quinte dazu', params: { semitones: 7, window: 45, mix: 35 } },
  ],
  prepare: prepareWorklet('character'),
  create(ctx, params) {
    const scaled = (id: string, v: number) => v * (SCALE[id] ?? 1);
    const input = stereoGain(ctx);
    const node = stereoWorklet(ctx, 'fx-pitch', Object.fromEntries(Object.entries(params).map(([k, v]) => [k, scaled(k, v)])));
    input.connect(node);
    return {
      input,
      output: node,
      setParam(id, value, time, opts) {
        if (node.parameters.has(id)) setAP(ctx, workletParam(node, id), scaled(id, value), time, opts);
      },
      dispose() {
        disposeWorklet(node);
        input.disconnect();
      },
    };
  },
};
