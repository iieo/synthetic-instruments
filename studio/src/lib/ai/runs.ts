// Undo bookkeeping per agent run, so the UI can take back everything one request changed.
import type { Project } from '../model/types';
import { useStudio } from '../store';
import { addEntry, entryId, getConv, updateConv, useChat, type RunInfo } from './chat';

interface RunStep {
  /** Project before and after the undo step (identity, never copied). */
  before: Project;
  after: Project;
}

interface RunRecord {
  id: string;
  key: string;
  /** Undo history length when the run started. */
  startPast: number;
  steps: RunStep[];
  changes: string[];
  done: boolean;
  reverted: boolean;
}

const MAX_RUNS = 20;
const runs = new Map<string, RunRecord>();
let runSeq = 0;

export function startRun(key: string): RunRecord {
  const run: RunRecord = {
    id: `run${Date.now().toString(36)}-${++runSeq}`, key, startPast: useStudio.getState().past.length, steps: [], changes: [], done: false, reverted: false,
  };
  runs.set(run.id, run);
  // Old runs hold whole project states; only the latest ones can still be contiguous anyway.
  while (runs.size > MAX_RUNS) runs.delete(runs.keys().next().value!);
  return run;
}

export type { RunRecord };

/**
 * Runs `fn` (a changing tool inside batch()) and records the undo step it made, if any. A batch that
 * changed the project leaves `before` as the newest entry of `past`.
 */
export function trackStep<T>(run: RunRecord, fn: () => T, summary: (result: T) => string | undefined): T {
  const before = useStudio.getState().project;
  const result = fn();
  const s = useStudio.getState();
  if (s.project !== before && s.past[s.past.length - 1] === before) {
    run.steps.push({ before, after: s.project });
    const text = summary(result);
    if (text) run.changes.push(text);
  }
  return result;
}

export function finishRun(run: RunRecord): RunInfo | null {
  run.done = true;
  if (!run.steps.length) {
    runs.delete(run.id);
    return null;
  }
  return { id: run.id, steps: run.steps.length, changes: [...run.changes] };
}

/** Why the run can't be reverted right now, or null if it can. */
export function revertProblem(key: string, runId: string): string | null {
  const run = runs.get(runId);
  if (!run || run.key !== key) return 'Dieser KI-Lauf lässt sich nicht mehr als Ganzes rückgängig machen (zum Beispiel nach einem Neustart). Nimm die Schritte mit Strg+Z einzeln zurück.';
  if (run.reverted) return 'Dieser KI-Lauf ist schon rückgängig gemacht.';
  if (!run.done || useChat.getState().running === key) return 'Der KI-Lauf ist noch nicht fertig.';
  const s = useStudio.getState();
  if (s.project.id !== key) return 'Dieser KI-Lauf gehört zu einem anderen Projekt.';
  const n = run.steps.length;
  // The run's steps must be the newest ones, back to back: no later edit, undo or user step in between.
  const contiguous = s.project === run.steps[n - 1].after && s.past.length >= n
    && run.steps.every((st, i) => s.past[s.past.length - n + i] === st.before && (i === 0 || run.steps[i - 1].after === st.before));
  return contiguous ? null : 'Seit diesem KI-Lauf wurde weiter bearbeitet oder etwas rückgängig gemacht. Nimm die Änderungen mit Strg+Z einzeln zurück.';
}

export const canRevertRun = (key: string, runId: string): boolean => revertProblem(key, runId) === null;

/** Undoes exactly the steps of one run. Returns false (with a notice in the chat) if that is not possible anymore. */
export function revertRun(key: string, runId: string): boolean {
  const problem = revertProblem(key, runId);
  if (problem) {
    addEntry(key, { id: entryId(), role: 'notice', text: problem, tone: 'error' });
    return false;
  }
  const run = runs.get(runId)!;
  for (let i = 0; i < run.steps.length; i++) useStudio.getState().undo();
  run.reverted = true;
  updateConv(key, (c) => ({
    ...c,
    entries: c.entries.map((e) => (e.role === 'assistant' && e.run?.id === runId ? { ...e, run: { ...e.run, reverted: true } } : e)),
  }));
  const n = run.steps.length;
  addEntry(key, { id: entryId(), role: 'notice', text: `Die Änderungen dieses KI-Laufs sind rückgängig gemacht (${n} ${n === 1 ? 'Schritt' : 'Schritte'}).`, tone: 'info' });
  return true;
}

/** React hook: re-renders when the project, its history or the running request change. */
export function useCanRevertRun(key: string, runId: string): boolean {
  useStudio((s) => s.project);
  useStudio((s) => s.past);
  useChat((s) => s.running);
  return canRevertRun(key, runId);
}

/** The run info of the last assistant entry of a conversation that carries one. */
export function lastRun(key: string): RunInfo | undefined {
  const entries = getConv(key).entries;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.role === 'assistant' && e.run) return e.run;
  }
  return undefined;
}
