import { create } from 'zustand';
import type { Id } from '@/lib/model/types';
import { useSession } from '@/lib/store/session';

export type PlaylistTool = 'draw' | 'select' | 'mute' | 'delete';

/** What a click with the draw tool paints. */
export type Brush = { kind: 'pattern'; patternId: Id } | { kind: 'audio'; assetId: Id } | null;

export const PATTERN_DRAG_TYPE = 'application/x-synth-pattern';
export const AUDIO_DRAG_TYPE = 'application/x-synth-audio';

export const ZOOM_MIN = 2;
export const ZOOM_MAX = 480;
export const ZOOM_DEFAULT = 24;
export const TRACK_H_MIN = 24;
export const TRACK_H_MAX = 140;

/** Playlist editor state. UI only, not part of the project and not undoable. */
export interface PlaylistView {
  tool: PlaylistTool;
  snapId: string;
  /** Horizontal zoom: pixels per quarter note. */
  pxPerQuarter: number;
  trackH: number;
  brush: Brush;
  selTrackId: Id | null;
  selection: ReadonlySet<Id>;
  set: (patch: Partial<Omit<PlaylistView, 'set' | 'select'>>) => void;
  select: (ids: Iterable<Id>) => void;
}

export const usePlaylistView = create<PlaylistView>()((set) => ({
  tool: 'draw',
  snapId: '1/4',
  pxPerQuarter: ZOOM_DEFAULT,
  trackH: 44,
  brush: null,
  selTrackId: null,
  selection: new Set(),
  set: (patch) => set(patch),
  select: (ids) => set({ selection: new Set(ids) }),
}));

const sameIds = (a: ReadonlySet<Id>, b: readonly Id[]) => a.size === b.length && b.every((id) => a.has(id));

// The clip selection is mirrored into useSession.clipSelection both ways, so the AI sees it and can set it.
usePlaylistView.subscribe((s, p) => {
  if (s.selection === p.selection) return;
  if (!sameIds(s.selection, useSession.getState().clipSelection)) useSession.getState().setClipSelection([...s.selection]);
});
useSession.subscribe((s, p) => {
  if (s.clipSelection === p.clipSelection) return;
  if (!sameIds(usePlaylistView.getState().selection, s.clipSelection)) usePlaylistView.getState().select(s.clipSelection);
});

export const clampZoom = (z: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
export const clampTrackH = (h: number) => Math.max(TRACK_H_MIN, Math.min(TRACK_H_MAX, Math.round(h)));

export const isTypingTarget = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
