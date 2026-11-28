import map from './sampled/maps/techno-fx.mjs';
import { pads } from './sampled/core.mjs';

const inst = pads(map);
export const meta = { name: "Techno-FX", voices: inst.voices };

export function render({ voice, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ voice, velocity, seed });
}
