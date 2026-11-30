import type { FxDefinition } from '../types';
import { disposeWorklet, prepareWorklet, setAP, stereoGain, stereoWorklet, workletParam } from './util';

// AudioWorklet (public/worklets/bitcrusher.js): sample-and-hold with a fractional phase and
// rounding to 2^(bits-1) levels. Output never exceeds ±1 for inputs within ±1.
export const bitcrusherFx: FxDefinition = {
  type: 'bitcrusher',
  name: 'Bitcrusher',
  category: 'Verzerrung',
  params: [
    { id: 'bits', name: 'Bits', min: 1, max: 16, default: 8, step: 0.1 },
    { id: 'downsample', name: 'Downsampling', min: 1, max: 50, default: 4, scale: 'log', step: 0.01 },
  ],
  presets: [
    { name: '12 Bit Sampler', params: { bits: 12, downsample: 2 } },
    { name: '8 Bit Konsole', params: { bits: 8, downsample: 4 } },
    { name: 'Telefon', params: { bits: 6, downsample: 6 } },
    { name: 'Lo-Fi Hauch', params: { bits: 10, downsample: 2.5 } },
    { name: 'Zerstört', params: { bits: 3, downsample: 20 } },
  ],
  prepare: prepareWorklet('bitcrusher'),
  create(ctx, params) {
    const input = stereoGain(ctx);
    const node = stereoWorklet(ctx, 'fx-bitcrusher', { bits: params.bits, downsample: params.downsample });
    input.connect(node);
    return {
      input,
      output: node,
      setParam(id, value, time, opts) {
        if (id === 'bits' || id === 'downsample') setAP(ctx, workletParam(node, id), value, time, opts);
      },
      dispose() {
        disposeWorklet(node);
        input.disconnect();
      },
    };
  },
};
