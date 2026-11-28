import type { FxInstance, ParamSpec } from '../types';
import { disposeWorklet, setAP, stereoGain, stereoWorklet, workletParam } from './util';

// Shared by chorus and flanger: public/worklets/moddelay.js. Feedback runs per sample in the
// worklet; with native DelayNodes a feedback loop can't be shorter than 128 samples (2.7 ms),
// which rules out a flanger.
const SCALE: Record<string, number> = { mix: 0.01, feedback: 0.01 };

export function createModDelay(ctx: BaseAudioContext, params: Record<string, number>, fixed: Record<string, number> = {}): FxInstance {
  const scaled = (id: string, v: number) => v * (SCALE[id] ?? 1);
  const data: Record<string, number> = { ...fixed };
  for (const [k, v] of Object.entries(params)) data[k] = scaled(k, v);
  const input = stereoGain(ctx);
  const node = stereoWorklet(ctx, 'fx-moddelay', data);
  input.connect(node);
  return {
    input,
    output: node,
    setParam(id, value, time, opts) {
      if (node.parameters.has(id) && !(id in fixed)) setAP(ctx, workletParam(node, id), scaled(id, value), time, id === 'voices' ? undefined : opts);
    },
    dispose() {
      disposeWorklet(node);
      input.disconnect();
    },
  };
}

export const mixParam: ParamSpec = { id: 'mix', name: 'Mix', min: 0, max: 100, default: 50, unit: '%', step: 1 };
export const spreadParam: ParamSpec = { id: 'spread', name: 'Stereo-Versatz', min: 0, max: 180, default: 90, unit: '°', step: 1 };
