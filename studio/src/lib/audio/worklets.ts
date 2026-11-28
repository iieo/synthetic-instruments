import { listFx } from './fx/registry';
import type { FxDefinition } from './fx/types';

// AudioWorklet modules live unbundled in public/worklets/ (public/engine is overwritten by sync-engine).
export const workletUrl = (name: string) => `/worklets/${name}.js`;

const modules = new WeakMap<BaseAudioContext, Map<string, Promise<void>>>();
const ready = new WeakMap<BaseAudioContext, Set<string>>();

/** Loads an AudioWorklet module once per context. */
export function loadWorkletModule(ctx: BaseAudioContext, url: string): Promise<void> {
  let m = modules.get(ctx);
  if (!m) { m = new Map(); modules.set(ctx, m); }
  let p = m.get(url);
  if (!p) {
    p = ctx.audioWorklet.addModule(url).catch((e) => { m!.delete(url); throw e; });
    m.set(url, p);
  }
  return p;
}

/** True once def.prepare(ctx) resolved (or the effect needs no preparation). */
export function isFxReady(ctx: BaseAudioContext, def: FxDefinition): boolean {
  return !def.prepare || !!ready.get(ctx)?.has(def.type);
}

export async function prepareFx(ctx: BaseAudioContext, def: FxDefinition): Promise<void> {
  if (isFxReady(ctx, def)) return;
  await def.prepare!(ctx);
  let s = ready.get(ctx);
  if (!s) { s = new Set(); ready.set(ctx, s); }
  s.add(def.type);
}

/** Prepares every registered effect for `ctx`. Await before play and export. Failures are logged, not thrown. */
export async function ensureWorklets(ctx: BaseAudioContext): Promise<void> {
  await Promise.all(listFx().map((def) => prepareFx(ctx, def).catch((e) => console.error(`Effekt ${def.type}: Vorbereitung fehlgeschlagen`, e))));
}
