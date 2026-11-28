// Types and helpers for /engine/manifest.json (written by scripts/sync-engine.mjs).

export interface OptionValue {
  id: string;
  label: string;
  /** What render() receives. Absent = let the instrument use its preset default. */
  value?: unknown;
  presets?: string[];
}

export interface InstrumentOption {
  key: string;
  label: string;
  values: OptionValue[];
  /** Option only applies to these pads. */
  pads?: string[];
  /** Option only applies to these presets. */
  presets?: string[];
}

export interface InstrumentInfo {
  id: string;
  version: string;
  available: boolean;
  error?: string;
  name: string;
  category: string;
  description: string;
  doc: string | null;
  kind?: 'melodic' | 'preset' | 'percussion';
  pitched?: boolean;
  usesDuration?: boolean;
  usesBpm?: boolean;
  maxSeconds?: number | null;
  range?: [number, number] | null;
  ranges?: Record<string, [number, number]> | null;
  pads?: { id: string; label: string }[] | null;
  /** Render argument that carries the pad id ('voice' or 'preset'). */
  padParam?: 'voice' | 'preset' | null;
  options?: InstrumentOption[];
}

export interface EngineManifest {
  sampleRate: number;
  engineVersion: string;
  categories: string[];
  instruments: InstrumentInfo[];
}

let manifestPromise: Promise<EngineManifest> | null = null;
let manifestCache: EngineManifest | null = null;
let byId = new Map<string, InstrumentInfo>();

export function loadManifest(): Promise<EngineManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch('/engine/manifest.json', { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error(`manifest.json: HTTP ${r.status}`);
        return r.json() as Promise<EngineManifest>;
      })
      .then((m) => {
        manifestCache = m;
        byId = new Map(m.instruments.map((i) => [i.id, i]));
        return m;
      });
    manifestPromise.catch(() => { manifestPromise = null; });
  }
  return manifestPromise;
}

/** Synchronous lookup, valid after loadManifest() resolved. */
export const getManifest = () => manifestCache;
export const getInstrument = (id: string) => byId.get(id);

const inScope = (list: string[] | undefined, v: string | undefined) => !list || (v !== undefined && list.includes(v));

/** Same scoping rules as parseRequest() in ui/server.mjs. */
export function optionApplies(o: InstrumentOption, pad: string | undefined, preset: string | undefined): boolean {
  return (!o.pads || inScope(o.pads, pad)) && (!o.presets || inScope(o.presets, preset));
}

export function optionValues(o: InstrumentOption, preset: string | undefined): OptionValue[] {
  return o.values.filter((v) => !v.presets || inScope(v.presets, preset));
}

/**
 * Valid option ids for this instrument/pad, filling defaults and dropping options that don't apply.
 * The preset option comes first, so preset-scoped options see the chosen preset.
 */
export function resolveOptions(inst: InstrumentInfo, pad: string | undefined, chosen: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const o of inst.options ?? []) {
    if (!optionApplies(o, pad, out.preset)) continue;
    const values = optionValues(o, out.preset);
    const v = values.find((x) => x.id === chosen[o.key]) ?? values[0];
    if (v) out[o.key] = v.id;
  }
  return out;
}

export function rangeFor(inst: InstrumentInfo, opts: Record<string, string>): [number, number] {
  return (inst.ranges && opts.preset && inst.ranges[opts.preset]) || inst.range || [36, 84];
}

export const isPadInstrument = (inst: InstrumentInfo) => !!(inst.pads && inst.pads.length);

/** Default pitch to preview or step-sequence a pitched instrument. */
export function defaultMidi(inst: InstrumentInfo, opts: Record<string, string> = {}): number {
  const [lo, hi] = rangeFor(inst, opts);
  return Math.max(lo, Math.min(hi, 60));
}
