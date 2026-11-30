import type { FxDefinition, FxInstance } from '../types';
import { disposeWorklet, prepareWorklet, reductionProbe, setAP, setStep, stereoGain } from './util';

/** Worklet with main and sidechain input, audio plus a mono gain output (public/worklets/character.js). */
export function createDynamicsWorklet(
  ctx: BaseAudioContext, name: string, data: Record<string, number>, steps: Set<string>, withSidechain: boolean,
): FxInstance {
  const input = stereoGain(ctx);
  const sidechain = withSidechain ? stereoGain(ctx) : undefined;
  const output = new GainNode(ctx);
  const node = new AudioWorkletNode(ctx, name, {
    numberOfInputs: withSidechain ? 2 : 1, numberOfOutputs: 2, outputChannelCount: [2, 1],
    channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
    parameterData: data,
  });
  input.connect(node, 0, 0);
  if (sidechain) sidechain.connect(node, 0, 1);
  node.connect(output, 0);
  const meter = reductionProbe(ctx, node, 1);
  return {
    input,
    output,
    sidechain,
    setParam(id, value, time, opts) {
      const p = node.parameters.get(id);
      if (!p) return;
      if (steps.has(id)) setStep(ctx, p, Math.round(value), time);
      else setAP(ctx, p, value, time, opts);
    },
    probe: () => ({ reduction: meter.read() }),
    dispose() {
      disposeWorklet(node);
      for (const n of [input, output, meter.analyser, ...(sidechain ? [sidechain] : [])]) n.disconnect();
    },
  };
}

const STEP = new Set(['sidechain']);

// Level gate and downward expander. Ratio 50 and more acts as a gate, 1.5 to 4 as a gentle expander.
export const noiseGateFx: FxDefinition = {
  type: 'noise-gate',
  name: 'Gate und Expander',
  category: 'Dynamik',
  sidechain: true,
  params: [
    { id: 'threshold', name: 'Schwelle', min: -90, max: 0, default: -45, unit: 'dB', step: 0.1 },
    { id: 'ratio', name: 'Ratio', min: 1, max: 100, default: 50, scale: 'log', step: 0.1 },
    { id: 'range', name: 'Absenkung max.', min: 0, max: 90, default: 60, unit: 'dB', step: 0.1 },
    { id: 'attack', name: 'Öffnen', min: 0.05, max: 100, default: 0.5, unit: 'ms', scale: 'log' },
    { id: 'hold', name: 'Halten', min: 0, max: 1000, default: 30, unit: 'ms', step: 1 },
    { id: 'release', name: 'Schließen', min: 5, max: 3000, default: 120, unit: 'ms', scale: 'log' },
    { id: 'sidechain', name: 'Detektor', min: 0, max: 1, default: 0, step: 1, choices: [{ value: 0, label: 'Intern' }, { value: 1, label: 'Sidechain' }] },
    { id: 'scHpf', name: 'Detektor-Hochpass', min: 20, max: 5000, default: 20, unit: 'Hz', scale: 'log' },
  ],
  presets: [
    { name: 'Rauschen weg', params: { threshold: -55, ratio: 50, range: 30, attack: 2, hold: 50, release: 250 } },
    { name: 'Drums trocken', params: { threshold: -30, ratio: 100, range: 40, attack: 0.1, hold: 20, release: 70, scHpf: 80 } },
    { name: 'Tom-Gate', params: { threshold: -28, ratio: 100, range: 50, attack: 0.1, hold: 80, release: 200, scHpf: 60 } },
    { name: 'Expander sanft', params: { threshold: -40, ratio: 2, range: 15, attack: 3, hold: 10, release: 150 } },
    { name: 'Gesang Atmer leiser', params: { threshold: -42, ratio: 3, range: 12, attack: 1, hold: 40, release: 200, scHpf: 150 } },
    { name: 'Gated Reverb Snare', params: { threshold: -35, ratio: 100, range: 80, attack: 0.1, hold: 180, release: 40, sidechain: 1 } },
  ],
  prepare: prepareWorklet('character'),
  create: (ctx, params) => createDynamicsWorklet(ctx, 'fx-noisegate', { ...params }, STEP, true),
};
