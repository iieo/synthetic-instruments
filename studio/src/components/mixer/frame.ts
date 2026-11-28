import { useEffect, useRef } from 'react';
import { getEngine } from '@/lib/audio/engine';
import type { Id } from '@/lib/model/types';

// One requestAnimationFrame loop for every meter and live view of the mixer. Callbacks draw straight
// into canvas or DOM; nothing here goes through React state. The loop only runs while something is
// registered (the mixer window is mounted) and the page is visible.

type FrameFn = (now: number) => void;
const callbacks = new Set<FrameFn>();
let raf = 0;

function loop(now: number) {
  for (const fn of callbacks) {
    try { fn(now); } catch (e) { console.error(e); }
  }
  raf = callbacks.size && !document.hidden ? requestAnimationFrame(loop) : 0;
}

function kick() {
  if (!raf && callbacks.size && !document.hidden) raf = requestAnimationFrame(loop);
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', kick);

export function addFrameCallback(fn: FrameFn): () => void {
  callbacks.add(fn);
  kick();
  return () => {
    callbacks.delete(fn);
    if (!callbacks.size && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
}

/** Runs `fn` every frame while the component is mounted. The latest `fn` is always used. */
export function useFrame(fn: FrameFn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => addFrameCallback((t) => ref.current(t)), []);
}

// ---------- theme tokens for canvas drawing ----------

let tokenCache: { at: number; values: Map<string, string> } | null = null;

/** Resolved value of a CSS custom property on :root (e.g. '--chart-1'), cached for a second. */
export function themeColor(name: string, fallback = '#888'): string {
  if (typeof document === 'undefined') return fallback;
  const now = performance.now();
  if (!tokenCache || now - tokenCache.at > 1000) tokenCache = { at: now, values: new Map() };
  let v = tokenCache.values.get(name);
  if (v === undefined) {
    v = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
    tokenCache.values.set(name, v);
  }
  return v;
}

/** Band/series colours from the chart tokens, in order. */
export const chartColor = (i: number) => themeColor(`--chart-${(i % 5) + 1}`);

// ---------- level helpers ----------

export const MIN_DB = -60;
export const MAX_DB = 6;

export const gainToDb = (g: number) => (g > 0 ? 20 * Math.log10(g) : -Infinity);
export const dbToGain = (db: number) => Math.pow(10, db / 20);

export function formatDb(g: number, digits = 1): string {
  const db = gainToDb(g);
  if (!Number.isFinite(db) || db < -99) return '-∞';
  return `${db > 0 ? '+' : ''}${db.toFixed(digits)}`;
}

/** Meter position 0..1 for a dBFS value. */
export const dbToMeter = (db: number) => Math.max(0, Math.min(1, (db - MIN_DB) / (MAX_DB - MIN_DB)));

const scratch = new Float32Array(2048);

function peakOf(a: AnalyserNode): number {
  const n = Math.min(a.fftSize, scratch.length);
  const buf = scratch.subarray(0, n);
  a.getFloatTimeDomainData(buf);
  let p = 0;
  for (let i = 0; i < n; i++) { const v = Math.abs(buf[i]); if (v > p) p = v; }
  return p;
}

/** Ballistics per meter: fast attack, 24 dB/s fall, 1.5 s peak hold, latched clip. */
export class MeterState {
  level = [MIN_DB, MIN_DB];
  hold = [MIN_DB, MIN_DB];
  holdAt = [0, 0];
  clip = false;
  private last = 0;

  update(trackId: Id, now: number): boolean {
    const pair = getEngine().mixer.meterStereo(trackId);
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    let changed = false;
    for (let c = 0; c < 2; c++) {
      const peak = pair ? peakOf(pair[c]) : 0;
      if (peak >= 1) this.clip = true;
      const db = gainToDb(peak);
      const next = Math.max(db, this.level[c] - 24 * dt, MIN_DB);
      if (next !== this.level[c]) { this.level[c] = next; changed = true; }
      if (next >= this.hold[c] || now - this.holdAt[c] > 1500) {
        this.hold[c] = next;
        this.holdAt[c] = now;
        changed = true;
      }
    }
    return changed;
  }
}
