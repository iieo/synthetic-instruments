import { produce, type Draft } from 'immer';
import { syncSplitCopies } from '../model/split';
import type { Project } from '../model/types';

export const MAX_HISTORY = 200;
// Edits with the same label inside this window become one undo step (fader drags, knob turns).
const COALESCE_MS = 800;

export interface HistoryState {
  project: Project;
  past: Project[];
  future: Project[];
  /** Label of the last committed edit, for coalescing and for display. */
  lastLabel: string | null;
  lastAt: number;
}

export type SetFn<S> = (partial: Partial<S> | ((s: S) => Partial<S>)) => void;
export type GetFn<S> = () => S;

export type Commit = (label: string, recipe: (draft: Draft<Project>) => void) => void;

/** Applies an immer recipe to the project and records an undo step. No-op edits leave history alone. */
export function makeCommit<S extends HistoryState>(set: SetFn<S>, get: GetFn<S>): Commit {
  return (label, recipe) => {
    const s = get();
    const next = syncSplitCopies(s.project, produce(s.project, recipe));
    if (next === s.project) return;
    const now = Date.now();
    const coalesce = s.lastLabel === label && now - s.lastAt < COALESCE_MS && s.past.length > 0;
    const past = coalesce ? s.past : [...s.past, s.project].slice(-MAX_HISTORY);
    set({ project: next, past, future: [], lastLabel: label, lastAt: now } as unknown as Partial<S>);
  };
}

export function undoState(s: HistoryState): Partial<HistoryState> | null {
  if (!s.past.length) return null;
  return { project: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.project, ...s.future], lastLabel: null };
}

export function redoState(s: HistoryState): Partial<HistoryState> | null {
  if (!s.future.length) return null;
  return { project: s.future[0], past: [...s.past, s.project], future: s.future.slice(1), lastLabel: null };
}
