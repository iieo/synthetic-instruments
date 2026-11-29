import type { BetaToolUnion } from '@anthropic-ai/sdk/resources/beta';
import { COMPOSE_TOOLS } from './compose';
import { DELEGATE_TOOLS } from './delegate';
import { EDIT_TOOLS } from './edit';
import { LISTEN_TOOLS } from './listen';
import { LYRICS_TOOLS } from './lyrics';
import { MIX_TOOLS } from './mix';
import { MORE_TOOLS } from './more';
import { READ_TOOLS } from './read';
import { SELECT_TOOLS } from './select';
import { VOCAL_TOOLS } from './vocals';
import { unionCount } from '../schema';
import type { AiTool } from './types';

export type { AiTool } from './types';

/** Fixed order: the tool list is part of the cached prompt prefix. */
export const TOOLS: AiTool[] = [...READ_TOOLS, ...SELECT_TOOLS, ...LISTEN_TOOLS, ...EDIT_TOOLS, ...MIX_TOOLS, ...MORE_TOOLS, ...VOCAL_TOOLS, ...LYRICS_TOOLS, ...COMPOSE_TOOLS, ...DELEGATE_TOOLS];

const byName = new Map(TOOLS.map((t) => [t.name, t]));
export const getTool = (name: string) => byName.get(name);

// API limits for strict tool use: 20 strict tools, 16 union-typed (nullable) parameters and a size limit
// on the compiled grammar ("compiled grammar is too large"), which the full tool list exceeds. So only
// this short list is strict; the rest keep the same schema without the grammar guarantee. Every input is
// validated locally before it runs.
const STRICT_PRIORITY = ['write_notes', 'set_steps', 'set_tempo_swing', 'create_pattern', 'remove_channel', 'get_project', 'stop', 'get_pattern', 'list_effects'];
const MAX_STRICT_TOOLS = 20;
const MAX_STRICT_UNIONS = 16;

export const STRICT_TOOLS: ReadonlySet<string> = (() => {
  const out = new Set<string>();
  let unions = 0;
  for (const name of STRICT_PRIORITY) {
    const t = byName.get(name);
    if (!t || out.size >= MAX_STRICT_TOOLS) continue;
    const u = unionCount(t.schema);
    if (unions + u > MAX_STRICT_UNIONS) continue;
    unions += u;
    out.add(name);
  }
  return out;
})();

let apiTools: BetaToolUnion[] | null = null;
const STRICT_OFF_KEY = 'synth-studio:ai-strict-off';
// Remembered, so later sessions don't start with a request the API turns away (and a cache write for nothing).
let strictOff = (() => { try { return localStorage.getItem(STRICT_OFF_KEY) === '1'; } catch { return false; } })();

/** True when the API rejected the strict schemas as too large; such a request is retried without strict. */
export function isGrammarTooLarge(message: string): boolean {
  return /compiled grammar is too large|reduce the number of strict tools/i.test(message);
}

/** Turns strict tool use off for the rest of the session. Returns false if it was off already. */
export function disableStrictTools(): boolean {
  if (strictOff) return false;
  strictOff = true;
  apiTools = null;
  try { localStorage.setItem(STRICT_OFF_KEY, '1'); } catch { /* storage blocked */ }
  return true;
}

export function apiToolDefs(): BetaToolUnion[] {
  apiTools ??= TOOLS.map((t, i) => ({
    name: t.name,
    description: t.description,
    input_schema: t.schema,
    ...(!strictOff && STRICT_TOOLS.has(t.name) ? { strict: true } : {}),
    ...(i === TOOLS.length - 1 ? { cache_control: { type: 'ephemeral' as const, ttl: '1h' as const } } : {}),
  }));
  return apiTools;
}
