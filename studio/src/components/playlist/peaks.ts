/** Min/max per bin of BIN samples over all channels, computed once per buffer. */
export interface Peaks {
  bin: number;
  min: Float32Array;
  max: Float32Array;
}

const BIN = 256;
const cache = new WeakMap<AudioBuffer, Peaks>();

export function peaksOf(buffer: AudioBuffer): Peaks {
  const hit = cache.get(buffer);
  if (hit) return hit;
  const n = Math.ceil(buffer.length / BIN);
  const min = new Float32Array(n).fill(1);
  const max = new Float32Array(n).fill(-1);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let b = 0; b < n; b++) {
      let lo = min[b], hi = max[b];
      const end = Math.min(data.length, (b + 1) * BIN);
      for (let i = b * BIN; i < end; i++) {
        const v = data[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      min[b] = lo;
      max[b] = hi;
    }
  }
  const peaks = { bin: BIN, min, max };
  cache.set(buffer, peaks);
  return peaks;
}

/** Min/max of the samples [from, to). Returns null outside the buffer. */
export function peakRange(p: Peaks, from: number, to: number): [number, number] | null {
  const a = Math.max(0, Math.floor(from / p.bin));
  const b = Math.min(p.min.length, Math.max(a + 1, Math.ceil(to / p.bin)));
  if (a >= p.min.length || b <= 0) return null;
  let lo = 1, hi = -1;
  for (let i = a; i < b; i++) {
    if (p.min[i] < lo) lo = p.min[i];
    if (p.max[i] > hi) hi = p.max[i];
  }
  return hi < lo ? null : [lo, hi];
}
