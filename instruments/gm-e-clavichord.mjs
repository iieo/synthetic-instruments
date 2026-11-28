import map from './sampled/maps/gm-e-clavichord.mjs';
import { melodic } from './sampled/core.mjs';

const inst = melodic(map, { ring: true });
export const meta = { name: 'GM Elektrisches Clavichord', range: inst.range };

export function render({ midi = 60, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ midi, velocity, seed });
}
