import map from './sampled/maps/vsco-solo-contrabass.mjs';
import { melodic } from './sampled/core.mjs';

const inst = melodic(map);
export const meta = { name: 'VSCO Solo Contrabass', range: inst.range };

export function render({ midi = 60, velocity = 0.8, duration = 1, seed = 1 } = {}) {
  return inst.render({ midi, velocity, duration, seed });
}
