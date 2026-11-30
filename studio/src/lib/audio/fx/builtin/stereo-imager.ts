import type { FxDefinition, FxParamOptions } from '../types';
import { BUTTERWORTH_Q, clamp, onOff, qToDb, setAP, stereoGain } from './util';

// Native M/S: S is scaled by width and high-passed at monoBass (24 dB), so everything below that
// frequency is mono. Above 100 % width the whole signal is scaled by 2 / (1 + width), which keeps
// the peak of any input at or below its original peak.
export const stereoImagerFx: FxDefinition = {
  type: 'stereo-imager',
  name: 'Stereo-Bild',
  category: 'Stereo',
  params: [
    { id: 'width', name: 'Breite', min: 0, max: 200, default: 100, unit: '%', step: 1 },
    { id: 'pan', name: 'Balance', min: -100, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'swap', name: 'L/R tauschen', min: 0, max: 1, default: 0, step: 1, choices: onOff },
    { id: 'monoBass', name: 'Mono-Bass bis', min: 0, max: 500, default: 0, unit: 'Hz', step: 1 },
    { id: 'haas', name: 'Haas-Verzögerung rechts', min: 0, max: 40, default: 0, unit: 'ms', step: 0.1 },
  ],
  presets: [
    { name: 'Mono', params: { width: 0 } },
    { name: 'Breiter', params: { width: 140, monoBass: 120 } },
    { name: 'Sehr breit', params: { width: 180, monoBass: 150 } },
    { name: 'Bass mono', params: { width: 100, monoBass: 150 } },
    { name: 'Haas-Dopplung', params: { width: 100, haas: 14, monoBass: 150 } },
  ],
  create(ctx, params) {
    const v = { ...params };
    const input = stereoGain(ctx);
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
    const g = (gain: number) => new GainNode(ctx, { gain });
    // M = (L + R) / 2, S = (L - R) / 2
    const mid = g(1), side = g(1);
    const lM = g(0.5), rM = g(0.5), lS = g(0.5), rS = g(-0.5);
    const hp = [0, 1].map(() => new BiquadFilterNode(ctx, { type: 'highpass', frequency: 10, Q: qToDb(BUTTERWORTH_Q) }));
    const sideAmt = g(1);
    const negS = g(-1);
    const outL = g(1), outR = g(1);
    const haas = new DelayNode(ctx, { maxDelayTime: 0.05, delayTime: clamp(v.haas ?? 0, 0, 40) / 1000 });
    const straightL = g(1), straightR = g(1), crossL = g(0), crossR = g(0);
    const level = g(1);
    const panner = new StereoPannerNode(ctx, { pan: 0 });
    input.connect(split);
    split.connect(lM, 0).connect(mid);
    split.connect(rM, 1).connect(mid);
    split.connect(lS, 0).connect(side);
    split.connect(rS, 1).connect(side);
    side.connect(hp[0]).connect(hp[1]).connect(sideAmt);
    mid.connect(outL); sideAmt.connect(outL);
    mid.connect(outR); sideAmt.connect(negS).connect(outR);
    outL.connect(straightL).connect(merge, 0, 0);
    outR.connect(haas);
    haas.connect(straightR).connect(merge, 0, 1);
    outL.connect(crossL).connect(merge, 0, 1);
    haas.connect(crossR).connect(merge, 0, 0);
    merge.connect(level).connect(panner);

    const apply = (time?: number, init = false, opts?: FxParamOptions) => {
      const w = clamp(v.width, 0, 200) / 100;
      const sw = v.swap >= 0.5 ? 1 : 0;
      const vals: [AudioParam, number][] = [
        [sideAmt.gain, w], [level.gain, w > 1 ? 2 / (1 + w) : 1],
        [straightL.gain, 1 - sw], [straightR.gain, 1 - sw], [crossL.gain, sw], [crossR.gain, sw],
        [panner.pan, clamp(v.pan, -100, 100) / 100],
        ...hp.map((f) => [f.frequency, Math.max(10, clamp(v.monoBass, 0, 500))] as [AudioParam, number]),
      ];
      for (const [p, val] of vals) if (init) p.value = val; else setAP(ctx, p, val, time, opts, 0.01);
    };
    apply(undefined, true);

    return {
      input,
      output: panner,
      setParam(id, value, time, opts) {
        v[id] = value;
        if (id === 'haas') { setAP(ctx, haas.delayTime, clamp(value, 0, 40) / 1000, time, opts, 0.03); return; }
        apply(time, false, id === 'swap' ? undefined : opts);
      },
      dispose() {
        for (const n of [input, split, merge, mid, side, lM, rM, lS, rS, ...hp, sideAmt, negS, outL, outR, straightL, straightR, crossL, crossR, level, panner, haas]) n.disconnect();
      },
    };
  },
};
