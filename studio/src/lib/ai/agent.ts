import Anthropic from '@anthropic-ai/sdk';
import type {
  BetaContentBlock, BetaMessage, BetaRawMessageStreamEvent, BetaTextBlockParam, BetaToolResultBlockParam, BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta';
import { loadManifest } from '../engine/manifest';
import { isTauri, nativeFetch } from '../platform';
import { useStudio } from '../store';
import {
  addEntry, awaitDecision, cacheShare, denyAllWaiting, entryId, getConv, patchEntry, patchTool, pushHistory, updateConv, useChat,
  type ChatBlock, type RunUsage,
} from './chat';
import { buildUiContext, scopeLabel, wrapContext } from './context';
import {
  CLAUDE_CODE_IDENTITY, credentialKind, getCredential, normalizeCredential, OAUTH_BETA, type Credential, type CredentialKind,
} from './credentials';
import { buildSystem } from './prompt';
import { abortAllTasks } from './subagents';
import { finishRun, startRun, trackStep, type RunRecord } from './runs';
import { validate } from './schema';
import { MAX_TOKENS, needsApproval, useAiSettings } from './settings';
import { apiToolDefs, disableStrictTools, getTool, isGrammarTooLarge } from './tools';
import { MAX_TRUNCATIONS, truncatedReport, truncatedTurn } from './truncation';
import type { AiScope } from './ui';

export { canRevertRun, revertRun, useCanRevertRun } from './runs';

const MAX_ROUNDS = 30;
/** Attempts per request, including the first one. */
const MAX_ATTEMPTS = 3;
const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 30_000;

const DENIED = 'Der Nutzer hat abgelehnt.';
const ABORTED = 'Der Nutzer hat die Antwort abgebrochen.';
const SWITCHED = 'Abgebrochen, weil ein anderes Projekt geöffnet wurde.';

// Opening or creating a project ends a running request: its pending approvals and tool calls belong to the old project.
useStudio.subscribe((s, prev) => {
  if (s.loadSeq !== prev.loadSeq && useChat.getState().running) abortMessage();
});

type NoticeAction = 'api-key' | 'settings';

const notice = (key: string, text: string, tone: 'info' | 'error' = 'info', action?: NoticeAction) =>
  addEntry(key, { id: entryId(), role: 'notice', text, tone, ...(action ? { action } : {}) });

/**
 * The OAuth surface wants the bearer alone, so `x-api-key` goes. Its beta is merged into the request's
 * `anthropic-beta`, because the request `betas` would replace a default header.
 */
function oauthFetch(base: typeof fetch, native: boolean): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    headers.delete('x-api-key');
    if (native) headers.delete('anthropic-dangerous-direct-browser-access');
    const betas = [OAUTH_BETA, ...(headers.get('anthropic-beta')?.split(',') ?? [])].map((b) => b.trim()).filter(Boolean);
    headers.set('anthropic-beta', [...new Set(betas)].join(','));
    return base(input, { ...init, headers });
  };
}

/**
 * API key: direct from the webview as before. Setup token: bearer auth; in the desktop app the call goes
 * through the Rust side (`nativeFetch`), so it carries neither the webview's Origin and CORS preflight nor
 * the direct-browser-access header, like a request from the CLI.
 */
export function createClient(cred: Pick<Credential, 'kind' | 'value'>): Anthropic {
  // Retries happen in streamRound, with backoff and a notice in the chat.
  if (cred.kind === 'api-key') return new Anthropic({ apiKey: cred.value, dangerouslyAllowBrowser: true, maxRetries: 0 });
  const native = isTauri();
  return new Anthropic({
    authToken: cred.value,
    dangerouslyAllowBrowser: true,
    maxRetries: 0,
    fetch: oauthFetch(native ? nativeFetch : (input, init) => globalThis.fetch(input, init), native),
  });
}

/** Anthropic turns away subscription tokens from third-party apps with a 400 ("third-party apps draw from your extra usage" or similar). */
function subscriptionRejected(e: unknown): boolean {
  if (!(e instanceof Anthropic.APIError) || (e.status !== undefined && e.status !== 400)) return false;
  return /third.party|extra.usage|claude code|subscription|oauth/i.test(e.message);
}

/**
 * After a mid-output fallback the API wants thinking and tool_use blocks before the last `fallback`
 * block left out of the echoed turn (see the server-side fallback docs). Without a fallback block the
 * content is passed back unchanged.
 */
export function historyContent(content: BetaContentBlock[]): BetaContentBlock[] {
  const last = content.map((b) => b.type).lastIndexOf('fallback');
  if (last < 0) return content;
  const drop = new Set(['thinking', 'redacted_thinking', 'tool_use', 'server_tool_use']);
  return content.filter((b, i) => i > last || !drop.has(b.type));
}

function errorInfo(e: unknown, kind: CredentialKind): { text: string; action?: NoticeAction } {
  if (kind === 'setup-token') {
    if (subscriptionRejected(e)) {
      return { text: 'Anthropic nimmt das Setup-Token für diese App nicht an. Anfragen aus anderen Apps laufen nicht mehr über das Claude-Abo. Nutze einen API-Key.', action: 'api-key' };
    }
    if (e instanceof Anthropic.AuthenticationError) {
      return { text: 'Das Setup-Token ist ungültig oder abgelaufen. Erzeug mit „claude setup-token“ ein neues oder nutze einen API-Key.', action: 'api-key' };
    }
    if (e instanceof Anthropic.PermissionDeniedError) return { text: 'Dein Claude-Abo darf dieses Modell nicht nutzen. Nutze einen API-Key.', action: 'api-key' };
    if (e instanceof Anthropic.RateLimitError) return { text: 'Das Limit deines Claude-Abos ist erreicht. Warte, bis es zurückgesetzt wird, oder nutze einen API-Key.', action: 'api-key' };
    if (e instanceof Anthropic.APIConnectionError && !isTauri()) {
      return { text: 'Keine Verbindung zur Anthropic-API. Im Browser kann sie Aufrufe mit Setup-Token blockieren, die Desktop-App leitet sie über ihr Backend.' };
    }
  } else if (e instanceof Anthropic.AuthenticationError) {
    return { text: 'Der API-Key wurde nicht akzeptiert. Prüf ihn in den Einstellungen.', action: 'api-key' };
  }
  return { text: errorText(e) };
}

function errorText(e: unknown): string {
  if (e instanceof Anthropic.PermissionDeniedError) return 'Dieser API-Key darf das Modell nicht nutzen.';
  if (e instanceof Anthropic.RateLimitError) return 'Zu viele Anfragen. Warte kurz und versuch es noch einmal.';
  if (e instanceof Anthropic.BadRequestError) return `Die Anfrage wurde abgelehnt: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return 'Keine Verbindung zur Anthropic-API.';
  if (e instanceof Anthropic.APIError) return `Fehler der Anthropic-API${e.status ? ` (${e.status})` : ''}: ${e.message}`;
  return `Unerwarteter Fehler: ${e instanceof Error ? e.message : String(e)}`;
}

/** Overload (529), server errors, rate limits, dropped connections and broken streams are worth another try. */
function retryable(e: unknown): boolean {
  if (e instanceof Anthropic.APIUserAbortError) return false;
  if (e instanceof Anthropic.APIConnectionError) return true;
  if (e instanceof Anthropic.APIError) {
    const s = e.status;
    if (s !== undefined) return s === 429 || s >= 500;
    // Errors sent inside an already open stream carry no HTTP status.
    const type = e.type as string | null;
    return type === 'overloaded_error' || type === 'api_error' || type === 'rate_limit_error';
  }
  return true;
}

function retryDelay(e: unknown, attempt: number): number {
  const header = e instanceof Anthropic.APIError ? e.headers?.get('retry-after') : null;
  const seconds = header ? Number(header) : NaN;
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(RETRY_MAX_MS, seconds * 1000);
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** attempt + Math.random() * 250);
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new Anthropic.APIUserAbortError()); return; }
    const onAbort = () => { clearTimeout(timer); reject(new Anthropic.APIUserAbortError()); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Live view of the streamed blocks, flushed to the store once per frame. */
function liveBlocks(key: string, entry: string) {
  let blocks = new Map<number, ChatBlock>();
  let frame = 0;
  const flush = () => {
    frame = 0;
    const b = [...blocks.entries()].sort((x, y) => x[0] - y[0]).map(([, v]) => v);
    patchEntry(key, entry, (e) => (e.role === 'assistant' ? { ...e, blocks: b } : e));
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(flush); };
  return {
    reset() { blocks = new Map(); schedule(); },
    onEvent(ev: BetaRawMessageStreamEvent) {
      if (ev.type === 'content_block_start') {
        const b = ev.content_block;
        const next: ChatBlock | null = b.type === 'text' ? { kind: 'text', text: b.text }
          : b.type === 'thinking' ? { kind: 'thinking', text: b.thinking, done: false }
          : b.type === 'tool_use' ? { kind: 'tool', id: b.id, name: b.name, input: null, mutating: !!getTool(b.name)?.mutating }
          : null;
        if (next) { blocks.set(ev.index, next); schedule(); }
      } else if (ev.type === 'content_block_delta') {
        const cur = blocks.get(ev.index);
        if (!cur) return;
        if (ev.delta.type === 'text_delta' && cur.kind === 'text') blocks.set(ev.index, { ...cur, text: cur.text + ev.delta.text });
        else if (ev.delta.type === 'thinking_delta' && cur.kind === 'thinking') blocks.set(ev.index, { ...cur, text: cur.text + ev.delta.thinking });
        else return;
        schedule();
      } else if (ev.type === 'content_block_stop') {
        const cur = blocks.get(ev.index);
        if (cur?.kind === 'thinking') { blocks.set(ev.index, { ...cur, done: true }); schedule(); }
      }
    },
    /** Final state from the complete message (tool inputs are only known here). */
    finish(msg: BetaMessage) {
      if (frame) cancelAnimationFrame(frame);
      const finalBlocks = msg.content.flatMap((b): ChatBlock[] => {
        if (b.type === 'text') return [{ kind: 'text', text: b.text }];
        if (b.type === 'thinking') return [{ kind: 'thinking', text: b.thinking, done: true }];
        if (b.type === 'tool_use') return [{ kind: 'tool', id: b.id, name: b.name, input: b.input, mutating: !!getTool(b.name)?.mutating }];
        if (b.type === 'fallback') return [{ kind: 'text', text: `_(Weiter mit ${b.to.model})_` }];
        return [];
      });
      blocks = new Map(finalBlocks.map((b, i) => [i, b]));
      flush();
    },
    cancel() { if (frame) cancelAnimationFrame(frame); flush(); },
  };
}

async function runTool(
  key: string, use: BetaToolUseBlock, decision: Promise<boolean> | null, signal: AbortSignal, run: RunRecord,
): Promise<BetaToolResultBlockParam> {
  const fail = (content: string, status: 'error' | 'denied' | 'aborted' = 'error'): BetaToolResultBlockParam => {
    patchTool(key, use.id, { status, result: content });
    return { type: 'tool_result', tool_use_id: use.id, is_error: true, content };
  };
  const tool = getTool(use.name);
  if (!tool) return fail(`Unbekanntes Werkzeug ${use.name}`);
  const problem = validate(tool.schema, use.input);
  if (problem) return fail(`Ungültige Eingabe: ${problem}. Eingabe war ${JSON.stringify(use.input)}`);
  if (decision) {
    const ok = await decision;
    if (signal.aborted) return fail(ABORTED, 'aborted');
    if (!ok) return fail(DENIED, 'denied');
  }
  if (signal.aborted) return fail(ABORTED, 'aborted');
  patchTool(key, use.id, { status: 'running' });
  try {
    const exec = () => tool.run(use.input as never);
    let summary: string | undefined;
    // One undo step per call. batch() is synchronous, so no user edit can end up inside it.
    const out = await (tool.mutating
      ? trackStep(run, () => useStudio.getState().batch(`KI: ${tool.name}`, exec), (res) => {
        if (typeof res !== 'string') return undefined;
        try { summary = tool.summary?.(use.input as never, res); } catch { /* summary is cosmetic */ }
        summary ??= tool.describe(use.input as never)[0];
        return summary;
      })
      : exec());
    patchTool(key, use.id, { status: 'done', result: out, ...(summary ? { summary } : {}) });
    return { type: 'tool_result', tool_use_id: use.id, content: out };
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
}

type Live = ReturnType<typeof liveBlocks>;
type StreamParams = Parameters<Anthropic['beta']['messages']['stream']>[0];

/**
 * One streamed request with exponential backoff for transient failures (see `retryable`). Other API
 * errors are final. Aborting cancels the stream and the wait between attempts.
 */
async function streamRound(
  client: Anthropic, live: Live, signal: AbortSignal, params: () => StreamParams, onRetry: (attempt: number, ms: number) => void,
): Promise<BetaMessage> {
  for (let attempt = 0; ; attempt++) {
    live.reset();
    const stream = client.beta.messages.stream(params(), { signal });
    stream.on('streamEvent', (ev) => live.onEvent(ev));
    try {
      return await stream.finalMessage();
    } catch (e) {
      live.cancel();
      // The strict schemas are too large for this request: retry once at once without strict.
      if (!signal.aborted && e instanceof Error && isGrammarTooLarge(e.message) && disableStrictTools()) {
        attempt--;
        continue;
      }
      if (signal.aborted || attempt + 1 >= MAX_ATTEMPTS || !retryable(e)) throw e;
      const ms = retryDelay(e, attempt);
      onRetry(attempt + 1, ms);
      await sleep(ms, signal);
    }
  }
}

/** streamRound without a chat bubble, for subagents. */
export function quietStreamRound(client: Anthropic, signal: AbortSignal, params: () => StreamParams): Promise<BetaMessage> {
  const noop = { reset() {}, onEvent() {}, finish() {}, cancel() {} } as unknown as Live;
  return streamRound(client, noop, signal, params, () => {});
}

export interface SendOptions {
  /** What the request is about; described to the model in the studio context. */
  scope?: AiScope;
  /** Label for the chat bubble; default from the scope, e.g. "12 Noten · Bass". */
  label?: string;
  /** Message from the app itself (a subagent report): no user bubble, no context block. */
  internal?: boolean;
}

/**
 * Hands a subagent report to the orchestrator: into the running request of the conversation, or as a
 * new request when it is idle. While another conversation runs, it waits until that one ends.
 */
export function deliverToMain(key: string, text: string): void {
  if (useStudio.getState().project.id !== key) return;
  const running = useChat.getState().running;
  if (running === key) {
    useChat.setState((s) => ({ hints: [...s.hints, { key, entryId: '', content: text }] }));
    return;
  }
  if (running) { pendingReports.push({ key, text }); return; }
  void sendMessage(key, text, { internal: true });
}

const pendingReports: { key: string; text: string }[] = [];

useStudio.subscribe((s, prev) => {
  if (s.loadSeq !== prev.loadSeq) {
    const active = s.project.id;
    for (let i = pendingReports.length - 1; i >= 0; i--) {
      if (pendingReports[i].key !== active) pendingReports.splice(i, 1);
    }
  }
});

/** Reports that arrived too late for a run (or during another conversation's run) start the next one. */
function flushReports(leftover: { key: string; text: string }[]) {
  const active = useStudio.getState().project.id;
  const all = [...leftover, ...pendingReports.splice(0)].filter((r) => r.key === active);
  if (!all.length) return;
  const text = all.map((r) => r.text).join('\n\n');
  setTimeout(() => {
    if (useStudio.getState().project.id !== active) return;
    void sendMessage(active, text, { internal: true });
  }, 0);
}

/** Queues a hint for the running request; it reaches Claude with the next tool results or right after the current answer. */
function queueHint(key: string, text: string, opts?: SendOptions): void {
  let label = opts?.label;
  let context = '';
  try {
    if (opts?.scope && !label) label = scopeLabel(opts.scope);
    context = buildUiContext(opts?.scope);
  } catch (e) {
    console.warn('studio context failed', e);
  }
  const id = entryId();
  addEntry(key, { id, role: 'user', text, queued: true, ...(label ? { scopeLabel: label } : {}) });
  const content = `${context ? `${wrapContext(context)}\n\n` : ''}Hinweis des Nutzers, während du arbeitest:\n${text}`;
  useChat.setState((s) => ({ hints: [...s.hints, { key, entryId: id, content }] }));
}

/** Takes the queued hints of a conversation as text blocks and marks their entries as delivered. */
function takeHints(key: string): BetaTextBlockParam[] {
  const mine = useChat.getState().hints.filter((h) => h.key === key);
  if (!mine.length) return [];
  const ids = new Set(mine.map((h) => h.entryId));
  useChat.setState((s) => ({ hints: s.hints.filter((h) => h.key !== key) }));
  updateConv(key, (c) => ({ ...c, entries: c.entries.map((e) => (e.role === 'user' && ids.has(e.id) ? { ...e, queued: false } : e)) }));
  return mine.map((h) => ({ type: 'text', text: h.content }));
}

/** Hints that never reached Claude (abort, error, round limit) stay visible as not delivered. */
function dropHints(key: string): void {
  const ids = new Set(useChat.getState().hints.filter((h) => h.key === key).map((h) => h.entryId));
  if (!ids.size) return;
  useChat.setState((s) => ({ hints: s.hints.filter((h) => h.key !== key) }));
  updateConv(key, (c) => ({ ...c, entries: c.entries.map((e) => (e.role === 'user' && ids.has(e.id) ? { ...e, queued: 'dropped' as const } : e)) }));
}

/** Sends a user message and runs the tool loop until Claude answers without tools. While one runs, a message becomes a hint. */
export async function sendMessage(key: string, text: string, opts?: SendOptions): Promise<void> {
  if (useStudio.getState().project.id !== key) return;
  // Claimed before the first await, so a double click can't start a second loop.
  const running = useChat.getState().running;
  if (running) {
    if (opts?.internal) deliverToMain(key, text);
    else if (running === key && text.trim()) queueHint(key, text.trim(), opts);
    return;
  }
  const abort = new AbortController();
  useChat.setState({ running: key, abort });
  const startSeq = useStudio.getState().loadSeq;
  const abortedText = () => (useStudio.getState().loadSeq !== startSeq ? SWITCHED : 'Abgebrochen.');
  const runEntries = new Set<string>();
  const run = startRun(key);
  let kind: CredentialKind = 'api-key';
  const usage: RunUsage = { requests: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

  try {
    const cred = await getCredential().catch(() => null);
    if (abort.signal.aborted || useStudio.getState().loadSeq !== startSeq) return;
    if (!cred) {
      notice(key, 'Du bist nicht angemeldet. Trag einen API-Key oder ein Setup-Token deines Claude-Abos ein.', 'error', 'settings');
      return;
    }
    kind = cred.kind;
    const scope = opts?.scope;
    let label = opts?.label;
    let context = '';
    try {
      if (scope && !label) label = scopeLabel(scope);
      context = buildUiContext(scope);
    } catch (e) {
      console.warn('studio context failed', e);
    }
    if (!opts?.internal) addEntry(key, { id: entryId(), role: 'user', text, ...(label ? { scopeLabel: label } : {}) });
    const historyStart = getConv(key).history.length;
    // The context goes in front of the user's text as its own block; the system prompt stays byte-identical for caching.
    pushHistory(key, {
      role: 'user',
      content: context ? [{ type: 'text', text: wrapContext(context) }, { type: 'text', text }] : text,
    });

    const manifest = await loadManifest();
    if (abort.signal.aborted) throw new Anthropic.APIUserAbortError();
    const client = createClient(cred);
    const system = buildSystem(manifest, cred.kind);

    let truncations = 0;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const entry = entryId();
      addEntry(key, { id: entry, role: 'assistant', blocks: [], streaming: true });
      runEntries.add(entry);
      const live = liveBlocks(key, entry);
      const msg = await streamRound(client, live, abort.signal, () => ({
        model: useAiSettings.getState().model,
        max_tokens: MAX_TOKENS,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive', display: 'summarized' },
        output_config: { effort: useAiSettings.getState().effort },
        cache_control: { type: 'ephemeral' },
        system,
        tools: apiToolDefs(),
        tool_choice: { type: 'auto' },
        messages: getConv(key).history,
      }), (attempt, ms) => {
        notice(key, `Die Anthropic-API antwortet gerade nicht. Neuer Versuch ${attempt} von ${MAX_ATTEMPTS - 1} in ${Math.round(ms / 1000)} s …`);
      });
      live.finish(msg);
      const u = msg.usage;
      usage.requests++;
      usage.input += u.input_tokens ?? 0;
      usage.cacheRead += u.cache_read_input_tokens ?? 0;
      usage.cacheWrite += u.cache_creation_input_tokens ?? 0;
      usage.output += u.output_tokens ?? 0;
      patchEntry(key, entry, (e) => (e.role === 'assistant' ? { ...e, streaming: false } : e));

      const content = historyContent(msg.content);
      const uses = content.filter((b): b is BetaToolUseBlock => b.type === 'tool_use');

      if (msg.stop_reason === 'refusal') {
        // A refused turn is not kept; on the first round the user message goes too, so a rephrased request starts clean.
        if (round === 0) updateConv(key, (c) => ({ ...c, history: c.history.slice(0, historyStart) }));
        notice(key, 'Claude hat diese Anfrage aus Sicherheitsgründen abgelehnt. Formulier sie anders oder frag etwas anderes.', 'error');
        return;
      }
      if (msg.stop_reason === 'max_tokens') {
        for (const u of uses) patchTool(key, u.id, { status: 'error', result: 'Abgeschnitten (max_tokens), nicht ausgeführt.' });
        if (truncations >= MAX_TRUNCATIONS) {
          notice(key, truncatedReport(truncations), 'error');
          return;
        }
        truncations++;
        notice(key, 'Die Antwort wurde wegen der Längengrenze abgeschnitten. Ich versuche es in kleineren Schritten.');
        for (const m of truncatedTurn(content)) pushHistory(key, m);
        continue;
      }
      if (msg.stop_reason === 'model_context_window_exceeded') {
        notice(key, 'Der Verlauf ist zu lang geworden. Lösch den Verlauf und fang neu an.', 'error');
        return;
      }

      pushHistory(key, { role: 'assistant', content });
      if (msg.stop_reason === 'pause_turn') continue;
      if (msg.stop_reason !== 'tool_use' || !uses.length) {
        // Hints sent during the last answer get their own turn instead of being lost.
        const late = takeHints(key);
        if (!late.length) return;
        pushHistory(key, { role: 'user', content: late });
        continue;
      }

      // Register every approval at once, so "Alle erlauben" covers the whole response.
      const decisions = uses.map((u) => {
        const t = getTool(u.name);
        return t && needsApproval(t.name, t.mutating) && !validate(t.schema, u.input) ? awaitDecision(key, u.id, t.name) : null;
      });
      const results: BetaToolResultBlockParam[] = [];
      for (let i = 0; i < uses.length; i++) results.push(await runTool(key, uses[i], decisions[i], abort.signal, run));
      // Every tool_use is answered in one user message, also after an abort. Hints ride along after the results.
      pushHistory(key, { role: 'user', content: abort.signal.aborted ? results : [...results, ...takeHints(key)] });
      if (abort.signal.aborted) {
        notice(key, abortedText());
        return;
      }
    }
    notice(key, `Nach ${MAX_ROUNDS} Runden angehalten. Schreib „weiter“, wenn ich fortfahren soll.`);
  } catch (e) {
    if (abort.signal.aborted || e instanceof Anthropic.APIUserAbortError) notice(key, abortedText());
    else {
      const info = errorInfo(e, kind);
      notice(key, info.text, 'error', info.action);
    }
  } finally {
    denyAllWaiting();
    // Tool cards that never ran (stream broke off, abort, truncated answer) must not stay on "wird vorbereitet".
    const aborted = abort.signal.aborted;
    const settle = (b: ChatBlock): ChatBlock => (b?.kind === 'tool' && (!b.status || b.status === 'pending' || b.status === 'running')
      ? { ...b, status: aborted ? 'aborted' : 'error', result: b.result ?? (aborted ? undefined : 'Nicht ausgeführt.') }
      : b);
    const info = finishRun(run);
    if (usage.requests) {
      console.info(`[ki] ${usage.requests} Anfragen, Cache ${Math.round(cacheShare(usage) * 100)} %`, usage);
    }
    const lastEntry = [...runEntries].at(-1);
    updateConv(key, (c) => ({
      ...c,
      entries: c.entries.map((e) => (e.role !== 'assistant' || (!e.streaming && !runEntries.has(e.id))
        ? e
        : {
          ...e,
          streaming: false,
          blocks: runEntries.has(e.id) ? e.blocks.map(settle) : e.blocks,
          ...(info && e.id === lastEntry ? { run: info } : {}),
          ...(usage.requests && e.id === lastEntry ? { usage: { ...usage } } : {}),
        })),
    }));
    // Subagent reports that came in after the last round get their own run instead of being lost.
    const sameProject = useStudio.getState().loadSeq === startSeq && useStudio.getState().project.id === key;
    const reports = sameProject && !aborted
      ? useChat.getState().hints.filter((h) => h.key === key && !h.entryId).map((h) => ({ key, text: h.content }))
      : [];
    if (aborted) {
      for (let i = pendingReports.length - 1; i >= 0; i--) {
        if (pendingReports[i].key === key) pendingReports.splice(i, 1);
      }
    }
    useChat.setState((s) => ({ hints: s.hints.filter((h) => !(h.key === key && !h.entryId)) }));
    dropHints(key);
    useChat.setState({ running: null, abort: null });
    if (!aborted) flushReports(reports);
  }
}

/**
 * One tiny request (max_tokens 8) with the given value, or the stored credential without one.
 * For the "Verbindung testen" button.
 */
export async function testConnection(raw?: string): Promise<{ ok: boolean; text: string }> {
  const value = raw ? normalizeCredential(raw) : null;
  const cred = value ? { kind: credentialKind(value), value } : await getCredential().catch(() => null);
  if (!cred) return { ok: false, text: 'Es ist noch nichts eingetragen.' };
  try {
    await createClient(cred).beta.messages.create({
      model: useAiSettings.getState().model,
      max_tokens: 8,
      ...(cred.kind === 'setup-token' ? { system: [{ type: 'text' as const, text: CLAUDE_CODE_IDENTITY }] } : {}),
      messages: [{ role: 'user', content: 'Antworte nur mit OK.' }],
    });
    return { ok: true, text: cred.kind === 'setup-token' ? 'Verbindung steht. Claude läuft über dein Claude-Abo.' : 'Verbindung steht. Claude läuft über deinen API-Key.' };
  } catch (e) {
    return { ok: false, text: errorInfo(e, cred.kind).text };
  }
}

/** Stops the running request and every subagent of the open project. */
export function abortMessage() {
  useChat.getState().abort?.abort();
  denyAllWaiting();
  abortAllTasks(useStudio.getState().project.id);
}
