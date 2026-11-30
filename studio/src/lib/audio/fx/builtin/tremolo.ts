import type { FxDefinition } from '../types';
import {
  applyClock, choices, disposeWorklet, prepareWorklet, setAP, setStep, stereoGain, stereoWorklet, syncBeats, syncParam,
  workletParam,
} from './util';

// public/worklets/character.js, 'fx-tremolo'. With sync the LFO is phase-locked to the song.
export const tremoloFx: FxDefinition = {
  type: 'tremolo',
  name: 'Tremolo und Auto-Pan',
  category: 'Modulation',
  params: [
    { id: 'mode', name: 'Modus', min: 0, max: 1, default: 0, step: 1, choices: choices('Tremolo', 'Auto-Pan') },
    { id: 'rate', name: 'Tempo', min: 0.05, max: 20, default: 5, unit: 'Hz', scale: 'log' },
    syncParam('sync', 'Tempo-Sync'),
    { id: 'depth', name: 'Tiefe', min: 0, max: 100, default: 50, unit: '%', step: 1 },
    { id: 'shape', name: 'Form', min: 0, max: 2, default: 0, step: 1, choices: choices('Sinus', 'Dreieck', 'Rechteck') },
    { id: 'spread', name: 'Stereo-Versatz', min: 0, max: 180, default: 0, unit: '°', step: 1 },
  ],
  presets: [
    { name: 'Amp-Tremolo', params: { mode: 0, rate: 5.5, sync: 0, depth: 55, shape: 0 } },
    { name: 'Tremolo 1/8', params: { mode: 0, sync: 4, depth: 70, shape: 1 } },
    { name: 'Stotter 1/16', params: { mode: 0, sync: 5, depth: 100, shape: 2 } },
    { name: 'Auto-Pan langsam', params: { mode: 1, sync: 1, depth: 60, shape: 0 } },
    { name: 'Auto-Pan 1/4', params: { mode: 1, sync: 3, depth: 80, shape: 1 } },
    { name: 'Stereo-Schimmer', params: { mode: 0, rate: 3, sync: 0, depth: 35, shape: 0, spread: 180 } },
  ],
  prepare: prepareWorklet('character'),
  create(ctx, params) {
    const input = stereoGain(ctx);
    const node = stereoWorklet(ctx, 'fx-tremolo', {
      mode: params.mode, rate: params.rate, sync: syncBeats(params.sync), depth: params.depth / 100,
      shape: params.shape, spread: params.spread / 360,
    });
    input.connect(node);
    const wp = (n: string) => workletParam(node, n);
    return {
      input,
      output: node,
      setParam(id, value, time, opts) {
        if (id === 'mode' || id === 'shape') setStep(ctx, wp(id), Math.round(value), time);
        else if (id === 'sync') setStep(ctx, wp('sync'), syncBeats(value), time);
        else if (id === 'rate') setAP(ctx, wp('rate'), value, time, opts);
        else if (id === 'depth') setAP(ctx, wp('depth'), value / 100, time, opts);
        else if (id === 'spread') setAP(ctx, wp('spread'), value / 360, time, opts);
      },
      setClock(clock) { applyClock(ctx, node, clock); },
      dispose() {
        disposeWorklet(node);
        input.disconnect();
      },
    };
  },
};
