import { patternLengthTicks } from '@/lib/model/time';
import { TICKS_PER_STEP, type Channel, type Pattern, type TimeSignature } from '@/lib/model/types';

export interface PatternPreview {
  /** Pattern length in ticks (one repetition). */
  length: number;
  /** Number of rows, one per channel with content. */
  rows: number;
  /** Flat [start, length, row] triples in pattern ticks. */
  events: Float32Array;
}

interface Entry { channels: Channel[]; ts: TimeSignature; preview: PatternPreview }

// Patterns are immutable (immer), so the pattern object is a valid cache key.
const cache = new WeakMap<Pattern, Entry>();

export function patternPreview(pattern: Pattern, channels: Channel[], ts: TimeSignature): PatternPreview {
  const hit = cache.get(pattern);
  if (hit && hit.channels === channels && hit.ts === ts) return hit.preview;
  const out: number[] & { rows?: number } = [];
  let rows = 0;
  for (const ch of channels) {
    const d = pattern.data[ch.id];
    if (!d) continue;
    const before = out.length;
    const n = Math.min(d.steps.length, pattern.stepCount);
    for (let i = 0; i < n; i++) if (d.steps[i].on) out.push(i * TICKS_PER_STEP, TICKS_PER_STEP, rows);
    for (const note of d.notes) if (!note.mute) out.push(note.start, note.length, rows);
    if (out.length > before) rows++;
  }
  if (rows === 1) pitchRows(pattern, channels, out);
  const preview = { length: patternLengthTicks(pattern, ts), rows: rows === 1 ? out.rows ?? 1 : rows, events: Float32Array.from(out) };
  cache.set(pattern, { channels, ts, preview });
  return preview;
}

/**
 * A clip of a single channel (one per instrument after a split) shows its melody: the row of every event
 * becomes its pitch, highest on top. Rewrites the row of each [start, length, row] triple in place.
 */
function pitchRows(pattern: Pattern, channels: Channel[], out: number[] & { rows?: number }) {
  const ch = channels.find((c) => {
    const d = pattern.data[c.id];
    return !!d && (d.notes.some((n) => !n.mute) || d.steps.slice(0, pattern.stepCount).some((st) => st.on));
  });
  const d = ch && pattern.data[ch.id];
  if (!ch || !d) return;
  const pitches: number[] = [];
  const n = Math.min(d.steps.length, pattern.stepCount);
  for (let i = 0; i < n; i++) if (d.steps[i].on) pitches.push(d.steps[i].midi ?? ch.rootMidi);
  for (const note of d.notes) if (!note.mute) pitches.push(note.midi);
  if (pitches.length !== out.length / 3) return;
  const hi = Math.max(...pitches), lo = Math.min(...pitches);
  if (hi === lo) return;
  for (let i = 0; i < pitches.length; i++) out[i * 3 + 2] = hi - pitches[i];
  out.rows = hi - lo + 1;
}
