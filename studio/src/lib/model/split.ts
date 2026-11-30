import { produce } from 'immer';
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
export function splitClipsByChannel(p: Project, clipIds?: Id[], onlyChannels?: Set<Id>): SplitReport {
  const report: SplitReport = { clips: [], sources: 0, newPatterns: 0, newTracks: 0 };
  const wanted = clipIds ? new Set(clipIds) : null;
  const sources = p.playlist.clips.filter((c): c is PatternClip => c.kind === 'pattern' && (!wanted || wanted.has(c.id)));
  const work = sources.flatMap((clip) => {
    const pat = p.patterns.find((x) => x.id === clip.patternId);
    const channels = pat ? p.channels.filter((ch) => hasContent(pat.data[ch.id]) && (!onlyChannels || onlyChannels.has(ch.id))) : [];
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
    const sub: Pattern = {
      id: newId('pat'), name: splitPatternName(pat.name, ch.name), color: ch.color, stepCount: pat.stepCount, data: { [ch.id]: data },
      splitOf: { pattern: pat.id, channel: ch.id },
    };
    // Notes of other channels may make the original longer; the copy keeps that length so repeats stay in time.
    const len = patternLengthTicks(pat, p.timeSig);
    if (patternLengthTicks(sub, p.timeSig) < len) {
      sub.stepCount = Math.ceil(len / TICKS_PER_STEP);
      while (data.steps.length < sub.stepCount) data.steps.push(emptyStep());
    }
    const sig = signature(sub, ch.id);
    const same = p.patterns.find((x) => x.name.startsWith(sub.name) && signature(x, ch.id) === sig && patternLengthTicks(x, p.timeSig) === len);
    let id: Id;
    if (same) {
      id = same.id;
      same.splitOf ??= { pattern: pat.id, channel: ch.id };
    } else {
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

const cloneData = (d: PatternChannelData, steps: number): PatternChannelData => {
  const out = { steps: d.steps.slice(0, steps).map((x) => ({ ...x })), notes: d.notes.map((n) => ({ ...n })) };
  while (out.steps.length < steps) out.steps.push(emptyStep());
  return out;
};

/** The split copies of `sourceId`, optionally only those of one channel. */
export const splitCopiesOf = (p: Project, sourceId: Id, channelId?: Id) =>
  p.patterns.filter((x) => x.splitOf?.pattern === sourceId && (!channelId || x.splitOf.channel === channelId));

/**
 * Keeps split copies and their source pattern in sync after an edit (`prev` -> `next`). When a source
 * pattern changed, its channel data goes into the copies of that channel; when only a copy changed, its data
 * goes back into the source and the sibling copies. A channel that gets content in a source whose copies are
 * in the playlist gets its own copy and clips at the same places, so edits to "Chorus" always reach the song.
 * Copies keep the source's length, so repeats stay in time. Returns `next` unchanged when nothing applies.
 */
export function syncSplitCopies(prev: Project, next: Project): Project {
  if (prev.patterns === next.patterns) return next;
  if (!next.patterns.some((x) => x.splitOf)) return next;
  const before = new Map(prev.patterns.map((x) => [x.id, x]));
  const byId = new Map(next.patterns.map((x) => [x.id, x]));
  const jobs = new Map<string, { src: Id; ch: Id; from: Id }>();
  const touched = new Set<Id>();
  const fresh = new Map<Id, Id[]>();
  const sources = new Set(next.patterns.flatMap((x) => (x.splitOf && byId.has(x.splitOf.pattern) ? [x.splitOf.pattern] : [])));
  for (const srcId of sources) {
    const src = byId.get(srcId)!;
    const old = before.get(srcId);
    const copies = splitCopiesOf(next, srcId);
    if (old && old !== src) {
      touched.add(srcId);
      const have = new Set(copies.map((c) => c.splitOf!.channel));
      for (const ch of have) if (old.data[ch] !== src.data[ch]) jobs.set(`${srcId}:${ch}`, { src: srcId, ch, from: srcId });
      const added = Object.keys(src.data).filter((ch) => !have.has(ch) && hasContent(src.data[ch]) && !hasContent(old.data[ch]) && next.channels.some((c) => c.id === ch));
      if (added.length) fresh.set(srcId, added);
    }
    for (const c of copies) {
      const ch = c.splitOf!.channel;
      const oldC = before.get(c.id);
      if (jobs.has(`${srcId}:${ch}`) || !oldC || oldC === c || oldC.data[ch] === c.data[ch]) continue;
      jobs.set(`${srcId}:${ch}`, { src: srcId, ch, from: c.id });
      touched.add(srcId);
    }
  }
  if (!jobs.size && !touched.size) return next;
  return produce(next, (d) => {
    const pat = (id: Id) => d.patterns.find((x) => x.id === id)!;
    for (const { src: srcId, ch, from } of jobs.values()) {
      const src = pat(srcId);
      const win = byId.get(from)!.data[ch];
      if (from !== srcId) {
        const winSteps = byId.get(from)!.stepCount;
        const oldWinSteps = before.get(from)?.stepCount;
        if (oldWinSteps !== undefined && winSteps !== oldWinSteps && winSteps > src.stepCount) {
          src.stepCount = winSteps;
          for (const k of Object.keys(src.data)) while (src.data[k].steps.length < winSteps) src.data[k].steps.push(emptyStep());
        }
        if (win) src.data[ch] = cloneData(win, src.stepCount);
        else delete src.data[ch];
      }
      for (const c of d.patterns) {
        if (c.splitOf?.pattern !== srcId || c.splitOf.channel !== ch || c.id === from) continue;
        const targetSteps = Math.max(src.stepCount, c.stepCount);
        if (win) c.data[ch] = cloneData(win, targetSteps);
        else delete c.data[ch];
      }
    }
    for (const srcId of touched) {
      const src = pat(srcId);
      const len = patternLengthTicks(src as Pattern, d.timeSig);
      for (const c of d.patterns) {
        if (c.splitOf?.pattern !== srcId) continue;
        c.stepCount = src.stepCount;
        if (patternLengthTicks(c as Pattern, d.timeSig) < len) c.stepCount = Math.ceil(len / TICKS_PER_STEP);
        for (const k of Object.keys(c.data)) {
          const steps = c.data[k].steps;
          while (steps.length < c.stepCount) steps.push(emptyStep());
          steps.length = c.stepCount;
        }
      }
    }
    for (const [srcId, channels] of fresh) addCopyClips(d as Project, srcId, channels);
  });
}

/** Clips for channels new in a split source: same places as the clips of its existing copies. */
function addCopyClips(p: Project, srcId: Id, channels: Id[]) {
  const copyIds = new Set(splitCopiesOf(p, srcId).map((x) => x.id));
  const slots = new Map<string, PatternClip>();
  for (const c of p.playlist.clips) {
    if (c.kind !== 'pattern' || !copyIds.has(c.patternId)) continue;
    const key = `${c.start}:${c.length}:${c.offset}`;
    const known = slots.get(key);
    if (!known) slots.set(key, c);
    else if (known.mute && !c.mute) slots.set(key, c);
  }
  if (!slots.size) return;
  // A temporary source clip per place, split like arrange does; clips for channels that already have copies are dropped.
  const temp = [...slots.values()].map((c): PatternClip => ({
    id: newId('clip'), kind: 'pattern', patternId: srcId, trackId: c.trackId, start: c.start, length: c.length, offset: c.offset, ...(c.mute ? { mute: true } : null),
  }));
  const knownPatterns = new Set(p.patterns.map((x) => x.id));
  p.playlist.clips.push(...temp);
  const keep = new Set(channels);
  const report = splitClipsByChannel(p, temp.map((c) => c.id), keep);
  const drop = new Set(report.clips.filter((c) => !keep.has(c.channelId)).map((c) => c.clipId));
  p.playlist.clips = p.playlist.clips.filter((c) => !drop.has(c.id));
  const used = new Set(p.playlist.clips.flatMap((c) => (c.kind === 'pattern' ? [c.patternId] : [])));
  p.patterns = p.patterns.filter((x) => knownPatterns.has(x.id) || used.has(x.id));
}
