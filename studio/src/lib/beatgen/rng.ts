// Deterministic randomness for the beat generator. Same seed, same beat, also in Node.

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32-bit seed from a base seed and a label ("drums", "melody:2" …). */
export function deriveSeed(seed: number, label: string): number {
  let h = (seed >>> 0) ^ 0x9e3779b9;
  for (let i = 0; i < label.length; i++) {
    h = Math.imul(h ^ label.charCodeAt(i), 0x85ebca6b);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export const rngFor = (seed: number, label: string): Rng => mulberry32(deriveSeed(seed, label));

export const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
export const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length) % list.length];
export const chance = (rng: Rng, p: number) => rng() < p;

export function pickWeighted<T>(rng: Rng, list: readonly T[], weight: (x: T) => number): T {
  const total = list.reduce((s, x) => s + Math.max(0, weight(x)), 0);
  if (total <= 0) return list[0];
  let r = rng() * total;
  for (const x of list) {
    r -= Math.max(0, weight(x));
    if (r < 0) return x;
  }
  return list[list.length - 1];
}

/** A fresh random seed for the UI dice (not used inside generateBeat). */
export const randomSeed = () => Math.floor(Math.random() * 0x7fffffff);
