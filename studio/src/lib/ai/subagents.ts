import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageParam, BetaToolResultBlockParam, BetaToolUseBlock } from '@anthropic-ai/sdk/resources/beta';
import { create } from 'zustand';
import { loadManifest } from '../engine/manifest';
import { useStudio } from '../store';
import { createClient, deliverToMain, historyContent, quietStreamRound } from './agent';
import { buildUiContext, wrapContext } from './context';
import { getCredential } from './credentials';
import { buildSystem } from './prompt';
export { MAX_PARALLEL } from './limits';
import { validate } from './schema';
import { MAX_TOKENS, useAiSettings } from './settings';
import { apiToolDefs, getTool } from './tools';
import { MAX_TRUNCATIONS, truncatedReport, truncatedTurn } from './truncation';

const MAX_ROUNDS = 30;
/** Tools a subagent may not call: no further delegation, no playback while others work. */
const BLOCKED = new Set(['delegate', 'play', 'stop']);

export type TaskStatus = 'running' | 'done' | 'error' | 'aborted';

export interface SubTask {
  id: string;
  /** Conversation (project id) the task reports to. */
  key: string;
  title: string;
  instructions: string;
  status: TaskStatus;
  /** Summaries of the tool calls so far, newest last. */
  steps: string[];
  /** The step running right now. */
  current: string | null;
  /** Final answer of the subagent, or the error. */
  result: string | null;
  startedAt: number;
}

interface TasksState { tasks: SubTask[] }

export const useTasks = create<TasksState>()(() => ({ tasks: [] }));

const aborts = new Map<string, AbortController>();
let seq = 0;

const patch = (id: string, fn: (t: SubTask) => Partial<SubTask>) =>
  useTasks.setState((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...fn(t) } : t)) }));

export const runningTasks = (key: string) => useTasks.getState().tasks.filter((t) => t.key === key && t.status === 'running');

/** Removes finished tasks of a conversation from the list. */
export function clearFinishedTasks(key: string) {
  useTasks.setState((s) => ({ tasks: s.tasks.filter((t) => t.key !== key || t.status === 'running') }));
}

export function abortTask(id: string) {
  aborts.get(id)?.abort();
}

export function abortAllTasks(key?: string) {
  for (const t of useTasks.getState().tasks) if (t.status === 'running' && (!key || t.key === key)) abortTask(t.id);
}

// Opening another project ends its subagents: their changes would land in the wrong project.
useStudio.subscribe((s, prev) => {
  if (s.loadSeq !== prev.loadSeq) abortAllTasks();
});

/** One line per running task for the studio context, so the orchestrator knows who works on what. */
export function tasksContextLine(key: string): string {
  const run = runningTasks(key);
  if (!run.length) return 'Laufende Subagents: keine';
  return `Laufende Subagents (${run.length}): ${run.map((t) => `„${t.title}“${t.current ? ` (gerade: ${t.current})` : ''}`).join('; ')}`;
}

/** Starts a subagent in the background and returns its id at once. */
export function startTask(key: string, title: string, instructions: string): string {
  const id = `task${Date.now().toString(36)}-${++seq}`;
  const task: SubTask = { id, key, title, instructions, status: 'running', steps: [], current: null, result: null, startedAt: Date.now() };
  useTasks.setState((s) => ({ tasks: [...s.tasks, task] }));
  const abort = new AbortController();
  aborts.set(id, abort);
  void runTask(task, abort.signal).finally(() => aborts.delete(id));
  return id;
}

function brief(task: SubTask): string {
  return [
    `Du bist ein Subagent des Synth-Studio-Assistenten. Der Assistent orchestriert und hat dir diesen Teilauftrag gegeben: „${task.title}“.`,
    '',
    task.instructions,
    '',
    'Regeln für dich:',
    '- Erledige genau diesen Auftrag mit den Werkzeugen, ohne Rückfragen an den Nutzer. Lies vorher, was du brauchst.',
    '- Andere Subagents arbeiten gleichzeitig am selben Projekt. Ändere nur die Channels, Patterns und Spuren aus deinem Auftrag.',
    '- delegate, play und stop stehen dir nicht zur Verfügung.',
    '- Prüf dein Ergebnis vor dem Bericht einmal mit get_pattern (oder analyze_song) und korrigiere, was nicht passt.',
    '- Antworte am Ende in zwei bis vier Sätzen auf Deutsch: was du geändert hast (Channel, Pattern, Takte) und was offen blieb.',
  ].join('\n');
}

async function runTask(task: SubTask, signal: AbortSignal): Promise<void> {
  const finish = (status: TaskStatus, result: string) => {
    patch(task.id, () => ({ status, result, current: null }));
    if (status === 'aborted') return;
    const head = status === 'done' ? 'fertig' : 'mit Fehler beendet';
    deliverToMain(task.key, `Subagent „${task.title}“ ist ${head}. Bericht:\n${result}\n\nPrüf das Ergebnis bei Bedarf kurz mit den Lese-Werkzeugen und sag dem Nutzer in ein, zwei Sätzen, was jetzt im Projekt ist. Laufen noch andere Subagents, warte auf ihre Berichte.`);
  };
  try {
    const cred = await getCredential();
    if (signal.aborted || useStudio.getState().project.id !== task.key) throw new Anthropic.APIUserAbortError();
    if (!cred) { finish('error', 'Keine Anmeldung.'); return; }
    const manifest = await loadManifest();
    if (signal.aborted || useStudio.getState().project.id !== task.key) throw new Anthropic.APIUserAbortError();
    const client = createClient(cred);
    const system = buildSystem(manifest, cred.kind);
    let context = '';
    try { context = buildUiContext(); } catch { /* context is optional */ }
    const history: BetaMessageParam[] = [{
      role: 'user',
      content: context ? [{ type: 'text', text: wrapContext(context) }, { type: 'text', text: brief(task) }] : brief(task),
    }];

    let truncations = 0;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (signal.aborted) throw new Anthropic.APIUserAbortError();
      const msg = await quietStreamRound(client, signal, () => ({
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
        messages: history,
      }));
      const content = historyContent(msg.content).filter((b) => b.type !== 'fallback');
      if (msg.stop_reason === 'max_tokens') {
        if (truncations >= MAX_TRUNCATIONS) { finish('error', truncatedReport(truncations)); return; }
        truncations++;
        patch(task.id, (t) => ({ steps: [...t.steps, 'Antwort abgeschnitten, neuer Versuch in kleineren Schritten'] }));
        history.push(...truncatedTurn(content));
        continue;
      }
      if (msg.stop_reason === 'refusal') {
        finish('error', 'Die Anfrage wurde vom Modell abgelehnt.');
        return;
      }
      if (msg.stop_reason === 'model_context_window_exceeded') {
        finish('error', 'Das Kontextfenster des Modells wurde überschritten.');
        return;
      }
      history.push({ role: 'assistant', content });
      const uses = content.filter((b): b is BetaToolUseBlock => b.type === 'tool_use');
      if (msg.stop_reason === 'pause_turn') continue;
      if (msg.stop_reason !== 'tool_use' || !uses.length) {
        const text = content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
        finish('done', text || 'Fertig, ohne Bericht.');
        return;
      }
      const results: BetaToolResultBlockParam[] = [];
      for (const use of uses) results.push(await runToolQuiet(task, use, signal));
      if (signal.aborted || useStudio.getState().project.id !== task.key) throw new Anthropic.APIUserAbortError();
      history.push({ role: 'user', content: results });
    }
    if (signal.aborted || useStudio.getState().project.id !== task.key) throw new Anthropic.APIUserAbortError();
    finish('error', `Nach ${MAX_ROUNDS} Runden angehalten. Schritte bisher: ${useTasks.getState().tasks.find((t) => t.id === task.id)?.steps.join('; ') || 'keine'}`);
  } catch (e) {
    if (signal.aborted || e instanceof Anthropic.APIUserAbortError) finish('aborted', 'Abgebrochen.');
    else finish('error', e instanceof Error ? e.message : String(e));
  }
}

async function runToolQuiet(task: SubTask, use: BetaToolUseBlock, signal: AbortSignal): Promise<BetaToolResultBlockParam> {
  const fail = (content: string): BetaToolResultBlockParam => ({ type: 'tool_result', tool_use_id: use.id, is_error: true, content });
  if (BLOCKED.has(use.name)) return fail(`${use.name} steht Subagents nicht zur Verfügung.`);
  const tool = getTool(use.name);
  if (!tool) return fail(`Unbekanntes Werkzeug ${use.name}`);
  const problem = validate(tool.schema, use.input);
  if (problem) return fail(`Ungültige Eingabe: ${problem}. Eingabe war ${JSON.stringify(use.input)}`);
  if (signal.aborted || useStudio.getState().project.id !== task.key) return fail('Abgebrochen.');
  let label = use.name;
  try { label = tool.describe(use.input as never)[0] ?? use.name; } catch { /* label is cosmetic */ }
  patch(task.id, () => ({ current: label }));
  try {
    const exec = () => tool.run(use.input as never);
    // One undo step per call, like the main agent.
    const out = await (tool.mutating ? useStudio.getState().batch(`KI: ${tool.name}`, exec) : exec());
    if (tool.mutating) {
      let summary = label;
      try { summary = tool.summary?.(use.input as never, out) ?? label; } catch { /* cosmetic */ }
      patch(task.id, (t) => ({ steps: [...t.steps, summary], current: null }));
    } else patch(task.id, () => ({ current: null }));
    return { type: 'tool_result', tool_use_id: use.id, content: out };
  } catch (e) {
    patch(task.id, () => ({ current: null }));
    return fail(e instanceof Error ? e.message : String(e));
  }
}
