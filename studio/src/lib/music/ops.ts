// Note editing operations: notes in, notes out. Pure, deterministic (randomness takes a seed).
// Notes that keep their `id` are edits of existing notes; notes without `id` are new.
import type { Note } from '../model/types';
import { rng, snapTick } from './grid';
import { chordNotes, snapMidiToScale } from './theory';

export type NoteLike = Omit<Note, 'id'> & { id?: string };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const byStart = (a: NoteLike, b: NoteLike) => a.start - b.start || a.midi - b.midi;
const fresh = (n: NoteLike): NoteLike => { const { id: _id, ...rest } = n; return rest; };

/** Groups notes that start within `tolerance` ticks of each other (chords). Sorted by start. */
export function groupChords<T extends NoteLike>(notes: T[], tolerance = 2): T[][] {
  const sorted = [...notes].sort(byStart);
  const out: T[][] = [];
  for (const n of sorted) {
    const g = out[out.length - 1];
    if (g && n.start - g[0].start <= tolerance) g.push(n);
    else out.push([n]);
  }
  return out;
}

export interface QuantizeOptions {
  /** Grid in ticks. */
  grid: number;
  /** 0..1, share of the distance to the grid line. Default 1. */
  strength?: number;
  /** Also quantize note ends (lengths). Default false. */
  ends?: boolean;
}

export function quantize(notes: NoteLike[], { grid, strength = 1, ends = false }: QuantizeOptions): NoteLike[] {
  if (!grid) return notes;
  const s = clamp(strength, 0, 1);
  return notes.map((n) => {
    const start = Math.max(0, Math.round(n.start + (snapTick(n.start, grid) - n.start) * s));
    let length = n.length;
    if (ends) {
      const end = n.start + n.length;
      const qEnd = Math.round(end + (snapTick(end, grid) - end) * s);
      length = Math.max(1, qEnd - start);
      if (qEnd <= start) length = Math.max(1, Math.round(grid * s + n.length * (1 - s)));
    }
    return { ...n, start, length };
  });
}

export type ArpDirection = 'up' | 'down' | 'upDown' | 'downUp' | 'random' | 'asPlayed';

export interface ArpOptions {
  /** Length of one arp step in ticks. */
  rate: number;
  direction?: ArpDirection;
  /** Octave range, 1..4. */
  octaves?: number;
  /** Note length as share of `rate`, 0.05..1. */
  gate?: number;
  /** For direction 'random'. */
  seed?: number;
}

/** FL-style arpeggiator that writes notes: every chord (notes starting together) becomes a run over its length. */
export function arpeggiate(notes: NoteLike[], { rate, direction = 'up', octaves = 1, gate = 0.9, seed = 1 }: ArpOptions): NoteLike[] {
  if (rate <= 0) return notes;
  const rand = rng(seed);
  const out: NoteLike[] = [];
  for (const chord of groupChords(notes)) {
    const start = chord[0].start;
    const end = Math.max(...chord.map((n) => n.start + n.length));
    const played = chord.map((n) => n.midi);
    const base = [...new Set(played)].sort((a, b) => a - b);
    const oct = clamp(Math.round(octaves), 1, 4);
    const asc: number[] = [];
    // Octave copies above MIDI 127 are left out, so a high chord gets a shorter run instead of invalid notes.
    for (let o = 0; o < oct; o++) for (const m of base) if (o === 0 || m + 12 * o <= 127) asc.push(m + 12 * o);
    const asPlayed: number[] = [];
    for (let o = 0; o < oct; o++) for (const m of played) if (o === 0 || m + 12 * o <= 127) asPlayed.push(m + 12 * o);
    let seq: number[];
    switch (direction) {
      case 'down': seq = [...asc].reverse(); break;
      case 'upDown': seq = asc.length > 2 ? [...asc, ...asc.slice(1, -1).reverse()] : asc; break;
      case 'downUp': { const d = [...asc].reverse(); seq = d.length > 2 ? [...d, ...d.slice(1, -1).reverse()] : d; break; }
      case 'asPlayed': seq = asPlayed; break;
      default: seq = asc;
    }
    const proto = chord[0];
    const len = Math.max(1, Math.round(rate * clamp(gate, 0.05, 1)));
    for (let t = start, i = 0; t < end; t += rate, i++) {
      const s = Math.round(t);
      if (s >= end) break;
      const midi = direction === 'random' ? asc[Math.floor(rand() * asc.length)] : seq[i % seq.length];
      const src = chord.find((n) => n.midi === midi) ?? proto;
      out.push({ ...fresh(src), start: s, length: Math.max(1, Math.min(len, end - s)), midi });
    }
  }
  return out;
}

export interface StrumOptions {
  /** Delay between two chord notes in ticks. */
  spread: number;
  /** 'up' = lowest note first (down-stroke on a guitar sounds low to high). */
  direction?: 'up' | 'down' | 'alternate';
  /** 0..1, velocity drop from the first to the last note of a chord. */
  velocityFalloff?: number;
  /** Keep note ends where they were (default) instead of shifting them with the start. */
  keepEnds?: boolean;
}

export function strum(notes: NoteLike[], { spread, direction = 'up', velocityFalloff = 0.15, keepEnds = true }: StrumOptions): NoteLike[] {
  const out: NoteLike[] = [];
  groupChords(notes).forEach((chord, ci) => {
    const dir = direction === 'alternate' ? (ci % 2 ? 'down' : 'up') : direction;
    const sorted = [...chord].sort((a, b) => (dir === 'up' ? a.midi - b.midi : b.midi - a.midi));
    sorted.forEach((n, i) => {
      const shift = Math.round(i * spread);
      const end = n.start + n.length;
      const start = Math.max(0, n.start + shift);
      const f = sorted.length > 1 ? i / (sorted.length - 1) : 0;
      out.push({
        ...n, start,
        length: keepEnds ? Math.max(1, end - start) : n.length,
        velocity: clamp(n.velocity * (1 - clamp(velocityFalloff, 0, 1) * f), 0.01, 1),
      });
    });
  });
  return out;
}

export interface FlamOptions {
  /** Grace note distance before each note, in ticks. */
  offset: number;
  /** Grace note velocity as share of the main note, 0..1. */
  velocity?: number;
  /** Number of grace notes (1 = flam, 2 = drag). */
  count?: number;
}

/** Adds grace notes before each note. Original notes keep their ids. */
export function flam(notes: NoteLike[], { offset, velocity = 0.6, count = 1 }: FlamOptions): NoteLike[] {
  const out: NoteLike[] = [...notes];
  for (const n of notes) {
    for (let k = count; k >= 1; k--) {
      const start = n.start - Math.round(offset * k);
      if (start < 0) continue;
      out.push({ ...fresh(n), start, length: Math.max(1, Math.round(offset)), velocity: clamp(n.velocity * velocity, 0.01, 1) });
    }
  }
  return out;
}

export interface ChopOptions {
  /** Piece length in ticks. */
  size: number;
  /** Piece length as share of `size`, 0.05..1. */
  gate?: number;
}

/** Cuts every note into pieces of `size` ticks. The first piece keeps the id. */
export function chop(notes: NoteLike[], { size, gate = 1 }: ChopOptions): NoteLike[] {
  if (size <= 0) return notes;
  const out: NoteLike[] = [];
  for (const n of notes) {
    const end = n.start + n.length;
    for (let t = n.start, i = 0; t < end; t += size, i++) {
      const len = Math.max(1, Math.round(Math.min(size, end - t) * clamp(gate, 0.05, 1)));
      out.push(i === 0 ? { ...n, start: Math.round(t), length: len } : { ...fresh(n), start: Math.round(t), length: len, slide: false });
    }
  }
  return out;
}

export interface RandomizeOptions {
  seed: number;
  /** Max velocity change, 0..1 (± amount). */
  velocity?: number;
  /** Max start shift in ticks (±). */
  timing?: number;
  /** Max pan change, 0..1 (±). */
  pan?: number;
  /** Max length change as share, 0..1 (±). */
  length?: number;
}

export function randomize(notes: NoteLike[], { seed, velocity = 0, timing = 0, pan = 0, length = 0 }: RandomizeOptions): NoteLike[] {
  const r = rng(seed);
  const bi = () => r() * 2 - 1;
  return [...notes].sort(byStart).map((n) => ({
    ...n,
    velocity: clamp(n.velocity + bi() * velocity, 0.01, 1),
    start: Math.max(0, Math.round(n.start + bi() * timing)),
    pan: clamp(n.pan + bi() * pan, -1, 1),
    length: Math.max(1, Math.round(n.length * (1 + bi() * length))),
  }));
}

export function transpose(notes: NoteLike[], semitones: number, lo = 0, hi = 127): NoteLike[] {
  return notes.map((n) => ({ ...n, midi: clamp(Math.round(n.midi + semitones), lo, hi) }));
}

/** Every note lasts until the next note start (FL Quick Legato). The last chord keeps its length. */
export function legato(notes: NoteLike[], gap = 0): NoteLike[] {
  const chords = groupChords(notes);
  const out: NoteLike[] = [];
  chords.forEach((chord, i) => {
    const next = chords[i + 1];
    for (const n of chord) out.push(next ? { ...n, length: Math.max(1, next[0].start - n.start - gap) } : n);
  });
  return out;
}

/** Splits notes that cross `tick` (slice tool). The left part keeps the id. */
export function sliceAt(notes: NoteLike[], tick: number): NoteLike[] {
  const out: NoteLike[] = [];
  for (const n of notes) {
    if (tick <= n.start || tick >= n.start + n.length) { out.push(n); continue; }
    out.push({ ...n, length: tick - n.start });
    out.push({ ...fresh(n), start: tick, length: n.start + n.length - tick });
  }
  return out;
}

/**
 * Copies of the notes placed right after them (FL Ctrl+B). The shift is the selection span rounded
 * up to `grid`. Returns only the new notes.
 */
export function duplicate(notes: NoteLike[], grid: number): NoteLike[] {
  if (!notes.length) return [];
  const a = Math.min(...notes.map((n) => n.start));
  const b = Math.max(...notes.map((n) => n.start + n.length));
  const span = grid > 0 ? Math.max(grid, Math.ceil((b - a) / grid) * grid) : b - a;
  return notes.map((n) => ({ ...fresh(n), start: n.start + span }));
}

/** Moves notes by ticks and semitones (copy keeps ids). */
export function shift(notes: NoteLike[], ticks: number, semitones = 0): NoteLike[] {
  return notes.map((n) => ({ ...n, start: Math.max(0, Math.round(n.start + ticks)), midi: clamp(n.midi + semitones, 0, 127) }));
}

export function snapToScale(notes: NoteLike[], root: number, scaleId: string): NoteLike[] {
  return notes.map((n) => ({ ...n, midi: snapMidiToScale(n.midi, root, scaleId) }));
}

/** Reverses the order in time (FL Flip horizontally). */
export function reverse(notes: NoteLike[]): NoteLike[] {
  if (!notes.length) return notes;
  const a = Math.min(...notes.map((n) => n.start));
  const b = Math.max(...notes.map((n) => n.start + n.length));
  return notes.map((n) => ({ ...n, start: a + b - (n.start + n.length) }));
}

/** Scales velocities so they span `min`..`max` (FL Scale levels), keeping the relative shape. */
export function scaleVelocity(notes: NoteLike[], factor: number, offset = 0): NoteLike[] {
  return notes.map((n) => ({ ...n, velocity: clamp(n.velocity * factor + offset, 0.01, 1) }));
}

export interface ChordStampOptions {
  start: number;
  length: number;
  velocity?: number;
  inversion?: number;
  topDown?: boolean;
  pan?: number;
}

/** Notes of one chord. */
export function stampChord(rootMidi: number, chordId: string, { start, length, velocity = 0.8, inversion = 0, topDown = false, pan = 0 }: ChordStampOptions): NoteLike[] {
  return chordNotes(rootMidi, chordId, inversion, topDown)
    .filter((m) => m >= 0 && m <= 127)
    .map((midi) => ({ start, length, midi, velocity, pan }));
}

/** Notes overlapping [from, to). */
export const notesInRange = <T extends NoteLike>(notes: T[], from: number, to: number) =>
  notes.filter((n) => n.start < to && n.start + n.length > from);

// ---------- serialisable operations (store action `applyNoteOp`, AI tools) ----------

export type NoteOp =
  | ({ type: 'quantize' } & QuantizeOptions)
  | ({ type: 'arpeggiate' } & ArpOptions)
  | ({ type: 'strum' } & StrumOptions)
  | ({ type: 'flam' } & FlamOptions)
  | ({ type: 'chop' } & ChopOptions)
  | ({ type: 'randomize' } & RandomizeOptions)
  | { type: 'transpose'; semitones: number }
  | { type: 'legato'; gap?: number }
  | { type: 'slice'; tick: number }
  | { type: 'shift'; ticks: number; semitones?: number }
  | { type: 'snapToScale'; root: number; scale: string }
  | { type: 'reverse' }
  | { type: 'scaleVelocity'; factor: number; offset?: number }
  | { type: 'setVelocity'; velocity: number }
  | { type: 'mute'; mute: boolean }
  | { type: 'slide'; slide: boolean };

/** Applies an operation to notes. Result: kept notes carry their id, new notes have none, missing ids were removed. */
export function applyNoteOp(notes: NoteLike[], op: NoteOp): NoteLike[] {
  switch (op.type) {
    case 'quantize': return quantize(notes, op);
    case 'arpeggiate': return arpeggiate(notes, op);
    case 'strum': return strum(notes, op);
    case 'flam': return flam(notes, op);
    case 'chop': return chop(notes, op);
    case 'randomize': return randomize(notes, op);
    case 'transpose': return transpose(notes, op.semitones);
    case 'legato': return legato(notes, op.gap);
    case 'slice': return sliceAt(notes, op.tick);
    case 'shift': return shift(notes, op.ticks, op.semitones);
    case 'snapToScale': return snapToScale(notes, op.root, op.scale);
    case 'reverse': return reverse(notes);
    case 'scaleVelocity': return scaleVelocity(notes, op.factor, op.offset);
    case 'setVelocity': return notes.map((n) => ({ ...n, velocity: clamp(op.velocity, 0.01, 1) }));
    case 'mute': return notes.map((n) => ({ ...n, mute: op.mute || undefined }));
    case 'slide': return notes.map((n) => ({ ...n, slide: op.slide || undefined }));
  }
}
