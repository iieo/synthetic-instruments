import { createPlaylistTrack, newId } from '../../model/defaults';
import { splitClipsByChannel as split, type SplitReport } from '../../model/split';
import type { AudioClip, AutomationClip, AutomationPoint, Clip, Id, ParamPath, PatternClip, PlaylistTrack, Project } from '../../model/types';
import type { Commit, GetFn } from '../history';
import type { StudioState } from '../index';

type Placeable<T extends Clip> = Omit<T, 'id' | 'offset'> & { offset?: number };
export type ClipInput = Placeable<PatternClip> | Placeable<AudioClip> | Placeable<AutomationClip>;

export interface PlaylistSlice {
  addPlaylistTrack: (name?: string) => Id;
  updatePlaylistTrack: (id: Id, patch: Partial<Omit<PlaylistTrack, 'id'>>) => void;
  removePlaylistTrack: (id: Id) => void;
  /** Places a clip in the playlist. Returns the clip id. */
  placeClip: (clip: ClipInput) => Id;
  updateClip: (id: Id, patch: Partial<Omit<Clip, 'id' | 'kind'>>) => void;
  moveClip: (id: Id, start: number, trackId?: Id) => void;
  removeClip: (id: Id) => void;
  /** Patches several clips in one undo step (multi-select drags). */
  updateClips: (patches: (Partial<Omit<Clip, 'id' | 'kind'>> & { id: Id })[]) => void;
  removeClips: (ids: Id[]) => void;
  /** Copies clips, shifted by `offset` ticks (default: right after the selection). Returns the new ids. */
  duplicateClips: (ids: Id[], offset?: number) => Id[];
  moveTrack: (id: Id, toIndex: number) => void;
  /** Creates an automation lane for `target` and places its clip. Default points: flat line at `value`. */
  addAutomationClip: (input: {
    target: ParamPath; trackId: Id; start: number; length: number; name?: string;
    points?: AutomationPoint[]; value?: number;
  }) => { automationId: Id; clipId: Id };
  /** One playlist track per instrument (src/lib/model/split.ts), for the given pattern clips or all of them. */
  splitClipsByChannel: (clipIds?: Id[]) => SplitReport;
}

export const playlistSlice = (commit: Commit, get: GetFn<StudioState>): PlaylistSlice => ({
  addPlaylistTrack: (name) => {
    const t = createPlaylistTrack(get().project.playlist.tracks.length);
    if (name) t.name = name;
    commit(`addPlaylistTrack:${t.id}`, (p) => { p.playlist.tracks.push(t); });
    return t.id;
  },
  updatePlaylistTrack: (id, patch) => commit(`updatePlaylistTrack:${id}:${Object.keys(patch).sort().join(',')}`, (p) => {
    const t = p.playlist.tracks.find((x) => x.id === id);
    if (t) Object.assign(t, patch);
  }),
  removePlaylistTrack: (id) => commit(`removePlaylistTrack:${id}`, (p) => {
    if (p.playlist.tracks.length <= 1) return;
    p.playlist.tracks = p.playlist.tracks.filter((t) => t.id !== id);
    p.playlist.clips = p.playlist.clips.filter((c) => c.trackId !== id);
    const liveAuto = new Set(p.playlist.clips.filter((c) => c.kind === 'automation').map((c) => c.automationId));
    p.automations = p.automations.filter((a) => liveAuto.has(a.id));
  }),
  placeClip: (clip) => {
    const id = newId('clip');
    commit(`placeClip:${id}`, (p) => {
      if (!p.playlist.tracks.some((t) => t.id === clip.trackId)) return;
      p.playlist.clips.push({ offset: 0, ...clip, id, start: Math.max(0, Math.round(clip.start)), length: Math.max(1, Math.round(clip.length)) } as Clip);
    });
    return id;
  },
  updateClip: (id, patch) => commit(`updateClip:${id}:${Object.keys(patch).sort().join(',')}`, (p) => {
    const c = p.playlist.clips.find((x) => x.id === id);
    if (c) Object.assign(c, patch);
  }),
  moveClip: (id, start, trackId) => commit(`moveClip:${id}`, (p) => {
    const c = p.playlist.clips.find((x) => x.id === id);
    if (!c) return;
    c.start = Math.max(0, Math.round(start));
    if (trackId && p.playlist.tracks.some((t) => t.id === trackId)) c.trackId = trackId;
  }),
  removeClip: (id) => commit(`removeClip:${id}`, (p) => {
    p.playlist.clips = p.playlist.clips.filter((c) => c.id !== id);
  }),
  updateClips: (patches) => commit(`updateClips:${patches.map((x) => x.id).join(',')}:${Date.now()}`, (p) => {
    const trackIds = new Set(p.playlist.tracks.map((t) => t.id));
    for (const patch of patches) {
      const c = p.playlist.clips.find((x) => x.id === patch.id);
      if (!c) continue;
      const { id: _id, ...rest } = patch;
      if (rest.trackId && !trackIds.has(rest.trackId)) delete rest.trackId;
      Object.assign(c, rest);
      c.start = Math.max(0, Math.round(c.start));
      c.length = Math.max(1, Math.round(c.length));
      c.offset = Math.max(0, Math.round(c.offset));
    }
  }),
  removeClips: (ids) => commit(`removeClips:${ids.join(',')}`, (p) => {
    const rm = new Set(ids);
    p.playlist.clips = p.playlist.clips.filter((c) => !rm.has(c.id));
  }),
  duplicateClips: (ids, offset) => {
    const src = get().project.playlist.clips.filter((c) => ids.includes(c.id));
    if (!src.length) return [];
    const shift = offset ?? Math.max(...src.map((c) => c.start + c.length)) - Math.min(...src.map((c) => c.start));
    const copies = src.map((c) => ({ ...structuredClone(c), id: newId('clip'), start: Math.max(0, Math.round(c.start + shift)) }));
    commit(`duplicateClips:${copies[0].id}`, (p) => { p.playlist.clips.push(...copies); });
    return copies.map((c) => c.id);
  },
  moveTrack: (id, toIndex) => commit(`moveTrack:${id}`, (p) => {
    const i = p.playlist.tracks.findIndex((t) => t.id === id);
    if (i < 0) return;
    const [t] = p.playlist.tracks.splice(i, 1);
    p.playlist.tracks.splice(Math.max(0, Math.min(p.playlist.tracks.length, toIndex)), 0, t);
  }),
  addAutomationClip: ({ target, trackId, start, length, name, points, value = 0.8 }) => {
    const automationId = newId('auto');
    const clipId = newId('clip');
    const len = Math.max(1, Math.round(length));
    commit(`addAutomationClip:${clipId}`, (p) => {
      if (!p.playlist.tracks.some((t) => t.id === trackId)) return;
      p.automations.push({
        id: automationId, name: name ?? target, target,
        points: points ?? [{ tick: 0, value }, { tick: len, value }],
      });
      p.playlist.clips.push({ id: clipId, kind: 'automation', automationId, trackId, start: Math.max(0, Math.round(start)), length: len, offset: 0 });
    });
    return { automationId, clipId };
  },
  splitClipsByChannel: (clipIds) => {
    let report: SplitReport = { clips: [], sources: 0, newPatterns: 0, newTracks: 0 };
    commit(`splitClipsByChannel:${Date.now()}`, (p) => { report = split(p as Project, clipIds); });
    return report;
  },
});
