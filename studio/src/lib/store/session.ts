import { create } from 'zustand';
import type { Id } from '../model/types';
import { useStudio } from './index';

/** Editor selection and view state. Not part of the project and not undoable. */
export interface SessionState {
  currentPatternId: Id | null;
  selectedChannelId: Id | null;
  /** Selected notes in the Piano Roll (current pattern, selected channel). */
  noteSelection: Id[];
  /** Selected clips in the Playlist. */
  clipSelection: Id[];
  setCurrentPattern: (id: Id | null) => void;
  selectChannel: (id: Id | null) => void;
  setNoteSelection: (ids: Id[]) => void;
  setClipSelection: (ids: Id[]) => void;
}

export const useSession = create<SessionState>()((set) => ({
  currentPatternId: null,
  selectedChannelId: null,
  noteSelection: [],
  clipSelection: [],
  setCurrentPattern: (id) => set({ currentPatternId: id }),
  selectChannel: (id) => set({ selectedChannelId: id }),
  setNoteSelection: (ids) => set({ noteSelection: ids }),
  setClipSelection: (ids) => set({ clipSelection: ids }),
}));

useStudio.subscribe((s, prev) => {
  if (s.loadSeq !== prev.loadSeq) {
    useSession.setState({ currentPatternId: null, selectedChannelId: null, noteSelection: [], clipSelection: [] });
  }
});

/** Current pattern id, falling back to the first pattern if the stored one is gone. */
export function resolveCurrentPatternId(): Id {
  const { patterns } = useStudio.getState().project;
  const id = useSession.getState().currentPatternId;
  return patterns.some((p) => p.id === id) ? id! : patterns[0].id;
}

export function useCurrentPatternId(): Id {
  const id = useSession((s) => s.currentPatternId);
  const patterns = useStudio((s) => s.project.patterns);
  return patterns.some((p) => p.id === id) ? id! : patterns[0].id;
}
