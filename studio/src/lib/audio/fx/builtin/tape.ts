import type { FxDefinition } from '../types';
import { disposeWorklet, prepareWorklet, setAP, stereoGain, stereoWorklet, workletParam } from './util';

// Centre of the wow/flutter delay in public/worklets/character.js (TAPE_CENTER). Reported as latency,
// so the slot's dry path and the other tracks line up.
const CENTER = 0.003;
const SCALE: Record<string, number> = { wow: 0.01, flutter: 0.01, hiss: 0.01, crackle: 0.01 };

export const tapeFx: FxDefinition = {
  type: 'tape',
  name: 'Tape und Vinyl',
  category: 'Lo-Fi',
  params: [
    { id: 'drive', name: 'Sättigung', min: 0, max: 24, default: 6, unit: 'dB', step: 0.1 },
    { id: 'wow', name: 'Wow', min: 0, max: 100, default: 20, unit: '%', step: 1 },
    { id: 'flutter', name: 'Flutter', min: 0, max: 100, default: 15, unit: '%', step: 1 },
    { id: 'tone', name: 'Höhen bis', min: 1000, max: 20000, default: 12000, unit: 'Hz', scale: 'log' },
    { id: 'lowcut', name: 'Low Cut', min: 10, max: 500, default: 30, unit: 'Hz', scale: 'log' },
    { id: 'hiss', name: 'Rauschen', min: 0, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'crackle', name: 'Knistern', min: 0, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'output', name: 'Ausgang', min: -24, max: 12, default: 0, unit: 'dB', step: 0.1 },
  ],
  presets: [
    { name: 'Bandmaschine warm', params: { drive: 8, wow: 10, flutter: 10, tone: 14000, lowcut: 25 } },
    { name: 'Kassette', params: { drive: 10, wow: 35, flutter: 30, tone: 9000, lowcut: 40, hiss: 15 } },
    { name: 'Vinyl', params: { drive: 4, wow: 15, flutter: 5, tone: 12000, lowcut: 40, crackle: 35 } },
    { name: 'Lo-Fi Hip-Hop', params: { drive: 9, wow: 40, flutter: 20, tone: 6000, lowcut: 60, hiss: 10, crackle: 45 } },
    { name: 'Boom-Bap Drums', params: { drive: 12, wow: 0, flutter: 0, tone: 11000, lowcut: 30 } },
    { name: 'Nur Sättigung', params: { drive: 6, wow: 0, flutter: 0, tone: 20000, lowcut: 10 } },
    { name: 'Leiernd', params: { drive: 6, wow: 90, flutter: 40, tone: 8000, lowcut: 50 } },
  ],
  prepare: prepareWorklet('character'),
  create(ctx, params) {
    const scaled = (id: string, v: number) => v * (SCALE[id] ?? 1);
    const input = stereoGain(ctx);
    const node = stereoWorklet(ctx, 'fx-tape', Object.fromEntries(Object.entries(params).map(([k, v]) => [k, scaled(k, v)])));
    input.connect(node);
    return {
      input,
      output: node,
      latency: CENTER,
      setParam(id, value, time, opts) {
        if (node.parameters.has(id)) setAP(ctx, workletParam(node, id), scaled(id, value), time, opts);
      },
      dispose() {
        disposeWorklet(node);
        input.disconnect();
      },
    };
  },
};
