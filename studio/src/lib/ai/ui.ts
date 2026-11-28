import { create } from 'zustand';
import type { Id } from '../model/types';

/** What an AI request is about. Sent to the agent as hidden context next to the user's text. */
export type AiScope =
  | { kind: 'project' }
  | { kind: 'pattern'; patternId: Id }
  | { kind: 'channel'; channelId: Id; patternId?: Id }
  | { kind: 'notes'; patternId: Id; channelId: Id; noteIds: Id[] }
  | { kind: 'track'; trackId: Id }
  | { kind: 'clips'; clipIds: Id[] };

export interface InlinePromptState {
  scope: AiScope;
  /** Viewport position of the popover. */
  x: number;
  y: number;
  /** Short label of what is selected, e.g. "12 Noten · Bass". */
  label?: string;
}

/** AI surface state (not part of the project, not undoable). */
interface AiUi {
  sidebarOpen: boolean;
  commandOpen: boolean;
  inline: InlinePromptState | null;
  /** Request made while no API key was set. The settings show it and send it once a key is saved. */
  pendingAsk: { text: string; scope?: AiScope } | null;
  setPendingAsk: (p: { text: string; scope?: AiScope } | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setCommandOpen: (open: boolean) => void;
  openInline: (state: InlinePromptState) => void;
  closeInline: () => void;
}

export const useAiUi = create<AiUi>()((set) => ({
  sidebarOpen: true,
  commandOpen: false,
  inline: null,
  pendingAsk: null,
  setPendingAsk: (pendingAsk) => set({ pendingAsk }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setCommandOpen: (open) => set({ commandOpen: open }),
  openInline: (inline) => set({ inline }),
  closeInline: () => set({ inline: null }),
}));
