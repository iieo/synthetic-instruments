import { toast } from 'sonner';
import { getEngine } from '@/lib/audio/engine';
import { useTransport } from '@/lib/audio/Transport';
import { patternLengthTicks, ticksPerBar } from '@/lib/model/time';
import { TICKS_PER_STEP, type Clip, type Id } from '@/lib/model/types';
import { floorTick, gridTicks } from '@/lib/music/grid';
import { useStudio } from '@/lib/store';
import { useSession } from '@/lib/store/session';
import { useWindows } from '../shell/windows';
import { clipboardOrigin, copyClips, hasClipboard, pasteClips } from './clipboard';
import { useRollContext } from '../pianoroll/context';
import { usePlaylistView } from './view';

/** Editing commands of the playlist, shared by the keyboard handler and the context menus. */

const project = () => useStudio.getState().project;
const view = () => usePlaylistView.getState();

export function selectedClips(): Clip[] {
  const sel = view().selection;
  return project().playlist.clips.filter((c) => sel.has(c.id));
}

const trackIdx = () => new Map(project().playlist.tracks.map((t, i) => [t.id, i]));

/** One grid step in ticks (one step with the grid off). */
export const gridStep = () => gridTicks(view().snapId) || TICKS_PER_STEP;
export const barTicks = () => ticksPerBar(project().timeSig);

export function selectAll() {
  view().select(project().playlist.clips.map((c) => c.id));
}

export function deleteSelection(): boolean {
  const ids = [...view().selection];
  if (!ids.length) return false;
  useStudio.getState().removeClips(ids);
  view().select([]);
  return true;
}

export function copySelection(): boolean {
  return copyClips(project(), view().selection) > 0;
}

export function cutSelection(): boolean {
  return copySelection() && deleteSelection();
}

export function duplicateSelection(): boolean {
  const ids = [...view().selection];
  if (!ids.length) return false;
  view().select(useStudio.getState().duplicateClips(ids));
  return true;
}

/** Mixed selection: mute all; otherwise toggle. */
export function toggleMute(clips = selectedClips()): boolean {
  if (!clips.length) return false;
  const mute = clips.some((c) => !c.mute);
  useStudio.getState().updateClips(clips.map((c) => ({ id: c.id, mute })));
  return true;
}

/** Start and end tick of the selection. */
export function selectionRange(): [number, number] | null {
  const clips = selectedClips();
  if (!clips.length) return null;
  return [Math.min(...clips.map((c) => c.start)), Math.max(...clips.map((c) => c.start + c.length))];
}

/**
 * Where Strg/Cmd+V pastes: at the playhead in song mode (while it plays or once it left the start),
 * otherwise right after the selection or after the copied clips. The track is the topmost one of the
 * selection, otherwise the one the clips came from.
 */
function defaultPasteTarget(): { at: number; track: number } {
  const { mode, playing, position } = useTransport.getState();
  const range = selectionRange();
  const idx = trackIdx();
  const origin = clipboardOrigin();
  const sel = selectedClips();
  const track = sel.length ? Math.min(...sel.map((c) => idx.get(c.trackId) ?? 0)) : origin.track;
  let at: number;
  if (mode === 'song' && (playing || position > 0)) at = floorTick(position, gridTicks(view().snapId));
  else if (range) at = range[1];
  else at = origin.start + origin.span;
  return { at, track };
}

export function paste(at?: number, track?: number): boolean {
  if (!hasClipboard()) return false;
  const def = at === undefined || track === undefined ? defaultPasteTarget() : null;
  const ids = pasteClips(at ?? def!.at, track ?? def!.track);
  if (ids.length) view().select(ids);
  return ids.length > 0;
}

export function shiftSelection(ticks: number): boolean {
  const clips = selectedClips();
  if (!clips.length) return false;
  const dt = Math.max(ticks, -Math.min(...clips.map((c) => c.start)));
  if (dt) useStudio.getState().updateClips(clips.map((c) => ({ id: c.id, start: c.start + dt })));
  return true;
}

/** Moves the selection `d` tracks down (negative: up); without a selection the selected track changes. */
export function moveTracks(d: number) {
  const tracks = project().playlist.tracks;
  if (!tracks.length) return;
  const idx = trackIdx();
  const clips = selectedClips();
  if (!clips.length) {
    const cur = view().selTrackId ? idx.get(view().selTrackId!) ?? -1 : -1;
    const next = Math.max(0, Math.min(tracks.length - 1, cur < 0 ? 0 : cur + d));
    view().set({ selTrackId: tracks[next].id });
    return;
  }
  const tis = clips.map((c) => idx.get(c.trackId) ?? 0);
  const dd = Math.max(-Math.min(...tis), Math.min(tracks.length - 1 - Math.max(...tis), d));
  if (!dd) return;
  useStudio.getState().updateClips(clips.map((c, i) => ({ id: c.id, trackId: tracks[tis[i] + dd].id })));
  view().set({ selTrackId: tracks[Math.min(...tis) + dd].id });
}

/** The bar that contains `tick`. */
export function barAt(tick: number): [number, number] {
  const bar = barTicks();
  const a = Math.floor(Math.max(0, tick) / bar) * bar;
  return [a, a + bar];
}

export const setLoop = (range: [number, number] | null) => getEngine().transport.setLoop(range);
export const seek = (tick: number) => getEngine().transport.seek(Math.max(0, tick));

/** Places a clip of `patternId` at `start` on track index `track` (a new track below the last one). */
export function placePattern(patternId: Id, start: number, track: number) {
  const st = useStudio.getState();
  const pat = project().patterns.find((p) => p.id === patternId);
  if (!pat) return;
  st.batch('placePattern', () => {
    const tracks = useStudio.getState().project.playlist.tracks;
    const trackId = tracks[track]?.id ?? st.addPlaylistTrack();
    const id = st.placeClip({ kind: 'pattern', patternId, trackId, start: Math.max(0, start), length: patternLengthTicks(pat, project().timeSig) });
    view().set({ brush: { kind: 'pattern', patternId }, selection: new Set([id]), selTrackId: trackId });
  });
}

/**
 * The channel a pattern clip stands for: its only channel with content, else the channel named like the
 * clip's track, else the selected one if it has content, else the first with notes, else the first with steps.
 */
export function pickPatternChannel(patternId: Id, trackId?: Id): Id | null {
  const p = project();
  const pat = p.patterns.find((x) => x.id === patternId);
  if (!pat) return null;
  const notes = (cid: Id) => (pat.data[cid]?.notes.length ?? 0) > 0;
  const used = p.channels.filter((c) => notes(c.id) || pat.data[c.id]?.steps.some((s) => s.on));
  if (used.length <= 1) return used[0]?.id ?? null;
  const norm = (s: string) => s.trim().toLowerCase();
  const track = trackId ? p.playlist.tracks.find((t) => t.id === trackId) : undefined;
  const byTrack = track && used.find((c) => norm(c.name) === norm(track.name));
  if (byTrack) return byTrack.id;
  const sel = useSession.getState().selectedChannelId;
  if (sel && used.some((c) => c.id === sel)) return sel;
  return (used.find((c) => notes(c.id)) ?? used[0]).id;
}

/**
 * Opens a pattern in the Piano Roll or the Channel Rack. 'auto' (double click on a clip) picks the
 * channel the clip stands for and opens the Piano Roll if that channel has notes, else the Channel Rack.
 */
export function openPattern(patternId: Id, where: 'pianoRoll' | 'channelRack' | 'auto', from?: { clipId?: Id; trackId?: Id }) {
  const ses = useSession.getState();
  ses.setCurrentPattern(patternId);
  useRollContext.setState({ clipId: from?.clipId ?? null });
  const pat = project().patterns.find((x) => x.id === patternId);
  const hasNotes = (cid: Id | null) => !!cid && (pat?.data[cid]?.notes.length ?? 0) > 0;
  const cid = pickPatternChannel(patternId, from?.trackId);
  if (where === 'auto') {
    if (cid) ses.selectChannel(cid);
    if (hasNotes(cid)) useWindows.getState().open('pianoRoll');
    else useWindows.getState().showMain('channelRack');
    return;
  }
  if (where === 'pianoRoll') {
    if (!hasNotes(ses.selectedChannelId)) {
      const pick = hasNotes(cid) ? cid : project().channels.find((c) => hasNotes(c.id))?.id;
      if (pick) ses.selectChannel(pick);
    }
  } else if (cid) ses.selectChannel(cid);
  useWindows.getState().showMain(where);
}

/** How many clips play this pattern. */
export const patternUses = (patternId: Id) =>
  project().playlist.clips.filter((c) => c.kind === 'pattern' && c.patternId === patternId).length;

/**
 * Gives a pattern clip its own copy of the pattern. updateClip only takes the fields every clip kind has,
 * so the clip is placed again with the new pattern, in one undo step.
 */
export function makeUnique(clipId: Id) {
  const st = useStudio.getState();
  const clip = project().playlist.clips.find((c) => c.id === clipId);
  if (clip?.kind !== 'pattern') return;
  st.batch('makeClipUnique', () => {
    const patternId = st.clonePattern(clip.patternId);
    if (!patternId) return;
    st.removeClip(clip.id);
    const { id: _id, ...rest } = clip;
    const id = st.placeClip({ ...rest, patternId });
    view().set({ brush: { kind: 'pattern', patternId }, selection: new Set([id]) });
  });
}

/**
 * One track per instrument (FL "Split by channel") for the given pattern clips, all of them by default.
 * One undo step; the new clips end up selected.
 */
export function splitByInstrument(clipIds?: Id[]): boolean {
  const r = useStudio.getState().splitClipsByChannel(clipIds);
  if (!r.sources) {
    toast('Keine Pattern-Clips mit Noten oder Steps zum Aufteilen');
    return false;
  }
  view().select(r.clips.map((c) => c.clipId));
  const tracks = new Set(r.clips.map((c) => c.trackId)).size;
  toast.success(`Auf ${tracks} ${tracks === 1 ? 'Spur' : 'Spuren'} nach Instrumenten aufgeteilt`, {
    description: r.newPatterns ? `${r.newPatterns} neue Patterns, eins pro Instrument und Abschnitt` : undefined,
    action: { label: 'Rückgängig', onClick: () => useStudio.getState().undo() },
  });
  return true;
}
