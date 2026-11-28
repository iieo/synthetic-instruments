import map from './sampled/maps/fp-synth-percussion.mjs';
import { pads } from './sampled/core.mjs';

const inst = pads(map);
export const meta = { name: 'Synth-Percussion (FreePats)', voices: inst.voices };

export function render({ voice, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ voice, velocity, seed });
}
