import map from './sampled/maps/gm-fx-perc.mjs';
import { pads } from './sampled/core.mjs';

const inst = pads(map);
export const meta = { name: 'GM Effekt-Schläge', voices: inst.voices };

export function render({ voice, velocity = 0.8, seed = 1 } = {}) {
  return inst.render({ voice, velocity, seed });
}
