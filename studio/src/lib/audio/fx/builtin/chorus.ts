import type { FxDefinition } from '../types';
import { createModDelay, mixParam, spreadParam } from './moddelay';
import { prepareWorklet } from './util';

export const chorusFx: FxDefinition = {
  type: 'chorus',
  name: 'Chorus',
  category: 'Modulation',
  params: [
    { id: 'rate', name: 'Tempo', min: 0.05, max: 5, default: 0.8, unit: 'Hz', scale: 'log' },
    { id: 'depth', name: 'Tiefe', min: 0, max: 10, default: 3, unit: 'ms', step: 0.1 },
    { id: 'delay', name: 'Verzögerung', min: 1, max: 30, default: 8, unit: 'ms', step: 0.1 },
    { id: 'feedback', name: 'Feedback', min: 0, max: 70, default: 0, unit: '%', step: 1 },
    { id: 'voices', name: 'Stimmen', min: 1, max: 4, default: 2, step: 1 },
    spreadParam,
    mixParam,
  ],
  presets: [
    { name: 'Sanft', params: { rate: 0.5, depth: 2, delay: 10, voices: 2, mix: 40 } },
    { name: 'Breit', params: { rate: 0.8, depth: 4, delay: 12, voices: 3, spread: 120, mix: 50 } },
    { name: 'Ensemble', params: { rate: 1.6, depth: 5, delay: 15, voices: 4, spread: 180, mix: 55 } },
    { name: 'Vibrato', params: { rate: 5, depth: 1.5, delay: 3, voices: 1, spread: 0, mix: 100 } },
    { name: 'Dopplung', params: { rate: 0.25, depth: 1.2, delay: 18, feedback: 0, voices: 2, spread: 180, mix: 45 } },
    { name: 'Gitarre dezent', params: { rate: 0.6, depth: 2, delay: 9, voices: 1, spread: 90, mix: 30 } },
    { name: 'Achtziger', params: { rate: 0.4, depth: 3.5, delay: 7, feedback: 25, voices: 2, spread: 180, mix: 50 } },
  ],
  prepare: prepareWorklet('moddelay'),
  create: (ctx, params) => createModDelay(ctx, params),
};
