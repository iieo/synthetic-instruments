import map from './sampled/maps/kit-606.mjs';
import { pads } from './sampled/core.mjs';

const inst = pads(map);
export const meta = { name: "606-Kit", voices: inst.voices };

export function render({ voice, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ voice, velocity, seed });
}
