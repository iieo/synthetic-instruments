import { create } from 'zustand';
import { createDemoProject, createEmptyProject } from '../model/defaults';
import type { Project } from '../model/types';
import { MAX_HISTORY, makeCommit, redoState, undoState, type HistoryState } from './history';
import { parseProject, serializeProject } from './serialize';
import { assetsSlice, type AssetsSlice } from './slices/assets';
import { channelsSlice, type ChannelsSlice } from './slices/channels';
import { mixerSlice, type MixerSlice } from './slices/mixer';
import { patternsSlice, type PatternsSlice } from './slices/patterns';
import { playlistSlice, type PlaylistSlice } from './slices/playlist';
import { projectSlice, type ProjectSlice } from './slices/project';

export interface HistoryActions {
  undo: () => void;
  redo: () => void;
  /** Replaces the project and clears undo history. Accepts a Project or JSON text. */
  loadProject: (project: Project | string) => void;
  newProject: (demo?: boolean) => void;
  /**
   * Runs several actions as one undo step (beat generator, AI tool calls). Synchronous only: an async
   * fn would swallow user edits made while it waits, so a returned promise is rejected and rolled back.
   * If fn throws, the project and history are restored to the state before the batch. Nested batches
   * join the outer one.
   */
  batch: <T>(label: string, fn: () => T) => T;
}

export type StudioActions = ProjectSlice & ChannelsSlice & PatternsSlice & PlaylistSlice & MixerSlice & AssetsSlice & HistoryActions;
export type StudioState = HistoryState & StudioActions & {
  /** Counts loadProject/newProject calls, so callers can tell a project switch from an edit (also for the same id). */
  loadSeq: number;
};

/**
 * The project store. `project` is immutable (immer); every edit goes through an action and becomes
 * one undo step. Actions never touch the DOM or audio, so the AI assistant can call them as tools:
 * `useStudio.getState().addChannel({ instrumentId: 'piano' })`.
 */
export const useStudio = create<StudioState>()((set, get) => {
  const commit = makeCommit<StudioState>(set, get);
  let batchDepth = 0;
  return {
    project: createDemoProject(),
    past: [],
    future: [],
    lastLabel: null,
    lastAt: 0,
    loadSeq: 0,
    ...projectSlice(commit),
    ...channelsSlice(commit, get),
    ...patternsSlice(commit, get),
    ...playlistSlice(commit, get),
    ...mixerSlice(commit, get),
    ...assetsSlice(commit),
    undo: () => { const s = undoState(get()); if (s) set(s); },
    redo: () => { const s = redoState(get()); if (s) set(s); },
    loadProject: (p) => set({ project: parseProject(p), past: [], future: [], lastLabel: null, lastAt: 0, loadSeq: get().loadSeq + 1 }),
    newProject: (demo = false) => set({ project: demo ? createDemoProject() : createEmptyProject(), past: [], future: [], lastLabel: null, lastAt: 0, loadSeq: get().loadSeq + 1 }),
    batch: <T>(label: string, fn: () => T): T => {
      const { project: start, past, future, lastLabel, lastAt, loadSeq } = get();
      const nested = batchDepth > 0;
      batchDepth++;
      try {
        const result = fn();
        if (result && typeof (result as { then?: unknown }).then === 'function') {
          // The promise can't be stopped: its synchronous part is undone, later edits become ordinary undo steps.
          (result as unknown as Promise<unknown>).catch(() => {});
          throw new Error(`batch("${label}") braucht eine synchrone Funktion`);
        }
        if (!nested && get().loadSeq === loadSeq && get().project !== start) {
          set({ past: [...past, start].slice(-MAX_HISTORY), future: [], lastLabel: `batch:${label}:${Date.now()}`, lastAt: Date.now() });
        }
        return result;
      } catch (e) {
        // A project loaded inside fn is never rolled back to the old one.
        if (get().loadSeq === loadSeq) {
          if (nested) set({ project: start });
          else set({ project: start, past, future, lastLabel, lastAt });
        }
        throw e;
      } finally {
        batchDepth--;
      }
    },
  };
});

export const getProject = () => useStudio.getState().project;
export const studioActions = (): StudioActions => useStudio.getState();
export { serializeProject, parseProject };
