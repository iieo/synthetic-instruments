import map from './sampled/maps/poly-pad.mjs';
import { melodic } from './sampled/core.mjs';

const inst = melodic(map);
export const meta = { name: "Poly-Synth-Fläche", range: inst.range };

export function render({ midi = 60, velocity = 0.8, duration = 1, seed = 1 } = {}) {
  return inst.render({ midi, velocity, duration, seed });
}
