import type { FxDefinition } from '../types';
import { BUTTERWORTH_Q, disposeWorklet, prepareWorklet, qToDb, setAP, stereoGain, stereoWorklet, workletParam } from './util';

// Algorithmic FDN reverb in an AudioWorklet (public/worklets/reverb.js) rather than a ConvolverNode
// with a generated impulse response: every parameter stays a smooth, sample-exact AudioParam that
// can be automated (an IR would have to be regenerated and crossfaded on each change, which also
// can't be scheduled exactly in an OfflineAudioContext), and the CPU cost doesn't grow with decay.
// Predelay, low cut and the dry/wet balance are native nodes around it.

export const reverbFx: FxDefinition = {
  type: 'reverb',
  name: 'Hall',
  category: 'Raum und Zeit',
  params: [
    { id: 'size', name: 'Größe', min: 0, max: 100, default: 60, unit: '%', step: 1 },
    { id: 'decay', name: 'Nachhall', min: 0.1, max: 20, default: 2, unit: 's', scale: 'log' },
    { id: 'predelay', name: 'Vorverzögerung', min: 0, max: 250, default: 10, unit: 'ms', step: 1 },
    { id: 'damping', name: 'Dämpfung', min: 500, max: 20000, default: 6000, unit: 'Hz', scale: 'log' },
    { id: 'width', name: 'Breite', min: 0, max: 100, default: 100, unit: '%', step: 1 },
    { id: 'lowcut', name: 'Low Cut', min: 20, max: 1000, default: 120, unit: 'Hz', scale: 'log' },
    { id: 'dry', name: 'Dry', min: 0, max: 100, default: 100, unit: '%', step: 1 },
    { id: 'wet', name: 'Wet', min: 0, max: 100, default: 25, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'Kleiner Raum', params: { size: 25, decay: 0.6, predelay: 5, damping: 7000, wet: 20 } },
    { name: 'Studio', params: { size: 45, decay: 1.2, predelay: 12, damping: 6000, wet: 22 } },
    { name: 'Halle', params: { size: 75, decay: 2.8, predelay: 25, damping: 5000, wet: 28 } },
    { name: 'Kathedrale', params: { size: 100, decay: 8, predelay: 40, damping: 3500, lowcut: 200, wet: 30 } },
    { name: 'Gesang Platte', params: { size: 55, decay: 1.8, predelay: 60, damping: 9000, lowcut: 250, wet: 22 } },
    { name: 'Platte hell', params: { size: 50, decay: 2.2, predelay: 30, damping: 12000, lowcut: 300, wet: 25 } },
    { name: 'Drum Room', params: { size: 30, decay: 0.8, predelay: 0, damping: 6000, lowcut: 150, wet: 30 } },
    { name: 'Großer Hall Pop', params: { size: 85, decay: 3.5, predelay: 40, damping: 7000, lowcut: 250, wet: 30 } },
    { name: 'Nur Platte', params: { size: 50, decay: 2, predelay: 25, damping: 11000, lowcut: 300, dry: 0, wet: 100 } },
    { name: 'Nur Hall', params: { size: 70, decay: 3, predelay: 20, dry: 0, wet: 100 } },
  ],
  prepare: prepareWorklet('reverb'),
  create(ctx, params) {
    const input = stereoGain(ctx);
    const output = new GainNode(ctx);
    const pre = new DelayNode(ctx, { maxDelayTime: 0.5, delayTime: params.predelay / 1000 });
    const low = new BiquadFilterNode(ctx, { type: 'highpass', frequency: params.lowcut, Q: qToDb(BUTTERWORTH_Q) });
    const node = stereoWorklet(ctx, 'fx-reverb', {
      size: params.size / 100, decay: params.decay, damping: params.damping, width: params.width / 100,
    });
    const dry = new GainNode(ctx, { gain: params.dry / 100 });
    const wet = new GainNode(ctx, { gain: params.wet / 100 });
    input.connect(pre).connect(low).connect(node).connect(wet).connect(output);
    input.connect(dry).connect(output);
    return {
      input,
      output,
      setParam(id, value, time, opts) {
        if (id === 'size' || id === 'width') setAP(ctx, workletParam(node, id), value / 100, time, opts);
        else if (id === 'decay' || id === 'damping') setAP(ctx, workletParam(node, id), value, time, opts);
        else if (id === 'predelay') setAP(ctx, pre.delayTime, value / 1000, time, opts, 0.03);
        else if (id === 'lowcut') setAP(ctx, low.frequency, value, time, opts);
        else if (id === 'dry') setAP(ctx, dry.gain, value / 100, time, opts);
        else if (id === 'wet') setAP(ctx, wet.gain, value / 100, time, opts);
      },
      dispose() {
        disposeWorklet(node);
        for (const n of [input, output, pre, low, dry, wet]) n.disconnect();
      },
    };
  },
};
