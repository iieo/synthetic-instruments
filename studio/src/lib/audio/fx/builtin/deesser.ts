import type { FxDefinition } from '../types';
import { createDynamicsWorklet } from './noise-gate';
import { choices, prepareWorklet } from './util';

const STEP = new Set(['mode']);

export const deEsserFx: FxDefinition = {
  type: 'deesser',
  name: 'De-Esser',
  category: 'Stimme',
  params: [
    { id: 'freq', name: 'Frequenz', min: 2000, max: 12000, default: 6000, unit: 'Hz', scale: 'log' },
    { id: 'threshold', name: 'Schwelle', min: -60, max: 0, default: -28, unit: 'dB', step: 0.1 },
    { id: 'range', name: 'Absenkung max.', min: 0, max: 24, default: 8, unit: 'dB', step: 0.1 },
    { id: 'mode', name: 'Modus', min: 0, max: 1, default: 0, step: 1, choices: choices('Nur Höhen', 'Breitband') },
  ],
  presets: [
    { name: 'Gesang Frau', params: { freq: 7500, threshold: -30, range: 8 } },
    { name: 'Gesang Mann', params: { freq: 5500, threshold: -30, range: 8 } },
    { name: 'Sanft', params: { freq: 6500, threshold: -24, range: 4 } },
    { name: 'Stark', params: { freq: 6000, threshold: -36, range: 14 } },
    { name: 'Becken zähmen', params: { freq: 9000, threshold: -26, range: 6 } },
  ],
  prepare: prepareWorklet('character'),
  create: (ctx, params) => createDynamicsWorklet(ctx, 'fx-deesser', { ...params }, STEP, false),
};
