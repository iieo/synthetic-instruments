import type { BetaContentBlockParam, BetaMessageParam } from '@anthropic-ai/sdk/resources/beta';
import { create } from 'zustand';
import { useStudio } from '../store';
import { useAiSettings } from './settings';

export type ToolStatus = 'pending' | 'running' | 'done' | 'error' | 'denied' | 'aborted';

export interface ToolBlock {
  kind: 'tool';
  id: string;
  name: string;
  input: unknown;
  mutating: boolean;
  /** Undefined while the call is still streaming. */
  status?: ToolStatus;
  result?: string;
  /** Short German summary of what a changing call did, e.g. "16 Noten in Bass geschrieben". */
  summary?: string;
}

export type ChatBlock =
  | { kind: 'text'; text: string }
  | { kind: 'thinking'; text: string; done: boolean }
  | ToolBlock;

/** Token use of one agent run, summed over its requests. Attached to the last assistant entry of the run. */
export interface RunUsage {
  requests: number;
  /** Uncached input tokens. */
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

/** Share of the prompt that came from the cache, 0..1. */
export const cacheShare = (u: RunUsage) => {
  const total = u.input + u.cacheRead + u.cacheWrite;
  return total ? u.cacheRead / total : 0;
};

/** What one agent run changed in the project. Attached to the last assistant entry of the run. */
export interface RunInfo {
  id: string;
  /** Undo steps the run created. */
  steps: number;
  /** Short German summaries of the changing tool calls, in order. */
  changes: string[];
  /** Set once revertRun took the run back. */
  reverted?: boolean;
}

export type ChatEntry =
  | {
    id: string; role: 'user'; text: string; /** Short label of the request's scope, e.g. "12 Noten · Bass". */ scopeLabel?: string;
    /** Sent while a request was running; true until the agent has picked it up, 'dropped' if the run ended first. */
    queued?: boolean | 'dropped';
  }
  | { id: string; role: 'assistant'; blocks: ChatBlock[]; streaming: boolean; run?: RunInfo; usage?: RunUsage }
  | { id: string; role: 'notice'; text: string; tone: 'info' | 'error'; /** Button to the login settings under the notice. */ action?: 'api-key' | 'settings' };

export interface Conversation {
  /** Exact API history. Assistant turns are appended as returned and never edited afterwards. */
  history: BetaMessageParam[];
  entries: ChatEntry[];
}

interface ChatState {
  convs: Record<string, Conversation>;
  /** Conversation key of the running request, null when idle. */
  running: string | null;
  abort: AbortController | null;
  /** Hints the user sent while the request was running, in order. The agent adds them at its next step. */
  hints: { key: string; entryId: string; content: string }[];
}

export const useChat = create<ChatState>()(() => ({ convs: {}, running: null, abort: null, hints: [] }));

const empty = (): Conversation => ({ history: [], entries: [] });
export const getConv = (key: string): Conversation => useChat.getState().convs[key] ?? empty();

export function updateConv(key: string, fn: (c: Conversation) => Conversation) {
  useChat.setState((s) => ({ convs: { ...s.convs, [key]: fn(s.convs[key] ?? empty()) } }));
}

let seq = 0;
// The time prefix keeps ids unique against entries restored from an earlier session.
const idBase = Date.now().toString(36);
export const entryId = () => `e${idBase}-${++seq}`;

export function addEntry(key: string, entry: ChatEntry) {
  updateConv(key, (c) => ({ ...c, entries: [...c.entries, entry] }));
}

export function patchEntry(key: string, id: string, fn: (e: ChatEntry) => ChatEntry) {
  updateConv(key, (c) => ({ ...c, entries: c.entries.map((e) => (e.id === id ? fn(e) : e)) }));
}

export function patchTool(key: string, toolId: string, patch: Partial<ToolBlock>) {
  updateConv(key, (c) => ({
    ...c,
    entries: c.entries.map((e) => (e.role !== 'assistant' || !e.blocks.some((b) => b.kind === 'tool' && b.id === toolId) ? e : {
      ...e, blocks: e.blocks.map((b) => (b.kind === 'tool' && b.id === toolId ? { ...b, ...patch } : b)),
    })),
  }));
}

export function pushHistory(key: string, ...msgs: BetaMessageParam[]) {
  updateConv(key, (c) => ({ ...c, history: [...c.history, ...msgs] }));
}

export function clearConv(key: string) {
  useChat.setState((s) => {
    const convs = { ...s.convs };
    delete convs[key];
    return { convs };
  });
  dirty.delete(key);
  try { localStorage.removeItem(storageKey(key)); } catch { /* storage blocked */ }
}

// ---------- approvals ----------

export type Decision = boolean | 'allow-always';

const waiting = new Map<string, { name: string; resolve: (ok: boolean) => void }>();

/** Resolves when the user allows or denies the call (or the request is aborted). */
export function awaitDecision(key: string, toolId: string, name: string): Promise<boolean> {
  patchTool(key, toolId, { status: 'pending' });
  return new Promise((resolve) => waiting.set(toolId, { name, resolve }));
}

/** 'allow-always' allows this call, every waiting call of the same tool, and the tool from now on. */
export function decide(toolId: string, decision: Decision) {
  const w = waiting.get(toolId);
  if (!w) return;
  waiting.delete(toolId);
  if (decision === 'allow-always') {
    useAiSettings.getState().allowTool(w.name);
    for (const [id, other] of [...waiting]) if (other.name === w.name) { waiting.delete(id); other.resolve(true); }
  }
  w.resolve(decision !== false);
}

/** Allows every pending call of one assistant response. */
export function decideAll(key: string, entry: string, ok: boolean) {
  const e = getConv(key).entries.find((x) => x.id === entry);
  if (e?.role !== 'assistant') return;
  for (const b of e.blocks) if (b.kind === 'tool' && b.status === 'pending') decide(b.id, ok);
}

export function denyAllWaiting() {
  for (const id of [...waiting.keys()]) decide(id, false);
}

// ---------- persistence (localStorage, per project id) ----------

const STORAGE_PREFIX = 'synth-studio:chat:';
const MAX_ENTRIES = 100;
const MAX_HISTORY_MESSAGES = 80;
const MAX_HISTORY_TOOL_RESULT = 4000;
const MAX_ENTRY_RESULT = 1500;
const MAX_THINKING = 2000;
const MAX_STORED_CHARS = 1_500_000;
const SAVE_DELAY = 400;

export const storageKey = (key: string) => `${STORAGE_PREFIX}${key}`;

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)} … (gekürzt)` : s);

const isRealUserTurn = (m: BetaMessageParam) => m.role === 'user'
  && (typeof m.content === 'string' || !m.content?.some((b) => b.type === 'tool_result'));

const hasToolUse = (m: BetaMessageParam) => m.role === 'assistant' && typeof m.content !== 'string' && !!m.content?.some((b) => b.type === 'tool_use');

/**
 * A shortened history the API still accepts: it ends after the last finished assistant turn (no
 * open tool_use), starts at a user turn that is not a tool_result, so every tool_use keeps its
 * tool_result. Thinking blocks of earlier turns are dropped and long tool results cut.
 */
export function trimHistory(history: BetaMessageParam[], maxMessages = MAX_HISTORY_MESSAGES): BetaMessageParam[] {
  let end = history.length;
  while (end > 0 && (history[end - 1].role !== 'assistant' || hasToolUse(history[end - 1]))) end--;
  let start = Math.max(0, end - maxMessages);
  while (start < end && !isRealUserTurn(history[start])) start++;
  return history.slice(start, end).map((m): BetaMessageParam => {
    const blocks = m.content;
    if (!blocks || typeof blocks === 'string') return m;
    if (m.role === 'assistant') {
      const content = blocks.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking');
      return { role: 'assistant', content: content.length ? content : [{ type: 'text', text: '…' }] };
    }
    if (m.role !== 'user') return m;
    return {
      role: 'user',
      content: blocks.map((b): BetaContentBlockParam => (b.type === 'tool_result' && typeof b.content === 'string'
        ? { ...b, content: cut(b.content, MAX_HISTORY_TOOL_RESULT) }
        : b)),
    };
  });
}

function compactEntry(e: ChatEntry): ChatEntry {
  if (e.role !== 'assistant') return e;
  return {
    ...e,
    streaming: false,
    blocks: e.blocks.map((b): ChatBlock => {
      if (b.kind === 'thinking') return { ...b, text: cut(b.text, MAX_THINKING), done: true };
      if (b.kind !== 'tool') return b;
      const open = !b.status || b.status === 'pending' || b.status === 'running';
      return { ...b, status: open ? 'aborted' : b.status, result: b.result === undefined ? undefined : cut(b.result, MAX_ENTRY_RESULT) };
    }),
  };
}

/** The conversation as stored: last entries, valid shortened history. */
export function compactConv(c: Conversation): Conversation {
  const entries = c.entries.slice(-MAX_ENTRIES).map(compactEntry);
  let max = MAX_HISTORY_MESSAGES;
  let history = trimHistory(c.history, max);
  while (max > 2 && JSON.stringify(history).length > MAX_STORED_CHARS) {
    max = Math.floor(max / 2);
    history = trimHistory(c.history, max);
  }
  return { entries, history };
}

function saveConv(key: string) {
  const c = useChat.getState().convs[key];
  try {
    if (!c || (!c.entries.length && !c.history.length)) localStorage.removeItem(storageKey(key));
    else localStorage.setItem(storageKey(key), JSON.stringify(compactConv(c)));
  } catch { /* storage full or blocked: the chat still works in memory */ }
}

export function loadStoredConv(key: string): Conversation | null {
  try {
    const raw = localStorage.getItem(storageKey(key));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Conversation>;
    if (!Array.isArray(v.entries) || !Array.isArray(v.history)) return null;
    return { entries: v.entries.map(compactEntry), history: trimHistory(v.history) };
  } catch {
    return null;
  }
}

/** Loads the stored conversation of a project unless one is already in memory. */
export function restoreConv(key: string) {
  if (useChat.getState().convs[key]) return;
  const c = loadStoredConv(key);
  if (c) useChat.setState((s) => (s.convs[key] ? s : { convs: { ...s.convs, [key]: c } }));
}

const dirty = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

/** Writes every changed conversation that has no request running. */
export function flushChatStorage() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const running = useChat.getState().running;
  for (const key of [...dirty]) {
    if (key === running) continue;
    dirty.delete(key);
    saveConv(key);
  }
}

if (typeof localStorage !== 'undefined') {
  useChat.subscribe((s, prev) => {
    if (s.convs === prev.convs && s.running === prev.running) return;
    for (const key of Object.keys(s.convs)) if (s.convs[key] !== prev.convs[key]) dirty.add(key);
    if (dirty.size && !saveTimer) saveTimer = setTimeout(flushChatStorage, SAVE_DELAY);
  });
  restoreConv(useStudio.getState().project.id);
  useStudio.subscribe((s, prev) => {
    if (s.project.id !== prev.project.id) restoreConv(s.project.id);
  });
}
