import type { Clip, Id, Project } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import type { ClipInput } from '@/lib/store/slices/playlist';

/** Clip clipboard of the playlist: starts relative to the earliest clip, tracks relative to the topmost one. */
interface Entry { clip: Clip; dt: number; dTrack: number }

let entries: Entry[] = [];
let origin = { start: 0, track: 0, span: 0 };

export function copyClips(project: Project, ids: Iterable<Id>): number {
  const set = new Set(ids);
  const idx = new Map(project.playlist.tracks.map((t, i) => [t.id, i]));
  const clips = project.playlist.clips.filter((c) => set.has(c.id) && idx.has(c.trackId));
  if (!clips.length) return 0;
  const start = Math.min(...clips.map((c) => c.start));
  const track = Math.min(...clips.map((c) => idx.get(c.trackId)!));
  const end = Math.max(...clips.map((c) => c.start + c.length));
  entries = clips.map((c) => ({ clip: structuredClone(c), dt: c.start - start, dTrack: idx.get(c.trackId)! - track }));
  origin = { start, track, span: end - start };
  return entries.length;
}

export const hasClipboard = () => entries.length > 0;
/** Where the copied clips came from: earliest start, topmost track index and length of the whole block. */
export const clipboardOrigin = () => origin;

const exists = (p: Project, c: Clip) =>
  c.kind === 'pattern' ? p.patterns.some((x) => x.id === c.patternId)
    : c.kind === 'audio' ? !!p.audioAssets[c.assetId]
      : p.automations.some((a) => a.id === c.automationId);

/** Pastes at tick `at` with the topmost clip on track index `topTrack`; missing tracks are added. One undo step. */
export function pasteClips(at: number, topTrack: number): Id[] {
  if (!entries.length) return [];
  const st = useStudio.getState();
  return st.batch('pasteClips', () => {
    const ids: Id[] = [];
    for (const e of entries) {
      if (!exists(useStudio.getState().project, e.clip)) continue;
      const ti = Math.max(0, topTrack) + e.dTrack;
      while (useStudio.getState().project.playlist.tracks.length <= ti) st.addPlaylistTrack();
      const trackId = useStudio.getState().project.playlist.tracks[ti].id;
      const { id: _id, ...rest } = e.clip;
      ids.push(st.placeClip({ ...rest, trackId, start: Math.max(0, at) + e.dt } as ClipInput));
    }
    return ids;
  });
}
