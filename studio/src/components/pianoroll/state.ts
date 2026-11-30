// Mutable view state of the piano roll. Lives in a ref, so pointer moves redraw the canvas without React renders.
import { PPQ, type Note } from '@/lib/model/types';
import { snapMidiToScale, stampChord, type NoteLike } from '@/lib/music';

export type Tool = 'draw' | 'paint' | 'select' | 'delete' | 'mute' | 'slice';
export type LaneMode = 'velocity' | 'pan' | 'off';

export const KEYS_W = 64;
export const RULER_H = 20;
export const LANE_H = 96;

export interface Ghost { start: number; length: number; row: number; color?: string }

/** Note as drawn: a stored note, or a preview of a gesture (`hot` = highlighted like a selection). */
export type DNote = NoteLike & { id: string; hot?: boolean };

export interface MoveDrag {
  kind: 'move';
  orig: DNote[];
  anchor: DNote;
  downTick: number;
  downRow: number;
  dt: number;
  drow: number;
  minStart: number;
  rowMin: number;
  rowMax: number;
  /** Shift+drag copies the notes. */
  clone: boolean;
  /** A note (or chord) placed by this gesture, added on release. */
  create: boolean;
  chord?: { root: number; chordId: string };
}

export interface ResizeDrag { kind: 'resize'; orig: Note[]; anchor: Note; downTick: number; dlen: number; minLen: number }

export type Drag =
  | MoveDrag
  | ResizeDrag
  | { kind: 'paint'; added: DNote[]; t0: number; lastK: number }
  | { kind: 'rect'; t0: number; r0: number; t1: number; r1: number; base: string[] }
  | { kind: 'erase'; ids: Set<string> }
  | { kind: 'mute'; ids: Set<string> }
  | { kind: 'slice'; tick: number; r0: number; r1: number }
  | { kind: 'lane'; values: Map<string, number>; lastX: number; lastY: number }
  | { kind: 'pan'; x: number; y: number; sx: number; sy: number };

export interface RollState {
  pid: string | null;
  cid: string | null;
  notes: Note[];
  ghosts: Ghost[];
  /** Sung syllable per note id (vocal guide channel). */
  labels: Map<string, string> | null;
  color: string;
  pads: { id: string; label: string }[] | null;
  defaultPad: string | undefined;
  range: [number, number] | null;
  patternLen: number;
  bar: number;
  beat: number;

  tool: Tool;
  snap: number;
  slideMode: boolean;
  showGhosts: boolean;
  scaleRoot: number;
  scaleId: string;
  snapScale: boolean;
  chordId: string;
  inversion: number;
  laneMode: LaneMode;

  ppt: number;
  rowH: number;
  rowHf: number;
  sx: number;
  sy: number;
  w: number;
  h: number;
  dpr: number;

  sel: Set<string>;
  drag: Drag | null;
  playTick: number | null;
  pasteTick: number;
  flashRow: number;
  lastLen: number;
  lastVel: number;
  needCenter: boolean;
  /** Scroll the selection into view on the next paint (selection set from outside, e.g. by the AI). */
  reveal: boolean;
  fitted: boolean;
  padView: boolean;
}

export function initialState(): RollState {
  return {
    pid: null, cid: null, notes: [], ghosts: [], labels: null, color: '#f59e0b', pads: null, defaultPad: undefined, range: null,
    patternLen: PPQ * 4, bar: PPQ * 4, beat: PPQ,
    tool: 'draw', snap: PPQ / 4, slideMode: false, showGhosts: true, scaleRoot: 0, scaleId: '', snapScale: false,
    chordId: '', inversion: 0, laneMode: 'velocity',
    ppt: 0.5, rowH: 14, rowHf: 14, sx: 0, sy: 0, w: 0, h: 0, dpr: 1,
    sel: new Set(), drag: null, playTick: null, pasteTick: 0, flashRow: -1, lastLen: PPQ / 4, lastVel: 0.8,
    needCenter: true, reveal: false, fitted: false, padView: false,
  };
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// Small windows keep most of the height for the note grid.
export const laneHeight = (s: RollState) =>
  (s.laneMode === 'off' ? 0 : Math.round(clamp((s.h - RULER_H) * 0.25, 48, LANE_H)));
export const gridH = (s: RollState) => Math.max(0, s.h - RULER_H - laneHeight(s));
export const gridW = (s: RollState) => Math.max(0, s.w - KEYS_W);
export const rowCount = (s: RollState) => (s.pads ? s.pads.length : 128);
export const tickToX = (s: RollState, t: number) => KEYS_W + t * s.ppt - s.sx;
export const xToTick = (s: RollState, x: number) => (x - KEYS_W + s.sx) / s.ppt;
export const rowToY = (s: RollState, r: number) => RULER_H + r * s.rowH - s.sy;
export const yToRow = (s: RollState, y: number) => Math.floor((y - RULER_H + s.sy) / s.rowH);
export const clampRow = (s: RollState, r: number) => clamp(r, 0, rowCount(s) - 1);

export function padIndex(s: RollState, pad: string | undefined): number {
  if (!s.pads) return -1;
  const i = s.pads.findIndex((p) => p.id === (pad ?? s.defaultPad));
  return i < 0 ? 0 : i;
}

export const rowOf = (s: RollState, n: { midi: number; pad?: string }) => (s.pads ? padIndex(s, n.pad) : 127 - n.midi);

export type Region = 'keys' | 'ruler' | 'grid' | 'lane' | 'none';

export function regionAt(s: RollState, x: number, y: number): Region {
  if (y >= RULER_H + gridH(s)) return x >= KEYS_W ? 'lane' : 'none';
  if (y < RULER_H) return x >= KEYS_W ? 'ruler' : 'none';
  return x < KEYS_W ? 'keys' : 'grid';
}

export function hitNote(s: RollState, x: number, y: number): { note: Note; edge: boolean } | null {
  const row = yToRow(s, y);
  for (let i = s.notes.length - 1; i >= 0; i--) {
    const n = s.notes[i];
    if (rowOf(s, n) !== row) continue;
    const x0 = tickToX(s, n.start);
    const x1 = Math.max(x0 + 3, tickToX(s, n.start + n.length));
    if (x < x0 || x > x1) continue;
    const edgeW = Math.min(6, Math.max(2, (x1 - x0) * 0.3));
    return { note: n, edge: x >= x1 - edgeW };
  }
  return null;
}

export function notesEnd(s: RollState): number {
  let end = s.patternLen;
  for (const n of s.notes) end = Math.max(end, n.start + n.length);
  return end;
}

export function clampView(s: RollState) {
  s.sy = clamp(s.sy, 0, Math.max(0, rowCount(s) * s.rowH - gridH(s)));
  s.sx = clamp(s.sx, 0, Math.max(0, (notesEnd(s) + 4 * s.bar) * s.ppt - gridW(s)));
}

/** Scrolls to the notes, or to C4 (melodic) / the first pad. The first call also fits the pattern into the width. */
export function centerView(s: RollState) {
  const gw = gridW(s), gh = gridH(s);
  if (!s.fitted && gw > 0) {
    s.ppt = clamp(gw / Math.max(s.bar, Math.min(notesEnd(s), s.bar * 8)), 0.08, 2);
    s.fitted = true;
  }
  if (s.notes.length) {
    let r0 = Infinity, r1 = -Infinity, t0 = Infinity;
    for (const n of s.notes) {
      const r = rowOf(s, n);
      r0 = Math.min(r0, r);
      r1 = Math.max(r1, r);
      t0 = Math.min(t0, n.start);
    }
    s.sy = ((r0 + r1 + 1) / 2) * s.rowH - gh / 2;
    s.sx = Math.floor(t0 / s.bar) * s.bar * s.ppt;
  } else {
    s.sy = s.pads ? 0 : (127 - 60 + 0.5) * s.rowH - gh / 2;
    s.sx = 0;
  }
}

/** Scrolls so the selected notes are visible; centers them on an axis where they are not. */
export function revealSelection(s: RollState) {
  const gw = gridW(s), gh = gridH(s);
  if (!s.sel.size || gw <= 0 || gh <= 0) return;
  let r0 = Infinity, r1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (const n of s.notes) {
    if (!s.sel.has(n.id)) continue;
    const r = rowOf(s, n);
    r0 = Math.min(r0, r);
    r1 = Math.max(r1, r + 1);
    t0 = Math.min(t0, n.start);
    t1 = Math.max(t1, n.start + n.length);
  }
  if (r0 === Infinity) return;
  const y0 = r0 * s.rowH, y1 = r1 * s.rowH;
  if (y0 < s.sy || y1 > s.sy + gh) s.sy = y1 - y0 > gh ? y0 : (y0 + y1) / 2 - gh / 2;
  const x0 = t0 * s.ppt, x1 = t1 * s.ppt;
  if (x0 < s.sx || x1 > s.sx + gw) s.sx = x1 - x0 > gw ? Math.floor(t0 / s.bar) * s.bar * s.ppt : Math.max(0, (x0 + x1) / 2 - gw / 2);
}

export function zoomX(s: RollState, factor: number, x: number) {
  const px = clamp(x, KEYS_W, Math.max(KEYS_W, s.w)) - KEYS_W;
  const t = (px + s.sx) / s.ppt;
  s.ppt = clamp(s.ppt * factor, 0.03, 6);
  s.sx = t * s.ppt - px;
}

export function setRowHeight(s: RollState, h: number, y: number) {
  const py = clamp(y, RULER_H, RULER_H + gridH(s)) - RULER_H;
  const pos = (py + s.sy) / s.rowH;
  s.rowHf = clamp(h, 6, 40);
  s.rowH = Math.round(s.rowHf);
  s.sy = pos * s.rowH - py;
}

export function chordRoot(s: RollState, d: MoveDrag): number {
  let root = clamp(d.chord!.root - d.drow, 0, 127);
  if (s.snapScale && s.scaleId) root = snapMidiToScale(root, s.scaleRoot, s.scaleId);
  return root;
}

/** Notes of a move gesture at their current preview position. */
export function movedNotes(s: RollState, d: MoveDrag): DNote[] {
  if (d.chord) {
    return stampChord(chordRoot(s, d), d.chord.chordId, {
      start: d.anchor.start + d.dt, length: d.anchor.length, velocity: d.anchor.velocity, inversion: s.inversion,
    }).map((n, i) => ({ ...n, id: `new:${i}`, hot: true }));
  }
  return d.orig.map((n) => {
    const start = n.start + d.dt;
    const id = d.clone ? `copy:${n.id}` : n.id;
    if (s.pads) {
      const i = clamp(padIndex(s, n.pad) + d.drow, 0, s.pads.length - 1);
      return { ...n, id, start, pad: s.pads[i].id, hot: true };
    }
    let midi = clamp(n.midi - d.drow, 0, 127);
    if (s.snapScale && s.scaleId && d.drow !== 0) midi = clamp(snapMidiToScale(midi, s.scaleRoot, s.scaleId), 0, 127);
    return { ...n, id, start, midi, hot: true };
  });
}

export function resizedNotes(d: ResizeDrag): DNote[] {
  return d.orig.map((n) => ({ ...n, length: Math.max(Math.min(d.minLen, n.length), n.length + d.dlen), hot: true }));
}

/** Notes with the running gesture applied, for drawing. */
export function displayNotes(s: RollState): DNote[] {
  const d = s.drag;
  if (!d) return s.notes;
  switch (d.kind) {
    case 'move': {
      const moved = movedNotes(s, d);
      if (d.create || d.clone) return [...s.notes, ...moved];
      const ids = new Set(d.orig.map((n) => n.id));
      return [...s.notes.filter((n) => !ids.has(n.id)), ...moved];
    }
    case 'resize': {
      const ids = new Set(d.orig.map((n) => n.id));
      return [...s.notes.filter((n) => !ids.has(n.id)), ...resizedNotes(d)];
    }
    case 'paint': return [...s.notes, ...d.added];
    case 'erase': return s.notes.filter((n) => !d.ids.has(n.id));
    case 'mute': return s.notes.map((n) => (d.ids.has(n.id) ? { ...n, mute: !n.mute } : n));
    case 'lane': {
      const pan = s.laneMode === 'pan';
      return s.notes.map((n) => {
        const v = d.values.get(n.id);
        if (v === undefined) return n;
        return pan ? { ...n, pan: v } : { ...n, velocity: v };
      });
    }
    default: return s.notes;
  }
}

/** Lane value at y: velocity 0.01..1, pan -1 (top, left) .. 1 (bottom, right). */
export function laneValue(s: RollState, y: number): number {
  const top = RULER_H + gridH(s) + 6, bottom = s.h - 6;
  const f = clamp((bottom - y) / Math.max(1, bottom - top), 0, 1);
  if (s.laneMode === 'pan') {
    const pan = 1 - 2 * f;
    return Math.abs(pan) < 0.04 ? 0 : pan;
  }
  return Math.max(0.01, f);
}
