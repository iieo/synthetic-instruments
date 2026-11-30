import { autotuneFx } from './builtin/autotune';
import { bitcrusherFx } from './builtin/bitcrusher';
import { chorusFx } from './builtin/chorus';
import { compressorFx } from './builtin/compressor';
import { delayFx } from './builtin/delay';
import { distortionFx } from './builtin/distortion';
import { eqFx } from './builtin/eq';
import { flangerFx } from './builtin/flanger';
import { gateShaperFx } from './builtin/gate-shaper';
import { limiterFx } from './builtin/limiter';
import { phaserFx } from './builtin/phaser';
import { pumperFx } from './builtin/pumper';
import { reverbFx } from './builtin/reverb';
import { stereoImagerFx } from './builtin/stereo-imager';
import { transientFx } from './builtin/transient';
import { filterFx } from './builtin/filter';
import { gainFx } from './builtin/gain';
import { ampFx } from './builtin/amp';
import { deEsserFx } from './builtin/deesser';
import { noiseGateFx } from './builtin/noise-gate';
import { pitchFx } from './builtin/pitch';
import { tapeFx } from './builtin/tape';
import { tremoloFx } from './builtin/tremolo';
import type { FxDefinition } from './types';

export type { FxDefinition, FxInstance, FxParamOptions, ParamSpec } from './types';

const registry = new Map<string, FxDefinition>();
const listeners = new Set<() => void>();

/** Registers an effect type. Re-registering the same type replaces it (hot reload). */
export function registerFx(def: FxDefinition): void {
  registry.set(def.type, def);
  for (const fn of listeners) fn();
}

export const getFx = (type: string): FxDefinition | undefined => registry.get(type);
export const listFx = (): FxDefinition[] => [...registry.values()];
export function onFxRegistryChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Params of a slot with defaults filled in and values clamped to their spec. */
export function resolveFxParams(def: FxDefinition, params: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of def.params) {
    const v = params[p.id];
    out[p.id] = Number.isFinite(v) ? Math.max(p.min, Math.min(p.max, v)) : p.default;
  }
  return out;
}

registerFx(gainFx);
registerFx(filterFx);
registerFx(eqFx);
registerFx(compressorFx);
registerFx(limiterFx);
registerFx(delayFx);
registerFx(reverbFx);
registerFx(chorusFx);
registerFx(flangerFx);
registerFx(phaserFx);
registerFx(distortionFx);
registerFx(bitcrusherFx);
registerFx(stereoImagerFx);
registerFx(transientFx);
registerFx(gateShaperFx);
registerFx(pumperFx);
registerFx(autotuneFx);
registerFx(ampFx);
registerFx(tapeFx);
registerFx(noiseGateFx);
registerFx(deEsserFx);
registerFx(tremoloFx);
registerFx(pitchFx);
