import type { FxDefinition } from '../types';
import { disposeWorklet, prepareWorklet, setAP, stereoGain, stereoWorklet, workletParam } from './util';

// AudioWorklet (public/worklets/transient.js): envelope differences on the band above `split`,
// the band below passes untouched (both bands sum back to the input exactly).
export const transientFx: FxDefinition = {
  type: 'transient',
  name: 'Transienten',
  category: 'Dynamik',
  params: [
    { id: 'attack', name: 'Attack', min: -100, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'sustain', name: 'Sustain', min: -100, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'split', name: 'Split', min: 5, max: 1000, default: 260, unit: 'Hz', scale: 'log' },
    { id: 'drive', name: 'Drive', min: 0, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'output', name: 'Ausgang', min: -24, max: 12, default: 0, unit: 'dB', step: 0.1 },
  ],
  presets: [
    { name: 'Mehr Punch', params: { attack: 60, sustain: -10 } },
    { name: 'Trocken', params: { attack: 20, sustain: -70 } },
    { name: 'Weicher Anschlag', params: { attack: -60, sustain: 0 } },
    { name: 'Mehr Raum', params: { attack: 0, sustain: 60 } },
    { name: 'Snare Crack', params: { attack: 80, sustain: -20, split: 180, drive: 20, output: -2 } },
  ],
  prepare: prepareWorklet('transient'),
  create(ctx, params) {
    const pct = (id: string, v: number) => (id === 'attack' || id === 'sustain' || id === 'drive' ? v / 100 : v);
    const data = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, pct(k, v)]));
    const input = stereoGain(ctx);
    const node = stereoWorklet(ctx, 'fx-transient', data);
    input.connect(node);
    return {
      input,
      output: node,
      setParam(id, value, time, opts) {
        if (node.parameters.has(id)) setAP(ctx, workletParam(node, id), pct(id, value), time, opts);
      },
      dispose() {
        disposeWorklet(node);
        input.disconnect();
      },
    };
  },
};
