// Motif development as operations instead of copy and paste. Pure.
import type { NoteLike } from './ops';
import { getScale, pitchClass } from './theory';

export type MotifOp =
  | { op: 'transpose'; semitones: number }
  | { op: 'sequence'; steps: number }
  | { op: 'invert' }
  | { op: 'retrograde' }
  | { op: 'augment'; factor?: number }
  | { op: 'diminish'; factor?: number }
  | { op: 'displace'; ticks: number };

export interface MotifKey { tonic: number; scaleId: string }

/** Moves a pitch by `steps` scale degrees in the key (chromatic notes snap to the scale first). */
export function diatonicShift(midi: number, steps: number, key: MotifKey): number {
  const sc = getScale(key.scaleId).steps;
  const pcs = sc.map((s) => pitchClass(key.tonic + s));
  let m = midi;
  let guard = 0;
  while (!pcs.includes(pitchClass(m)) && guard++ < 12) m--;
  const dir = Math.sign(steps);
  for (let k = 0; k < Math.abs(steps); k++) {
    m += dir;
    while (!pcs.includes(pitchClass(m))) m += dir;
  }
  return clampMidi(m);
}

/**
 * Applies the operations in order. Times stay relative to the motif's first note, so the caller places
 * the result where it wants. invert mirrors around the first note (diatonically when a key is given).
 */
export function transformMotif(notes: NoteLike[], ops: MotifOp[], key?: MotifKey): NoteLike[] {
  if (!notes.length) return [];
  const t0 = Math.min(...notes.map((n) => n.start));
  let cur: NoteLike[] = notes.map((n) => ({ ...n, start: n.start - t0 })).sort((a, b) => a.start - b.start || a.midi - b.midi);
  const span = () => Math.max(...cur.map((n) => n.start + n.length));
  for (const o of ops) {
    switch (o.op) {
      case 'transpose':
        cur = cur.map((n) => ({ ...n, midi: clampMidi(n.midi + Math.round(o.semitones)) }));
        break;
      case 'sequence':
        cur = cur.map((n) => ({ ...n, midi: key ? diatonicShift(n.midi, Math.round(o.steps), key) : clampMidi(n.midi + 2 * Math.round(o.steps)) }));
        break;
      case 'invert': {
        const axis = cur[0].midi;
        if (key) {
          const sc = getScale(key.scaleId).steps;
          const pcs = sc.map((s) => pitchClass(key.tonic + s));
          const degree = (m: number) => { let d = 0; let x = axis; const dir = Math.sign(m - axis); while (x !== m && Math.abs(d) < 64) { x += dir; if (pcs.includes(pitchClass(x))) d += dir; } return d; };
          cur = cur.map((n) => ({ ...n, midi: diatonicShift(axis, -degree(n.midi), key) }));
        } else {
          cur = cur.map((n) => ({ ...n, midi: clampMidi(2 * axis - n.midi) }));
        }
        break;
      }
      case 'retrograde': {
        const s = span();
        cur = cur.map((n) => ({ ...n, start: s - (n.start + n.length) })).sort((a, b) => a.start - b.start);
        break;
      }
      case 'augment': {
        const f = Math.max(1, o.factor ?? 2);
        cur = cur.map((n) => ({ ...n, start: Math.round(n.start * f), length: Math.max(1, Math.round(n.length * f)) }));
        break;
      }
      case 'diminish': {
        const f = Math.max(1, o.factor ?? 2);
        cur = cur.map((n) => ({ ...n, start: Math.round(n.start / f), length: Math.max(1, Math.round(n.length / f)) }));
        break;
      }
      case 'displace':
        cur = cur.map((n) => ({ ...n, start: Math.max(0, n.start + Math.round(o.ticks)) }));
        break;
    }
  }
  return cur.map(({ id: _id, ...n }) => n);
}

const clampMidi = (m: number) => Math.max(0, Math.min(127, m));
