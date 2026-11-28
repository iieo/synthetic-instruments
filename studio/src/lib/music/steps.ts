// Step sequencer helpers: step arrays in, step arrays out.
import type { Step } from '../model/types';

const off = (s?: Step): Step => ({ velocity: 0.8, ...s, on: false });

/** Switches on every `every`-th step starting at `offset` (FL "Fill each 2/4/8 steps"); other steps stay as they are unless `replace`. */
export function fillSteps(steps: Step[], every: number, offset = 0, replace = true): Step[] {
  const n = Math.max(1, Math.round(every));
  return steps.map((s, i) => {
    const hit = i >= offset && (i - offset) % n === 0;
    if (hit) return { ...off(s), on: true };
    return replace ? off(s) : s;
  });
}

/** Rotates steps right (positive) or left (negative). */
export function rotateSteps(steps: Step[], by: number): Step[] {
  const len = steps.length;
  if (!len) return steps;
  const k = ((by % len) + len) % len;
  return steps.map((_, i) => steps[(i - k + len) % len]);
}

export function invertSteps(steps: Step[]): Step[] {
  return steps.map((s) => ({ ...s, on: !s.on }));
}

/** Euclidean rhythm: `hits` evenly spread over `steps.length` steps, rotated by `rotation`. */
export function euclidSteps(steps: Step[], hits: number, rotation = 0): Step[] {
  const len = steps.length;
  const k = Math.max(0, Math.min(len, Math.round(hits)));
  // Bresenham spread: step i is on where floor(i * k / len) changes.
  const on = (i: number) => k > 0 && Math.floor((i * k) / len) !== Math.floor(((i - 1) * k) / len);
  return rotateSteps(steps.map((s, i) => ({ ...off(s), on: on(i) })), rotation);
}
