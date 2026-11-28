// Snap grids in ticks (PPQ 96).
import { PPQ } from '../model/types';

export interface GridDef { id: string; name: string; ticks: number }

/** `ticks` 0 = snap off. Triplets divide the straight value by 3/2. */
export const GRIDS: GridDef[] = [
  { id: 'bar', name: 'Takt', ticks: PPQ * 4 },
  { id: '1/2', name: '1/2', ticks: PPQ * 2 },
  { id: '1/4', name: '1/4', ticks: PPQ },
  { id: '1/8', name: '1/8', ticks: PPQ / 2 },
  { id: '1/16', name: '1/16 (Step)', ticks: PPQ / 4 },
  { id: '1/32', name: '1/32', ticks: PPQ / 8 },
  { id: '1/4T', name: '1/4 Triole', ticks: (PPQ * 2) / 3 },
  { id: '1/8T', name: '1/8 Triole', ticks: PPQ / 3 },
  { id: '1/16T', name: '1/16 Triole', ticks: PPQ / 6 },
  { id: '1/32T', name: '1/32 Triole', ticks: PPQ / 12 },
  { id: 'off', name: 'Aus', ticks: 0 },
];

export const gridTicks = (id: string): number => GRIDS.find((g) => g.id === id)?.ticks ?? PPQ / 4;

/** Rounds a tick to the grid (nearest). Grid 0 returns the tick unchanged (rounded to a whole tick). */
export function snapTick(tick: number, grid: number): number {
  if (!grid) return Math.round(tick);
  return Math.round(Math.round(tick / grid) * grid);
}

/** Rounds down to the grid. */
export function floorTick(tick: number, grid: number): number {
  if (!grid) return Math.floor(tick);
  return Math.round(Math.floor(tick / grid) * grid);
}

/** Deterministic PRNG (mulberry32): same seed, same sequence. Returns floats in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
