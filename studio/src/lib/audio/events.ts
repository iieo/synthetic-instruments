import { patternLengthTicks, songLengthTicks } from '../model/time';
import { TICKS_PER_STEP, type AutomationLane, type Channel, type Id, type ParamPath, type Pattern, type Project } from '../model/types';
import type { RenderRequest } from '../render/RenderService';
import { getInstrument } from '../engine/manifest';

/** One note to play. `tick` is on the timeline being played (pattern loop or song). */
export interface NoteEvent {
  kind: 'note';
  channelId: Id;
  patternId: Id;
  tick: number;
  /** Swing offset in ticks, already included in `tick`. */
  swing: number;
  lengthTicks: number;
  midi: number;
  pad?: string;
  velocity: number;
  pan: number;
  /** Fine pitch in cents. */
  fine?: number;
  /** From the step sequencer: plays like a FL step (no note-off), whatever its length. */
  fromStep?: boolean;
  /**
   * Slide notes that bend this note, in ticks relative to the note start; `semis` is the target pitch
   * relative to `midi`. `lengthTicks` already reaches the end of the last glide.
   */
  glides?: NoteGlide[];
}

export interface NoteGlide {
  at: number;
  length: number;
  semis: number;
}

export interface AudioEvent {
  kind: 'audio';
  clipId: Id;
  assetId: Id;
  mixerTrack: Id;
  tick: number;
  /** Ticks into the asset where playback starts. */
  offsetTicks: number;
  lengthTicks: number;
  gain: number;
}

export interface AutomationSpan {
  lane: AutomationLane;
  /** Timeline tick where the lane's tick 0 sits. */
  origin: number;
  /** Timeline tick where the clip starts. */
  start: number;
  from: number;
  to: number;
}

export type PlayEvent = NoteEvent | AudioEvent;

export type PlayMode = 'pattern' | 'song';

/** Swing delays every odd 16th by up to half a step. */
export function swingOffset(localTick: number, swing: number): number {
  if (!swing) return 0;
  const inPair = localTick % (2 * TICKS_PER_STEP);
  return inPair === TICKS_PER_STEP ? swing * TICKS_PER_STEP * 0.5 : 0;
}

/** Notes of one pattern with local ticks in [from, to). Steps and piano roll notes are merged. */
export type LocalNote = Omit<NoteEvent, 'tick' | 'swing'> & { local: number };

export function patternNotes(project: Project, pattern: Pattern, from: number, to: number): LocalNote[] {
  const out: LocalNote[] = [];
  for (const ch of project.channels) {
    const d = pattern.data[ch.id];
    if (!d) continue;
    d.steps.forEach((s, i) => {
      const local = i * TICKS_PER_STEP;
      if (!s.on || local < from || local >= to) return;
      out.push({
        kind: 'note', channelId: ch.id, patternId: pattern.id, local, lengthTicks: TICKS_PER_STEP,
        midi: s.midi ?? ch.rootMidi, pad: ch.pad, velocity: s.velocity, pan: s.pan ?? 0,
        ...(s.fine ? { fine: s.fine } : null), fromStep: true,
      });
    });
    if (!d.notes.length) continue;
    const pads = !!getInstrument(ch.instrumentId)?.pads?.length;
    const slides = pads ? [] : d.notes.filter((n) => n.slide && !n.mute);
    for (const n of d.notes) {
      if (n.mute || (n.slide && !pads) || n.start < from || n.start >= to) continue;
      const end = n.start + n.length;
      const glides = slides
        .filter((s) => s.start >= n.start && s.start < end)
        .sort((a, b) => a.start - b.start)
        .map((s) => ({ at: s.start - n.start, length: Math.max(1, s.length), semis: s.midi - n.midi }));
      const reach = glides.reduce((m, g) => Math.max(m, g.at + g.length), n.length);
      out.push({
        kind: 'note', channelId: ch.id, patternId: pattern.id, local: n.start, lengthTicks: reach,
        midi: n.midi, pad: n.pad ?? ch.pad, velocity: n.velocity, pan: n.pan,
        ...(n.fine ? { fine: n.fine } : null), ...(glides.length ? { glides } : null),
      });
    }
  }
  return out;
}

/** Effective swing of a channel: global swing times the channel's share (FL: only if both > 0). */
export const channelSwing = (project: Project, ch: Channel | undefined): number =>
  project.swing * Math.max(0, Math.min(1, ch?.swing ?? 1));

/**
 * Events with timeline tick in [from, to).
 * Pattern mode: the pattern's own timeline (callers wrap the loop). Song mode: playlist clips;
 * a pattern clip longer than its pattern repeats the pattern.
 * Audio clips are returned at their start. With `resume` (playback starts or jumps to `from`), clips
 * that already run at `from` are returned too, starting at `from` with the offset into the clip.
 */
export function collectEvents(project: Project, mode: PlayMode, patternId: Id | null, from: number, to: number, resume = false): PlayEvent[] {
  const events: PlayEvent[] = [];
  const swingOf = new Map(project.channels.map((c) => [c.id, channelSwing(project, c)]));
  if (mode === 'pattern') {
    const pat = project.patterns.find((p) => p.id === patternId) ?? project.patterns[0];
    for (const n of patternNotes(project, pat, from, to)) {
      const { local, ...rest } = n;
      const sw = swingOffset(local, swingOf.get(rest.channelId) ?? 0);
      events.push({ ...rest, tick: local + sw, swing: sw });
    }
    return events;
  }
  const muted = new Set(project.playlist.tracks.filter((t) => t.mute).map((t) => t.id));
  for (const clip of project.playlist.clips) {
    if (clip.mute || muted.has(clip.trackId)) continue;
    const cs = clip.start, ce = clip.start + clip.length;
    if (ce <= from || cs >= to) continue;
    if (clip.kind === 'pattern') {
      const pat = project.patterns.find((p) => p.id === clip.patternId);
      if (!pat) continue;
      const len = patternLengthTicks(pat, project.timeSig);
      const a = Math.max(from, cs), b = Math.min(to, ce);
      // Clip-local ticks [a - cs + offset, b - cs + offset), split at pattern repeats.
      let la = a - cs + clip.offset;
      const lb = b - cs + clip.offset;
      while (la < lb) {
        const rep = Math.floor(la / len);
        const segEnd = Math.min(lb, (rep + 1) * len);
        for (const n of patternNotes(project, pat, la - rep * len, segEnd - rep * len)) {
          const { local, ...rest } = n;
          const sw = swingOffset(local, swingOf.get(rest.channelId) ?? 0);
          events.push({ ...rest, tick: cs - clip.offset + rep * len + local + sw, swing: sw });
        }
        la = segEnd;
      }
    } else if (clip.kind === 'audio') {
      if (cs < from && !resume) continue; // started before this window; scheduled when its start was in range
      const skip = Math.max(0, from - cs);
      events.push({
        kind: 'audio', clipId: clip.id, assetId: clip.assetId, mixerTrack: clip.mixerTrack,
        tick: cs + skip, offsetTicks: clip.offset + skip, lengthTicks: clip.length - skip, gain: clip.gain,
      });
    }
  }
  return events;
}

/** Automation lanes active in [from, to) in song mode. */
export function collectAutomation(project: Project, from: number, to: number): AutomationSpan[] {
  const muted = new Set(project.playlist.tracks.filter((t) => t.mute).map((t) => t.id));
  const out: AutomationSpan[] = [];
  for (const clip of project.playlist.clips) {
    if (clip.kind !== 'automation' || clip.mute || muted.has(clip.trackId)) continue;
    const lane = project.automations.find((a) => a.id === clip.automationId);
    if (!lane || clip.start + clip.length <= from || clip.start >= to) continue;
    out.push({ lane, origin: clip.start - clip.offset, start: clip.start, from: Math.max(from, clip.start), to: Math.min(to, clip.start + clip.length) });
  }
  return out;
}

/** Grid of automation samples in ticks (1/4 step). */
export const AUTOMATION_STEP = TICKS_PER_STEP / 4;

/**
 * Automation samples for song ticks [from, to), shared by live playback and export: one sample per
 * AUTOMATION_STEP plus every lane point, in time order per lane. `ramp` means: ramp linearly from the
 * previous sample to `value` at `tick`; false means jump there (clip start, after a hold point, or
 * at `from` when `fresh`, i.e. nothing was scheduled right before).
 */
export function scheduleAutomation(
  project: Project, from: number, to: number, fresh: boolean,
  emit: (target: ParamPath, value: number, tick: number, ramp: boolean) => void,
) {
  for (const span of collectAutomation(project, from, to)) {
    const pts = span.lane.points;
    if (!pts.length) continue;
    const ticks = new Set<number>([span.from]);
    for (let t = Math.ceil(span.from / AUTOMATION_STEP) * AUTOMATION_STEP; t < span.to; t += AUTOMATION_STEP) ticks.add(t);
    for (const p of pts) { const t = span.origin + p.tick; if (t >= span.from && t < span.to) ticks.add(t); }
    for (const t of [...ticks].sort((x, y) => x - y)) {
      const local = t - span.origin;
      const v = automationValue(span.lane, local);
      if (v === null) continue;
      const jump = (t === span.from && (fresh || t > from || t === span.start)) || enteredFromHold(span.lane, local);
      emit(span.lane.target, v, t, !jump);
    }
  }
}

/** True if the lane segment that ends at or runs through `tick` holds its value (a step, not a ramp). */
function enteredFromHold(lane: AutomationLane, tick: number): boolean {
  const pts = lane.points;
  for (let i = 0; i < pts.length - 1; i++) {
    if (tick > pts[i].tick && tick <= pts[i + 1].tick) return pts[i].curve === 'hold' || pts[i + 1].tick === pts[i].tick;
  }
  return false;
}

/** Value of a lane at a lane-local tick (linear or hold between points). */
export function automationValue(lane: AutomationLane, tick: number): number | null {
  const pts = lane.points;
  if (!pts.length) return null;
  if (tick <= pts[0].tick) return pts[0].value;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (tick < b.tick) {
      if (a.curve === 'hold' || b.tick === a.tick) return a.value;
      return a.value + ((tick - a.tick) / (b.tick - a.tick)) * (b.value - a.value);
    }
  }
  return pts[pts.length - 1].value;
}

/** Loop range of the play mode. */
export function loopRange(project: Project, mode: PlayMode, patternId: Id | null): [number, number] {
  if (mode === 'pattern') {
    const pat = project.patterns.find((p) => p.id === patternId) ?? project.patterns[0];
    return [0, patternLengthTicks(pat, project.timeSig)];
  }
  return [0, songLengthTicks(project)];
}

/** Render request for a note event. `secondsPerTick` sets the note length for instruments that use it. */
export function noteRequest(ch: Channel, ev: Pick<NoteEvent, 'midi' | 'pad' | 'velocity' | 'lengthTicks'>, bpm: number, secondsPerTick: number): RenderRequest {
  const inst = getInstrument(ch.instrumentId);
  return {
    instrumentId: ch.instrumentId,
    midi: inst?.pads?.length ? undefined : ev.midi,
    pad: inst?.pads?.length ? (ev.pad ?? ch.pad) : undefined,
    velocity: ev.velocity,
    duration: ev.lengthTicks * secondsPerTick,
    bpm,
    options: ch.options,
    seed: ch.seed,
  };
}
