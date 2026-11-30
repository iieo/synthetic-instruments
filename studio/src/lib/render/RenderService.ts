import {
  getInstrument, loadManifest, rangeFor, resolveOptions,
  type InstrumentInfo,
} from '../engine/manifest';

export const SAMPLE_RATE = 48000;
const TARGET_PEAK = 0.4;
const CACHE_BYTES = 384 * 1024 * 1024;
const GAIN_STORE = 'synth-studio:gains:v1';

export interface RenderRequest {
  instrumentId: string;
  /** Pitched instruments. Clamped to the instrument range. */
  midi?: number;
  /** Pad instruments (drums): pad id from manifest `pads`. */
  pad?: string;
  /** 0..1, rounded to steps of 0.02 for caching. */
  velocity: number;
  /** Note length in seconds; only used when the instrument `usesDuration`. Rounded to 0.05 s. */
  duration?: number;
  /** Only used when the instrument `usesBpm`. */
  bpm?: number;
  /** Option ids by key; missing ones fall back to defaults. */
  options?: Record<string, string>;
  seed?: number;
}

export type Priority = 'high' | 'normal';

export interface RenderStatus {
  workers: number;
  running: number;
  queued: number;
  cacheEntries: number;
  cacheBytes: number;
}

export interface PrerenderProgress {
  done: number;
  total: number;
  failed: number;
}

interface Job {
  key: string;
  inst: InstrumentInfo;
  pad?: string;
  midi?: number;
  velocity: number;
  duration: number | null;
  bpm: number | null;
  seed: number;
  opts: Record<string, string>;
}

type WorkerTask =
  | { type: 'render'; instrumentId: string; version: string; args: Record<string, unknown>; gain: number; maxSamples: number }
  | { type: 'peak'; instrumentId: string; version: string; args: Record<string, unknown> };

interface Pending {
  task: WorkerTask;
  resolve: (v: { channels?: Float32Array[]; peak?: number }) => void;
  reject: (e: Error) => void;
}

const optsKey = (o: Record<string, string>) => Object.keys(o).sort().map((k) => `${k}=${o[k]}`).join('&');

class WorkerPool {
  private workers: { w: Worker; busy: Pending | null; jobId: number | null }[] = [];
  private queues: Record<Priority, Pending[]> = { high: [], normal: [] };
  private seq = 0;
  private waiting = new Map<number, Pending>();
  onChange: () => void = () => {};

  constructor(private url: string, private size: number) {}

  get stats() {
    return { workers: this.size, running: this.workers.filter((x) => x.busy).length, queued: this.queues.high.length + this.queues.normal.length };
  }

  run(task: WorkerTask, priority: Priority) {
    return new Promise<{ channels?: Float32Array[]; peak?: number }>((resolve, reject) => {
      this.queues[priority].push({ task, resolve, reject });
      this.pump();
    });
  }

  private spawn() {
    const w = new Worker(this.url, { type: 'module', name: 'render' });
    const slot = { w, busy: null as Pending | null, jobId: null as number | null };
    w.onmessage = ({ data }) => {
      const p = this.waiting.get(data.jobId);
      this.waiting.delete(data.jobId);
      slot.busy = null;
      slot.jobId = null;
      if (p) data.error ? p.reject(new Error(data.error)) : p.resolve(data);
      this.pump();
    };
    // A crashed worker (syntax error in an instrument, OOM) is replaced, its job fails.
    w.onerror = (ev) => {
      ev.preventDefault();
      const p = slot.busy;
      if (slot.jobId !== null) this.waiting.delete(slot.jobId);
      slot.busy = null;
      slot.jobId = null;
      w.terminate();
      this.workers = this.workers.filter((x) => x !== slot);
      if (p) p.reject(new Error(ev.message || 'Render-Worker abgestürzt'));
      this.pump();
    };
    this.workers.push(slot);
    return slot;
  }

  private pump() {
    for (;;) {
      const next = this.queues.high[0] ?? this.queues.normal[0];
      if (!next) break;
      let slot = this.workers.find((x) => !x.busy);
      if (!slot && this.workers.length < this.size) slot = this.spawn();
      if (!slot) break;
      (this.queues.high.length ? this.queues.high : this.queues.normal).shift();
      const jobId = ++this.seq;
      slot.busy = next;
      slot.jobId = jobId;
      this.waiting.set(jobId, next);
      slot.w.postMessage({ ...next.task, jobId });
    }
    this.onChange();
  }

  dispose() {
    for (const { w } of this.workers) w.terminate();
    this.workers = [];
    const err = new Error('Render-Pool wurde beendet');
    for (const p of this.waiting.values()) p.reject(err);
    this.waiting.clear();
    for (const q of [this.queues.high, this.queues.normal]) {
      for (const p of q) p.reject(err);
      q.length = 0;
    }
    this.onChange();
  }
}

/**
 * Renders single notes in a worker pool and caches them as AudioBuffers.
 * Levels match the Node UI: one reference gain per instrument and option set (TARGET_PEAK).
 */
export class RenderService {
  private pool: WorkerPool;
  private cache = new Map<string, AudioBuffer>();
  private cacheBytes = 0;
  private inflight = new Map<string, Promise<AudioBuffer>>();
  private gains = new Map<string, Promise<number>>();
  private storedGains: Record<string, number> = {};
  private listeners = new Set<(s: RenderStatus) => void>();

  constructor(workerUrl = '/engine/render-worker.js', size = Math.max(1, (globalThis.navigator?.hardwareConcurrency ?? 4) - 1)) {
    this.pool = new WorkerPool(workerUrl, size);
    this.pool.onChange = () => this.emit();
    try { this.storedGains = JSON.parse(localStorage.getItem(GAIN_STORE) || '{}'); } catch { this.storedGains = {}; }
  }

  /** Cache key for a request, or null if the instrument is unknown. Requires the manifest. */
  keyOf(req: RenderRequest): string | null {
    const job = this.normalize(req);
    return job ? job.key : null;
  }

  /** Synchronous cache lookup (for the scheduler). */
  peek(req: RenderRequest): AudioBuffer | undefined {
    const job = this.normalize(req);
    return job ? this.cacheGet(job.key) : undefined;
  }

  async render(req: RenderRequest, priority: Priority = 'normal'): Promise<AudioBuffer> {
    await loadManifest();
    const job = this.normalize(req);
    if (!job) throw new Error(`Instrument ${req.instrumentId} gibt es nicht oder ist nicht verfügbar`);
    const hit = this.cacheGet(job.key);
    if (hit) return hit;
    let p = this.inflight.get(job.key);
    if (!p) {
      p = this.renderJob(job, priority).then((buf) => { this.cachePut(job.key, buf); return buf; })
        .finally(() => { this.inflight.delete(job.key); this.emit(); });
      this.inflight.set(job.key, p);
    }
    return p;
  }

  /**
   * Renders every distinct request once; resolves when all are done or failed.
   * `out` receives every rendered buffer by cache key; unlike the cache it is never evicted.
   */
  async prerender(
    reqs: RenderRequest[], onProgress?: (p: PrerenderProgress) => void, signal?: AbortSignal, out?: Map<string, AudioBuffer>,
  ): Promise<PrerenderProgress> {
    await loadManifest();
    const unique = new Map<string, RenderRequest>();
    for (const r of reqs) {
      const k = this.keyOf(r);
      if (k && !unique.has(k)) unique.set(k, r);
    }
    const progress: PrerenderProgress = { done: 0, total: unique.size, failed: 0 };
    if (signal?.aborted) return progress;
    onProgress?.({ ...progress });
    await Promise.all([...unique].map(([k, r]) => {
      if (signal?.aborted) return Promise.resolve();
      return this.render(r).then(
        (buf) => { progress.done++; out?.set(k, buf); },
        (e) => { progress.done++; progress.failed++; console.warn('Rendern fehlgeschlagen', r, e); },
      ).then(() => { if (!signal?.aborted) onProgress?.({ ...progress }); });
    }));
    return progress;
  }

  status(): RenderStatus {
    return { ...this.pool.stats, cacheEntries: this.cache.size, cacheBytes: this.cacheBytes };
  }

  subscribe(fn: (s: RenderStatus) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  clearCache() {
    this.cache.clear();
    this.cacheBytes = 0;
    this.emit();
  }

  dispose() {
    this.pool.dispose();
    this.listeners.clear();
  }

  // ---------- internals ----------

  private emit() {
    if (!this.listeners.size) return;
    const s = this.status();
    for (const fn of this.listeners) fn(s);
  }

  private normalize(req: RenderRequest): Job | null {
    const inst = getInstrument(req.instrumentId);
    if (!inst || !inst.available) return null;
    const isPad = !!(inst.pads && inst.pads.length);
    const pad = isPad ? (inst.pads!.some((p) => p.id === req.pad) ? req.pad! : inst.pads![0].id) : undefined;
    const opts = resolveOptions(inst, pad, req.options ?? {});
    let midi: number | undefined;
    if (!isPad) {
      const [lo, hi] = rangeFor(inst, opts);
      midi = Math.max(lo, Math.min(hi, Math.round(req.midi ?? 60)));
    }
    const velocity = Math.round(Math.max(0, Math.min(1, req.velocity)) * 50) / 50;
    const duration = inst.usesDuration ? Math.max(0.05, Math.min(10, Math.round((req.duration ?? 1) * 20) / 20)) : null;
    const bpm = inst.usesBpm ? Math.max(40, Math.min(220, Math.round(req.bpm ?? 120))) : null;
    const seed = Math.max(0, Math.floor(req.seed ?? 1));
    const key = `${inst.id}|${inst.version}|${pad ?? midi}|${velocity}|${duration}|${bpm}|${seed}|${optsKey(opts)}`;
    return { key, inst, pad, midi, velocity, duration, bpm, seed, opts };
  }

  private args(job: Job): Record<string, unknown> {
    const { inst } = job;
    const args: Record<string, unknown> = { velocity: job.velocity, seed: job.seed };
    if (job.pad !== undefined && inst.padParam) args[inst.padParam] = job.pad;
    if (job.midi !== undefined) args.midi = job.midi;
    if (job.duration !== null) args.duration = job.duration;
    if (job.bpm !== null) args.bpm = job.bpm;
    for (const o of inst.options ?? []) {
      if (!(o.key in job.opts)) continue;
      const v = o.values.find((x) => x.id === job.opts[o.key]);
      if (v && v.value !== undefined) args[o.key] = v.value;
    }
    return args;
  }

  private async renderJob(job: Job, priority: Priority): Promise<AudioBuffer> {
    const gain = await this.referenceGain(job.inst, job.opts, priority);
    const { inst } = job;
    const maxSamples = Math.round(SAMPLE_RATE * (job.duration !== null ? job.duration + 5 : inst.usesBpm ? 34 : inst.maxSeconds || 6));
    const res = await this.pool.run({ type: 'render', instrumentId: inst.id, version: inst.version, args: this.args(job), gain, maxSamples }, priority);
    const chans = res.channels!;
    const buf = new AudioBuffer({ numberOfChannels: 2, length: chans[0].length, sampleRate: SAMPLE_RATE });
    buf.copyToChannel(chans[0] as Float32Array<ArrayBuffer>, 0);
    buf.copyToChannel((chans[1] ?? chans[0]) as Float32Array<ArrayBuffer>, 1);
    return buf;
  }

  // One fixed gain per instrument and option set, measured on reference notes at velocity 0.8.
  // Pad-scoped options stay at their default, so they don't change the level of other pads.
  private referenceGain(inst: InstrumentInfo, opts: Record<string, string>, priority: Priority): Promise<number> {
    const shared = Object.fromEntries((inst.options ?? []).filter((o) => !o.pads && o.key in opts).map((o) => [o.key, opts[o.key]]));
    const key = `${inst.id}|${inst.version}|${optsKey(shared)}`;
    const stored = this.storedGains[key];
    if (typeof stored === 'number') return Promise.resolve(stored);
    let p = this.gains.get(key);
    if (!p) {
      const base = { velocity: 0.8, seed: 1, duration: inst.usesDuration ? 1 : null, bpm: inst.usesBpm ? 120 : null };
      const jobs: Job[] = inst.pads && inst.pads.length
        ? inst.pads.map((pad) => ({ ...base, key: '', inst, pad: pad.id, opts: resolveOptions(inst, pad.id, shared) }))
        : [0.25, 0.5, 0.75].map((f) => {
          const [lo, hi] = rangeFor(inst, shared);
          return { ...base, key: '', inst, midi: Math.round(lo + f * (hi - lo)), opts: resolveOptions(inst, undefined, shared) };
        });
      p = Promise.all(jobs.map((j) => this.pool.run({ type: 'peak', instrumentId: inst.id, version: inst.version, args: this.args(j) }, priority)))
        .then((outs) => {
          const peak = Math.max(...outs.map((o) => o.peak ?? 0));
          const g = peak > 1e-9 ? Math.min(1000, Math.max(0.001, TARGET_PEAK / peak)) : 1;
          this.storedGains[key] = g;
          try { localStorage.setItem(GAIN_STORE, JSON.stringify(this.storedGains)); } catch { /* storage full or blocked */ }
          return g;
        });
      p.catch(() => this.gains.delete(key));
      this.gains.set(key, p);
    }
    return p;
  }

  private cacheGet(key: string) {
    const v = this.cache.get(key);
    if (v) { this.cache.delete(key); this.cache.set(key, v); }
    return v;
  }

  private cachePut(key: string, buf: AudioBuffer) {
    const bytes = (b: AudioBuffer) => b.length * b.numberOfChannels * 4;
    const old = this.cache.get(key);
    if (old) { this.cache.delete(key); this.cacheBytes -= bytes(old); }
    this.cache.set(key, buf);
    this.cacheBytes += bytes(buf);
    for (const [k, v] of this.cache) {
      if (this.cacheBytes <= CACHE_BYTES) break;
      this.cache.delete(k);
      this.cacheBytes -= bytes(v);
    }
  }
}

let service: RenderService | null = null;
/** App-wide RenderService (browser only). */
export function getRenderService(): RenderService {
  if (!service) service = new RenderService();
  return service;
}
