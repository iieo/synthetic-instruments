// Normalizes the EQ and mastering exports for the mixer views.
import { EQ_BANDS as BANDS, eqResponse } from '@/lib/audio/fx/builtin/eq';
import { applyMasteringChain, MASTERING_STYLES } from '@/lib/audio/fx/presets';
import type { Id } from '@/lib/model/types';

export { eqResponse };

export const EQ_BAND_COUNT: number = BANDS;

export interface MasteringStyle { id: string; name: string }

/** MASTERING_STYLES normalized to { id, name } (accepts a string list, objects or a record). */
export function masteringStyles(): MasteringStyle[] {
  const raw = MASTERING_STYLES as unknown;
  const one = (s: unknown, key?: string): MasteringStyle => {
    if (typeof s === 'string') return { id: key ?? s, name: key ? s : s };
    const o = (s ?? {}) as Record<string, unknown>;
    const id = String(o.id ?? o.style ?? key ?? o.name ?? '');
    return { id, name: String(o.name ?? o.label ?? id) };
  };
  if (Array.isArray(raw)) return raw.map((s) => one(s));
  if (raw && typeof raw === 'object') return Object.entries(raw).map(([k, v]) => one(v, k));
  return [];
}

export function applyMastering(style: string, trackId: Id): Id[] {
  return (applyMasteringChain as (s: never, t?: Id) => Id[])(style as never, trackId);
}
