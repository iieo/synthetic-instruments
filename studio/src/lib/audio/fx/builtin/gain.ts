import type { FxDefinition } from '../types';

const dbToGain = (db: number) => 10 ** (db / 20);

export const gainFx: FxDefinition = {
  type: 'gain',
  name: 'Verstärkung',
  category: 'Werkzeuge',
  params: [
    { id: 'gain', name: 'Pegel', min: -48, max: 24, default: 0, unit: 'dB', step: 0.1 },
    { id: 'invert', name: 'Phase drehen', min: 0, max: 1, default: 0, step: 1, choices: [{ value: 0, label: 'Aus' }, { value: 1, label: 'An' }] },
  ],
  create(ctx, params) {
    const node = new GainNode(ctx);
    let db = params.gain, inv = params.invert;
    const apply = (time?: number, ramp = false) => {
      const v = dbToGain(db) * (inv >= 0.5 ? -1 : 1);
      if (time === undefined) node.gain.setTargetAtTime(v, ctx.currentTime, 0.01);
      else if (ramp) node.gain.linearRampToValueAtTime(v, time);
      else node.gain.setValueAtTime(v, time);
    };
    node.gain.value = dbToGain(db) * (inv >= 0.5 ? -1 : 1);
    return {
      input: node,
      output: node,
      setParam(id, value, time, opts) {
        if (id === 'gain') db = value;
        else if (id === 'invert') inv = value;
        else return;
        apply(time, id === 'gain' && !!opts?.ramp);
      },
      dispose() { node.disconnect(); },
    };
  },
};
