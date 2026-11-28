import map from './sampled/maps/kit-uzu.mjs';
import { pads } from './sampled/core.mjs';

const inst = pads(map);
export const meta = { name: "Elektro-Kit (uzu)", voices: inst.voices };

export function render({ voice, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ voice, velocity, seed });
}
