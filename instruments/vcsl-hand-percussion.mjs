import map from './sampled/maps/vcsl-hand-percussion.mjs';
import { pads } from './sampled/core.mjs';

const inst = pads(map);
export const meta = { name: 'VCSL Hand Percussion', voices: inst.voices };

export function render({ voice, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ voice, velocity, seed });
}
