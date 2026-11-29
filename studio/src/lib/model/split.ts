import { createPlaylistTrack, emptyStep, newId } from './defaults';
import { patternLengthTicks } from './time';
import { TICKS_PER_STEP, type Channel, type Id, type Pattern, type PatternChannelData, type PatternClip, type PlaylistTrack, type Project } from './types';

/** One clip the split produced (or moved). */
export interface SplitClip {
  clipId: Id;
  sourceClipId: Id;
  patternId: Id;
  channelId: Id;
  trackId: Id;
}

export interface SplitReport {
  clips: SplitClip[];
  /** Source clips that were replaced or moved. */
  sources: number;
  newPatterns: number;
  newTracks: number;
}

const hasContent = (d: PatternChannelData | undefined) => !!d && (d.notes.length > 0 || d.steps.some((s) => s.on));

/** Content of one channel without note ids, to recognise a per-channel pattern from an earlier split. */
const signature = (pat: Pattern, channelId: Id) => JSON.stringify([
  pat.stepCount,
  Object.keys(pat.data).filter((k) => hasContent(pat.data[k])),
  pat.data[channelId]?.steps,
  pat.data[channelId]?.notes.map(({ id: _id, ...n }) => n),
]);

export const splitPatternName = (patternName: string, channelName: string) => `${patternName} · ${channelName}`;

/**
 * Puts every instrument of the given pattern clips (all pattern clips by default) on its own playlist
 * track, named and colored like the channel. A clip of a pattern with several channels becomes one clip
 * per channel, each playing a pattern "<Pattern> · <Channel>" with only that channel (reused when an
 * identical one exists), at the same position, length, offset and mute. Single-channel clips just move.
 * Mutates `p` (a plain project or an immer draft); playback stays the same.
 */
export function splitClipsByChannel(p: Project, clipIds?: Id[]): SplitReport {
  const report: SplitReport = { clips: [], sources: 0, newPatterns: 0, newTracks: 0 };
  const wanted = clipIds ? new Set(clipIds) : null;
  const sources = p.playlist.clips.filter((c): c is PatternClip => c.kind === 'pattern' && (!wanted || wanted.has(c.id)));
  const work = sources.flatMap((clip) => {
    const pat = p.patterns.find((x) => x.id === clip.patternId);
    const channels = pat ? p.channels.filter((ch) => hasContent(pat.data[ch.id])) : [];
    return pat && channels.length ? [{ clip, pat, channels }] : [];
  });
  if (!work.length) return report;

  const moving = new Set(work.map((w) => w.clip.id));
  const busy = new Set(p.playlist.clips.filter((c) => !moving.has(c.id)).map((c) => c.trackId));
  const trackOf = new Map<Id, PlaylistTrack>();
  const taken = new Set<Id>();
  const norm = (s: string) => s.trim().toLowerCase();

  const channelTrack = (ch: Channel): PlaylistTrack => {
    const known = trackOf.get(ch.id);
    if (known) return known;
    let t = p.playlist.tracks.find((x) => !taken.has(x.id) && !x.mute && norm(x.name) === norm(ch.name));
    if (!t) {
      // Empty default tracks ("Spur 3") are reused top-down before new ones are added.
      t = p.playlist.tracks.find((x) => !taken.has(x.id) && !x.mute && !busy.has(x.id) && /^Spur \d+$/.test(x.name));
      if (t) Object.assign(t, { name: ch.name, color: ch.color });
      else {
        t = { ...createPlaylistTrack(p.playlist.tracks.length), name: ch.name, color: ch.color };
        p.playlist.tracks.push(t);
        report.newTracks++;
      }
    }
    taken.add(t.id);
    trackOf.set(ch.id, t);
    return t;
  };

  const subOf = new Map<string, Id>();
  const subPattern = (pat: Pattern, ch: Channel): Id => {
    const key = `${pat.id}:${ch.id}`;
    const known = subOf.get(key);
    if (known) return known;
    // Plain copies, not structuredClone: `pat` may be an immer draft.
    const src = pat.data[ch.id];
    const data: PatternChannelData = { steps: src.steps.map((x) => ({ ...x })), notes: src.notes.map((n) => ({ ...n, id: newId('n') })) };
    const sub: Pattern = { id: newId('pat'), name: splitPatternName(pat.name, ch.name), color: ch.color, stepCount: pat.stepCount, data: { [ch.id]: data } };
    // Notes of other channels may make the original longer; the copy keeps that length so repeats stay in time.
    const len = patternLengthTicks(pat, p.timeSig);
    if (patternLengthTicks(sub, p.timeSig) < len) {
      sub.stepCount = Math.ceil(len / TICKS_PER_STEP);
      while (data.steps.length < sub.stepCount) data.steps.push(emptyStep());
    }
    const sig = signature(sub, ch.id);
    const same = p.patterns.find((x) => x.name.startsWith(sub.name) && signature(x, ch.id) === sig && patternLengthTicks(x, p.timeSig) === len);
    let id: Id;
    if (same) id = same.id;
    else {
      const names = new Set(p.patterns.map((x) => x.name));
      for (let n = 2; names.has(sub.name); n++) sub.name = `${splitPatternName(pat.name, ch.name)} ${n}`;
      p.patterns.push(sub);
      report.newPatterns++;
      id = sub.id;
    }
    subOf.set(key, id);
    return id;
  };

  const used = new Set(work.flatMap((w) => w.channels.map((ch) => ch.id)));
  for (const ch of p.channels) if (used.has(ch.id)) channelTrack(ch);

  const mutedTracks = new Set(p.playlist.tracks.filter((t) => t.mute).map((t) => t.id));
  const replaced = new Set<Id>();
  const added: PatternClip[] = [];
  for (const { clip, pat, channels } of work) {
    const mute = !!clip.mute || mutedTracks.has(clip.trackId);
    // A pattern that only holds this one channel needs no copy: the clip just moves.
    if (channels.length === 1 && Object.keys(pat.data).every((k) => k === channels[0].id || !hasContent(pat.data[k]))) {
      const live = p.playlist.clips.find((c) => c.id === clip.id) as PatternClip;
      live.trackId = channelTrack(channels[0]).id;
      if (mute) live.mute = true;
      report.clips.push({ clipId: clip.id, sourceClipId: clip.id, patternId: pat.id, channelId: channels[0].id, trackId: live.trackId });
      continue;
    }
    replaced.add(clip.id);
    for (const ch of channels) {
      const track = channelTrack(ch);
      const patternId = subPattern(pat, ch);
      const c: PatternClip = {
        id: newId('clip'), kind: 'pattern', patternId, trackId: track.id,
        start: clip.start, length: clip.length, offset: clip.offset, ...(mute ? { mute: true } : null),
      };
      added.push(c);
      report.clips.push({ clipId: c.id, sourceClipId: clip.id, patternId, channelId: ch.id, trackId: track.id });
    }
  }
  if (replaced.size) p.playlist.clips = [...p.playlist.clips.filter((c) => !replaced.has(c.id)), ...added];
  report.sources = work.length;
  return report;
}
