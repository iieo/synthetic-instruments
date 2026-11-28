import type { FxDefinition } from '../types';
import { applyClock, choices, disposeWorklet, prepareWorklet, setAP, setStep, stereoGain, stereoWorklet, workletParam } from './util';

/** Pattern names in the order of the worklet (public/worklets/tempo.js, gateLevel). */
export const GATE_PATTERNS = choices(
  'Achtel-Gate', 'Sechzehntel-Gate', 'Viertel-Gate', 'Halbtakt', 'Synkope', 'Triolen-Gate',
  'Trap-Stutter', 'Offbeat', 'Einblenden', 'Ausblenden', 'Viertel-Rampen', 'Tremolo',
);
const LENGTHS = [
  { value: 0, label: '1/2 Takt', beats: 2 },
  { value: 1, label: '1 Takt', beats: 4 },
  { value: 2, label: '2 Takte', beats: 8 },
  { value: 3, label: '4 Takte', beats: 16 },
];
const beatsOf = (v: number) => LENGTHS[Math.round(v)]?.beats ?? 4;

// Phase-locked to the song through setClock: the worklet computes the pattern position from the
// beat at every sample, so start, seek and tempo changes stay on the grid. Bars assume 4/4.
export const gateShaperFx: FxDefinition = {
  type: 'gate-shaper',
  name: 'Gate-Shaper',
  category: 'Rhythmus',
  params: [
    { id: 'pattern', name: 'Muster', min: 0, max: GATE_PATTERNS.length - 1, default: 0, step: 1, choices: GATE_PATTERNS },
    { id: 'length', name: 'Musterlänge', min: 0, max: LENGTHS.length - 1, default: 1, step: 1, choices: LENGTHS.map(({ value, label }) => ({ value, label })) },
    { id: 'smooth', name: 'Glättung', min: 0, max: 50, default: 3, unit: 'ms', step: 0.1 },
    { id: 'depth', name: 'Tiefe', min: 0, max: 100, default: 100, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'Trance-Gate', params: { pattern: 1, length: 1, smooth: 2, depth: 100 } },
    { name: 'Achtel weich', params: { pattern: 0, length: 1, smooth: 8, depth: 85 } },
    { name: 'Trap-Stutter', params: { pattern: 6, length: 1, smooth: 1.5, depth: 100 } },
    { name: 'Halbzeit', params: { pattern: 3, length: 1, smooth: 5, depth: 100 } },
    { name: 'Aufbau 4 Takte', params: { pattern: 8, length: 3, smooth: 10, depth: 100 } },
    { name: 'Offbeat-Pumpe', params: { pattern: 7, length: 1, smooth: 12, depth: 70 } },
  ],
  prepare: prepareWorklet('tempo'),
  create(ctx, params) {
    const input = stereoGain(ctx);
    const node = stereoWorklet(ctx, 'fx-gate', {
      pattern: params.pattern, length: beatsOf(params.length), smooth: params.smooth, depth: params.depth / 100,
    });
    input.connect(node);
    const wp = (n: string) => workletParam(node, n);
    return {
      input,
      output: node,
      setParam(id, value, time, opts) {
        if (id === 'pattern') setStep(ctx, wp('pattern'), Math.round(value), time);
        else if (id === 'length') setStep(ctx, wp('length'), beatsOf(value), time);
        else if (id === 'smooth') setAP(ctx, wp('smooth'), value, time, opts);
        else if (id === 'depth') setAP(ctx, wp('depth'), value / 100, time, opts);
      },
      setClock(clock) { applyClock(ctx, node, clock); },
      dispose() {
        disposeWorklet(node);
        input.disconnect();
      },
    };
  },
};
