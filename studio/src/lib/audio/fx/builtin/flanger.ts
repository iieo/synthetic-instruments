import type { FxDefinition } from '../types';
import { createModDelay, mixParam, spreadParam } from './moddelay';
import { prepareWorklet } from './util';

export const flangerFx: FxDefinition = {
  type: 'flanger',
  name: 'Flanger',
  category: 'Modulation',
  params: [
    { id: 'rate', name: 'Tempo', min: 0.02, max: 5, default: 0.25, unit: 'Hz', scale: 'log' },
    { id: 'depth', name: 'Tiefe', min: 0, max: 10, default: 2.5, unit: 'ms', step: 0.1 },
    { id: 'delay', name: 'Verzögerung', min: 0.1, max: 10, default: 0.5, unit: 'ms', step: 0.01 },
    { id: 'feedback', name: 'Feedback', min: -95, max: 95, default: 50, unit: '%', step: 1 },
    spreadParam,
    mixParam,
  ],
  presets: [
    { name: 'Jet', params: { rate: 0.15, depth: 4, delay: 0.3, feedback: 80, mix: 50 } },
    { name: 'Dezent', params: { rate: 0.3, depth: 1.5, delay: 1, feedback: 30, mix: 35 } },
    { name: 'Metallisch', params: { rate: 0.5, depth: 1, delay: 0.2, feedback: -85, mix: 50 } },
    { name: 'Durchfahrt', params: { rate: 0.05, depth: 6, delay: 0.5, feedback: 60, spread: 0, mix: 50 } },
  ],
  prepare: prepareWorklet('moddelay'),
  create: (ctx, params) => createModDelay(ctx, params, { voices: 1 }),
};
