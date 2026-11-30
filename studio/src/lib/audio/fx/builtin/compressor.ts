import type { FxDefinition } from '../types';
import { disposeWorklet, onOff, prepareWorklet, reductionProbe, setAP, setStep, stereoGain } from './util';

// AudioWorklet (public/worklets/dynamics.js) instead of DynamicsCompressorNode: the native node can't
// detect on one signal and reduce another, and it hides its gain reduction curve. The worklet does a
// feed-forward soft-knee compressor in dB with attack/release on the gain reduction; the detector
// listens to the sidechain input when `sidechain` is 1.
const STEP = new Set(['auto', 'sidechain']);

export const compressorFx: FxDefinition = {
  type: 'compressor',
  name: 'Kompressor',
  category: 'Dynamik',
  sidechain: true,
  params: [
    { id: 'threshold', name: 'Schwelle', min: -60, max: 0, default: -18, unit: 'dB', step: 0.1 },
    { id: 'ratio', name: 'Ratio', min: 1, max: 20, default: 4, scale: 'log', step: 0.1 },
    { id: 'attack', name: 'Attack', min: 0.1, max: 200, default: 10, unit: 'ms', scale: 'log' },
    { id: 'release', name: 'Release', min: 5, max: 2000, default: 120, unit: 'ms', scale: 'log' },
    { id: 'knee', name: 'Knie', min: 0, max: 24, default: 6, unit: 'dB', step: 0.1 },
    { id: 'makeup', name: 'Aufholen', min: -12, max: 24, default: 0, unit: 'dB', step: 0.1 },
    { id: 'auto', name: 'Auto-Aufholen', min: 0, max: 1, default: 0, step: 1, choices: onOff },
    { id: 'sidechain', name: 'Detektor', min: 0, max: 1, default: 0, step: 1, choices: [{ value: 0, label: 'Intern' }, { value: 1, label: 'Sidechain' }] },
    { id: 'scHpf', name: 'Detektor-Hochpass', min: 20, max: 1000, default: 20, unit: 'Hz', scale: 'log' },
  ],
  presets: [
    { name: 'Gesang', params: { threshold: -20, ratio: 3, attack: 5, release: 100, knee: 6, auto: 1 } },
    { name: 'Drums Punch', params: { threshold: -16, ratio: 4, attack: 25, release: 80, knee: 3, makeup: 3 } },
    { name: 'Bus Glue', params: { threshold: -14, ratio: 2, attack: 30, release: 150, knee: 6, scHpf: 90, makeup: 1 } },
    { name: 'Bass gleichmäßig', params: { threshold: -22, ratio: 5, attack: 8, release: 140, knee: 4, auto: 1 } },
    { name: 'Sidechain Ducking', params: { threshold: -30, ratio: 8, attack: 1, release: 180, knee: 2, sidechain: 1 } },
    { name: 'Drums trocken und dicht', params: { threshold: -22, ratio: 6, attack: 3, release: 60, knee: 2, auto: 1 } },
    { name: 'Sidechain Pumpen hart', params: { threshold: -36, ratio: 20, attack: 0.5, release: 220, knee: 0, sidechain: 1 } },
    { name: 'Gesang modern', params: { threshold: -24, ratio: 4, attack: 3, release: 70, knee: 4, auto: 1, scHpf: 100 } },
    { name: 'Akustikgitarre', params: { threshold: -20, ratio: 3, attack: 15, release: 120, knee: 6, auto: 1, scHpf: 100 } },
    { name: 'Parallel hart', params: { threshold: -35, ratio: 12, attack: 1, release: 60, knee: 0, auto: 1 } },
  ],
  prepare: prepareWorklet('dynamics'),
  create(ctx, params) {
    const input = stereoGain(ctx);
    const sidechain = stereoGain(ctx);
    const output = new GainNode(ctx);
    const node = new AudioWorkletNode(ctx, 'fx-compressor', {
      numberOfInputs: 2, numberOfOutputs: 2, outputChannelCount: [2, 1],
      channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
      parameterData: { ...params },
    });
    input.connect(node, 0, 0);
    sidechain.connect(node, 0, 1);
    node.connect(output, 0);
    const meter = reductionProbe(ctx, node, 1);
    return {
      input,
      output,
      sidechain,
      setParam(id, value, time, opts) {
        const p = node.parameters.get(id);
        if (!p) return;
        if (STEP.has(id)) setStep(ctx, p, Math.round(value), time);
        else setAP(ctx, p, value, time, opts);
      },
      probe: () => ({ reduction: meter.read() }),
      dispose() {
        disposeWorklet(node);
        for (const n of [input, sidechain, output, meter.analyser]) n.disconnect();
      },
    };
  },
};
