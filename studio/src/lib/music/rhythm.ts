// Rhythm helpers: Euclidean rhythms, genre drum rows, fills, humanize and swing. Pure, seeded.
import { GENRE_PROFILES, type LaneKey } from '../beatgen/genres';
import type { GenreId } from '../beatgen/types';
import { PPQ, TICKS_PER_STEP, type Step } from '../model/types';
import { rng } from './grid';
import type { NoteLike } from './ops';

/** Bjorklund's algorithm: k hits spread as evenly as possible over n steps (Toussaint's E(k,n)), then rotated right. */
export function bjorklund(k: number, n: number, rotation = 0): boolean[] {
  const steps = Math.max(1, Math.round(n));
  const hits = Math.max(0, Math.min(steps, Math.round(k)));
  let out: boolean[];
  if (hits === 0) out = Array(steps).fill(false);
  else if (hits === steps) out = Array(steps).fill(true);
  else {
    let a: number[][] = Array.from({ length: hits }, () => [1]);
    let b: number[][] = Array.from({ length: steps - hits }, () => [0]);
    while (b.length > 1) {
      const m = Math.min(a.length, b.length);
      const na = a.slice(0, m).map((x, i) => [...x, ...b[i]]);
      const rest = a.length > m ? a.slice(m) : b.slice(m);
      a = na;
      b = rest;
    }
    out = [...a, ...b].flat().map((x) => x === 1);
  }
  const r = ((Math.round(rotation) % steps) + steps) % steps;
  return out.map((_, i) => out[(i - r + steps) % steps]);
}

export const rhythmString = (r: boolean[]) => r.map((x) => (x ? 'x' : '.')).join('');

// ---------- genre drum rows ----------

export type DrumRole = 'kick' | 'snare' | 'clap' | 'rim' | 'ghost' | 'hat' | 'hatO' | 'ride' | 'shaker' | 'perc' | 'conga' | 'metal' | 'crash' | 'tom';

const ROLE_RE: [DrumRole, RegExp][] = [
  ['hatO', /open|hatO|hihatOpen|offen/i],
  ['kick', /kick|bd\b|bass ?drum|808 ?kick/i],
  ['snare', /snare|sd\b/i],
  ['clap', /clap/i],
  ['rim', /rim|cross/i],
  ['ghost', /ghost/i],
  ['hat', /hat|hh\b/i],
  ['ride', /ride/i],
  ['shaker', /shak|tambourine|tamb/i],
  ['crash', /crash|cymbal|becken/i],
  ['tom', /tom/i],
  ['conga', /conga|bongo|djembe/i],
  ['metal', /metal|anvil|pipe|chain/i],
  ['perc', /perc|cowbell|clave|block|timbal/i],
];

/** Drum role of a channel from its pad id and name, or null for melodic channels. */
export function drumRole(pad: string | undefined, name: string): DrumRole | null {
  for (const [role, re] of ROLE_RE) if ((pad && re.test(pad)) || re.test(name)) return role;
  return null;
}

export interface DrumRow { lane: LaneKey; name: string; steps: string; suggest: { id: string; pad?: string }[]; cut?: number }

/**
 * Drum rows of a genre from the beat generator's profiles. `variant` picks the bar template per lane
 * (wraps), `density` 0..1 decides which optional hits (o) and ghost notes (g) play; seeded and repeatable.
 * Output uses the set_steps characters: X loud, x normal, o ghost, . off.
 */
export function genreDrumRows(genre: GenreId, opts: { variant?: number; density?: number; seed?: number; bars?: number } = {}): DrumRow[] {
  const prof = GENRE_PROFILES[genre];
  if (!prof) throw new Error(`Genre "${genre}" unbekannt`);
  const { variant = 0, density = 0.5, seed = 1, bars = 1 } = opts;
  const r = rng(seed);
  const rows: DrumRow[] = [];
  for (const lane of prof.drums) {
    if (lane.minCx !== undefined && density < lane.minCx) continue;
    const tpl = lane.bars[((variant % lane.bars.length) + lane.bars.length) % lane.bars.length];
    let s = '';
    for (let b = 0; b < bars; b++) {
      const bar = tpl.length >= 32 ? tpl.slice(((b % (tpl.length / 16)) * 16), ((b % (tpl.length / 16)) * 16) + 16) : tpl.slice(0, 16);
      for (const c of bar) {
        if (c === 'X') s += 'X';
        else if (c === 'x') s += 'x';
        else if (c === 'o') s += r() < density ? 'x' : '.';
        else if (c === 'g') s += r() < density + 0.2 ? 'o' : '.';
        else s += '.';
      }
    }
    if (!s.includes('X') && !s.includes('x') && !s.includes('o')) continue;
    rows.push({ lane: lane.key, name: lane.name, steps: s, suggest: lane.src.map((x) => ({ id: x.id, ...(x.pad ? { pad: x.pad } : {}) })), ...(lane.cut ? { cut: lane.cut } : {}) });
  }
  return rows;
}

export const stepsFromString = (s: string): Partial<Step>[] => [...s].map((c) =>
  c === 'X' ? { on: true, velocity: 0.95 } : c === 'x' ? { on: true, velocity: 0.78 } : c === 'o' ? { on: true, velocity: 0.4 } : { on: false });

// ---------- fills ----------

export type FillStyle = 'snare-roll' | 'tom-run' | 'stutter' | 'drop-out' | 'ghost-build' | 'perc-break';

export interface FillRow { id: string; role: DrumRole | null; steps: Step[] }

/**
 * Writes a fill into the step rows over [from, from + len) (step indices). snare-roll: 16ths on the snare
 * with a velocity ramp, other hits except kick on the first fill step cleared; tom-run: 16ths walking down
 * the toms (snare if there are none); stutter: repeats the first 8th of the fill window on every row;
 * drop-out: clears everything (one beat of air before the next section); ghost-build: quiet ghost hits building
 * into a loud accent on the last two steps; perc-break: syncopated percussion/conga/rim break.
 */
export function applyFill(rows: FillRow[], from: number, len: number, style: FillStyle): { rows: FillRow[]; used: string } {
  const out = rows.map((r) => ({ ...r, steps: r.steps.map((s) => ({ ...s })) }));
  const inWin = (i: number) => i >= from && i < from + len;
  const off = (s: Step) => { s.on = false; };
  const ramp = (k: number) => Math.round((0.45 + 0.55 * (len > 1 ? k / (len - 1) : 1)) * 100) / 100;
  const snare = out.find((r) => r.role === 'snare') ?? out.find((r) => r.role === 'clap') ?? out.find((r) => r.role === 'rim');
  const toms = out.filter((r) => r.role === 'tom');
  const percs = out.filter((r) => r.role === 'conga' || r.role === 'perc' || r.role === 'rim' || r.role === 'metal');
  const keep = (r: FillRow) => r.role === 'kick' || r.role === 'crash';
  switch (style) {
    case 'drop-out':
      for (const r of out) r.steps.forEach((s, i) => { if (inWin(i)) off(s); });
      return { rows: out, used: 'drop-out' };
    case 'stutter': {
      const cell = Math.min(2, len);
      for (const r of out) {
        const src = r.steps.slice(from, from + cell).map((s) => ({ ...s }));
        r.steps.forEach((s, i) => { if (inWin(i)) Object.assign(s, src[(i - from) % cell]); });
      }
      return { rows: out, used: 'stutter' };
    }
    case 'ghost-build': {
      if (!snare) return { rows: out, used: 'keine Snare, Clap oder Rim gefunden' };
      for (const r of out) if (!keep(r) && r !== snare) r.steps.forEach((s, i) => { if (inWin(i)) off(s); });
      for (let k = 0; k < len; k++) {
        const tail = k >= len - 2;
        const v = tail ? (k === len - 1 ? 0.96 : 0.82) : Math.round((0.22 + 0.25 * (k / Math.max(1, len - 2))) * 100) / 100;
        snare.steps[from + k] = { ...snare.steps[from + k], on: true, velocity: v };
      }
      return { rows: out, used: 'ghost-build' };
    }
    case 'perc-break': {
      const target = percs.length ? percs : toms.length ? toms : snare ? [snare] : [];
      if (!target.length) return { rows: out, used: 'keine Percussion, Toms oder Snare gefunden' };
      for (const r of out) if (!target.includes(r)) r.steps.forEach((s, i) => { if (inWin(i)) off(s); });
      const syncPattern = [true, false, true, true, false, true, true, true];
      for (let k = 0; k < len; k++) {
        const on = syncPattern[k % syncPattern.length];
        const ch = target[k % target.length];
        ch.steps[from + k] = { ...ch.steps[from + k], on, velocity: on ? ramp(k) : 0 };
      }
      return { rows: out, used: percs.length ? 'perc-break' : 'perc-break (Fallback)' };
    }
    case 'tom-run':
      if (toms.length) {
        for (const r of out) if (!keep(r)) r.steps.forEach((s, i) => { if (inWin(i)) off(s); });
        // Toms named high/mid/low: walk from high to low.
        const order = [...toms].sort((a, b) => tomHeight(b.id) - tomHeight(a.id));
        for (let k = 0; k < len; k++) {
          const t = order[Math.min(order.length - 1, Math.floor((k / len) * order.length))];
          t.steps[from + k] = { ...t.steps[from + k], on: true, velocity: ramp(k) };
        }
        return { rows: out, used: 'tom-run' };
      }
    // falls through: no toms, so a snare roll
    case 'snare-roll':
      if (!snare) return { rows: out, used: 'keine Snare, Clap oder Rim gefunden' };
      for (const r of out) if (!keep(r) && r !== snare) r.steps.forEach((s, i) => { if (inWin(i) && r.role !== 'hat') off(s); });
      for (let k = 0; k < len; k++) snare.steps[from + k] = { ...snare.steps[from + k], on: true, velocity: ramp(k) };
      return { rows: out, used: style === 'tom-run' ? 'snare-roll (keine Toms)' : 'snare-roll' };
  }
}

const tomHeight = (s: string) => (/high|hi\b|tomHigh|tom-high/i.test(s) ? 3 : /mid/i.test(s) ? 2 : /low|floor/i.test(s) ? 1 : 2);

// ---------- humanize and swing ----------

export interface HumanizeOptions {
  seed: number;
  /** ± velocity change, 0..0.5. */
  velocityRange: number;
  /** ± timing jitter in ticks. 0 keeps the grid. */
  timingTicks: number;
  /** Kick and snare: timing stays on the grid, only velocity moves. */
  protectTiming?: boolean;
  /** Pattern end: shifted notes stay inside and are shortened so they don't end past it. */
  endTick?: number;
  /** Bar length: a note on a bar downbeat is only ever pushed late, never before the barline. */
  barTicks?: number;
}

/** Velocity and small timing variation. Beats keep a slight accent so the groove keeps its shape. */
export function humanizeNotes(notes: NoteLike[], o: HumanizeOptions): NoteLike[] {
  const r = rng(o.seed);
  const bi = () => r() * 2 - 1;
  return [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi).map((n) => {
    const onBeat = n.start % PPQ === 0;
    const vel = n.velocity + bi() * o.velocityRange + (onBeat ? 0.02 : -0.01);
    let shift = o.protectTiming ? 0 : Math.round(bi() * o.timingTicks);
    if (o.barTicks && n.start % o.barTicks === 0) shift = Math.max(0, shift);
    let start = Math.max(0, n.start + shift);
    if (o.endTick !== undefined && n.start < o.endTick) start = Math.min(start, o.endTick - 1);
    const wasInside = o.endTick !== undefined && n.start + n.length <= o.endTick;
    const length = wasInside ? Math.max(1, Math.min(n.length, o.endTick! - start)) : n.length;
    return { ...n, velocity: Math.round(Math.max(0.05, Math.min(1, vel)) * 100) / 100, start, length };
  });
}

export function humanizeSteps(steps: Step[], seed: number, velocityRange: number): Step[] {
  const r = rng(seed);
  return steps.map((s, i) => {
    const d = (r() * 2 - 1) * velocityRange;
    if (!s.on) return s;
    const onBeat = i % 4 === 0;
    return { ...s, velocity: Math.round(Math.max(0.05, Math.min(1, s.velocity + d + (onBeat ? 0.02 : -0.01))) * 100) / 100 };
  });
}

/** Milliseconds to ticks at a tempo. */
export const msToTicks = (ms: number, bpm: number) => (ms / 1000) * (bpm / 60) * PPQ;

/**
 * MPC swing: the second note of every pair of `grid` ticks moves to `percent` % of the pair
 * (50 straight, 66 triplet feel). Notes within 3 ticks of an off position count as on it.
 */
export function swingNotes(notes: NoteLike[], percent: number, grid = TICKS_PER_STEP): NoteLike[] {
  const p = Math.max(50, Math.min(75, percent));
  const delay = Math.round(2 * grid * (p / 100) - grid);
  return notes.map((n) => {
    const pos = n.start / grid;
    const idx = Math.round(pos);
    if (Math.abs(pos - idx) * grid > 3 || idx % 2 === 0) return n;
    return { ...n, start: idx * grid + delay, length: Math.max(1, n.length - Math.max(0, delay - (n.start - idx * grid))) };
  });
}

/** MPC swing percent -> project swing 0..1 (the transport delays every second 16th by up to half a step). */
export const swingPercentToProject = (percent: number) => Math.max(0, Math.min(1, (percent - 50) / 25));
export const projectSwingToPercent = (swing: number) => Math.round(50 + swing * 25);
