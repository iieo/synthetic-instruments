import map from './sampled/maps/techno-kicks-hats.mjs';
import { pads } from './sampled/core.mjs';

const inst = pads(map);
export const meta = { name: "Techno-Kicks und Hats", voices: inst.voices };

export function render({ voice, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ voice, velocity, seed });
}
