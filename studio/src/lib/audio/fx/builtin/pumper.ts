import type { FxDefinition } from '../types';
import { applyClock, choices, disposeWorklet, prepareWorklet, setAP, setStep, stereoGain, stereoWorklet, workletParam } from './util';

const RATES = [
  { value: 0, label: '1/8', beats: 0.5 },
  { value: 1, label: '1/4', beats: 1 },
  { value: 2, label: '1/2', beats: 2 },
  { value: 3, label: '1/1', beats: 4 },
];
const beatsOf = (v: number) => RATES[Math.round(v)]?.beats ?? 1;

// LFO ducking phase-locked to the beat (public/worklets/tempo.js, 'fx-pump'): at each step the
// gain drops by `depth` within `attack` ms and recovers over `release` percent of the step.
export const pumperFx: FxDefinition = {
  type: 'pumper',
  name: 'Pumper',
  category: 'Rhythmus',
  params: [
    { id: 'rate', name: 'Takt', min: 0, max: RATES.length - 1, default: 1, step: 1, choices: RATES.map(({ value, label }) => ({ value, label })) },
    { id: 'depth', name: 'Tiefe', min: 0, max: 48, default: 12, unit: 'dB', step: 0.1 },
    { id: 'shape', name: 'Kurve', min: 0, max: 3, default: 1, step: 1, choices: choices('Linear', 'Exponentiell', 'Weich', 'Hart') },
    { id: 'attack', name: 'Attack', min: 0, max: 50, default: 2, unit: 'ms', step: 0.1 },
    { id: 'release', name: 'Release', min: 5, max: 100, default: 60, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'House-Pumpen', params: { rate: 1, depth: 12, shape: 1, attack: 2, release: 60 } },
    { name: 'Sanft', params: { rate: 1, depth: 6, shape: 2, attack: 8, release: 80 } },
    { name: 'EDM hart', params: { rate: 1, depth: 24, shape: 3, attack: 1, release: 90 } },
    { name: 'Achtel', params: { rate: 0, depth: 9, shape: 1, attack: 1, release: 70 } },
    { name: 'Halbe langsam', params: { rate: 2, depth: 10, shape: 2, attack: 10, release: 75 } },
  ],
  prepare: prepareWorklet('tempo'),
  create(ctx, params) {
    const input = stereoGain(ctx);
    const node = stereoWorklet(ctx, 'fx-pump', {
      rate: beatsOf(params.rate), depth: params.depth, shape: params.shape, attack: params.attack, release: params.release / 100,
    });
    input.connect(node);
    const wp = (n: string) => workletParam(node, n);
    return {
      input,
      output: node,
      setParam(id, value, time, opts) {
        if (id === 'rate') setStep(ctx, wp('rate'), beatsOf(value), time);
        else if (id === 'shape') setStep(ctx, wp('shape'), Math.round(value), time);
        else if (id === 'depth' || id === 'attack') setAP(ctx, wp(id), value, time, opts);
        else if (id === 'release') setAP(ctx, wp('release'), value / 100, time, opts);
      },
      setClock(clock) { applyClock(ctx, node, clock); },
      dispose() {
        disposeWorklet(node);
        input.disconnect();
      },
    };
  },
};
