import type { FxDefinition } from '../types';
import { disposeWorklet, prepareWorklet, reductionProbe, setAP, stereoGain } from './util';

// Same worklet file as the compressor. The audio delay is fixed at the largest lookahead (10 ms)
// plus the 7-sample lag of the 4x true-peak detector, so `latency` stays valid when the
// lookahead knob moves; a shorter lookahead only shortens the gain ramp.
const MAX_LOOKAHEAD = 0.01;
const DETECTOR_LAG = 7;

export const limiterFx: FxDefinition = {
  type: 'limiter',
  name: 'Limiter',
  category: 'Master',
  params: [
    { id: 'gain', name: 'Verstärkung', min: 0, max: 24, default: 0, unit: 'dB', step: 0.1 },
    { id: 'ceiling', name: 'Obergrenze', min: -12, max: 0, default: -1, unit: 'dB', step: 0.1 },
    { id: 'release', name: 'Release', min: 1, max: 1000, default: 80, unit: 'ms', scale: 'log' },
    { id: 'lookahead', name: 'Vorausschau', min: 0, max: 10, default: 5, unit: 'ms', step: 0.1 },
  ],
  presets: [
    { name: 'Sicherheit', params: { gain: 0, ceiling: -1, release: 80, lookahead: 5 } },
    { name: 'Laut', params: { gain: 6, ceiling: -1, release: 60, lookahead: 5 } },
    { name: 'Sehr laut', params: { gain: 10, ceiling: -0.8, release: 40, lookahead: 8 } },
    { name: 'Transparent', params: { gain: 3, ceiling: -1, release: 200, lookahead: 10 } },
    { name: 'Streaming −1 dBTP', params: { gain: 0, ceiling: -1, release: 120, lookahead: 10 } },
  ],
  prepare: prepareWorklet('dynamics'),
  create(ctx, params) {
    const delay = Math.ceil(MAX_LOOKAHEAD * ctx.sampleRate) + DETECTOR_LAG;
    const input = stereoGain(ctx);
    const output = new GainNode(ctx);
    const node = new AudioWorkletNode(ctx, 'fx-limiter', {
      numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [2, 1],
      channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
      parameterData: { ...params },
      processorOptions: { delay },
    });
    input.connect(node);
    node.connect(output, 0);
    const meter = reductionProbe(ctx, node, 1);
    return {
      input,
      output,
      latency: delay / ctx.sampleRate,
      setParam(id, value, time, opts) {
        const p = node.parameters.get(id);
        if (p) setAP(ctx, p, value, time, opts);
      },
      probe: () => ({ reduction: meter.read() }),
      dispose() {
        disposeWorklet(node);
        for (const n of [input, output, meter.analyser]) n.disconnect();
      },
    };
  },
};
