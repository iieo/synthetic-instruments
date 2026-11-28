import { loadWorkletModule, workletUrl } from '../../worklets';
import type { FxClock, FxParamOptions, ParamSpec } from '../types';

export const dbToGain = (db: number) => 10 ** (db / 20);
export const gainToDb = (g: number) => (g > 1e-9 ? 20 * Math.log10(g) : -180);
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** BiquadFilterNode reads Q of lowpass and highpass in dB (Web Audio spec), every other type linear. */
export const qToDb = (q: number) => 20 * Math.log10(Math.max(1e-4, q));
export const BUTTERWORTH_Q = Math.SQRT1_2;

/**
 * Without `time`: glide to the value (no zipper noise). With `time`: exact step at that context time,
 * or with `ramp` a linear ramp from the previous automation event that arrives there (automation).
 */
export function setAP(ctx: BaseAudioContext, p: AudioParam, v: number, time?: number, opts?: FxParamOptions, tc = 0.012) {
  if (time === undefined) p.setTargetAtTime(v, ctx.currentTime, tc);
  else if (opts?.ramp) p.linearRampToValueAtTime(v, time);
  else p.setValueAtTime(v, time);
}

/** Discrete values (modes, note values): jump, glide would pass through other choices. */
export function setStep(ctx: BaseAudioContext, p: AudioParam, v: number, time?: number) {
  p.setValueAtTime(v, time ?? ctx.currentTime);
}

export const workletParam = (node: AudioWorkletNode, name: string) => node.parameters.get(name)!;

const isOffline = (ctx: BaseAudioContext): ctx is OfflineAudioContext =>
  typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;

// Callbacks per render quantum of an offline context: suspend() accepts one call per quantum.
const offlineQueues = new WeakMap<BaseAudioContext, Map<number, (() => void)[]>>();

/**
 * Runs changes that are no AudioParam (a filter type, a shaper curve) at context time `time`, now if
 * it is undefined or past: a timer in a live context, suspend() in an OfflineAudioContext. `lead`
 * runs the callback that much earlier, so it can schedule an AudioParam fade exactly at `time`.
 */
export function createScheduler(ctx: BaseAudioContext) {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let disposed = false;
  return {
    at(time: number | undefined, fn: () => void, lead = 0) {
      const run = () => { if (!disposed) fn(); };
      const when = time === undefined ? 0 : time - lead;
      if (time === undefined || when <= ctx.currentTime) { run(); return; }
      if (isOffline(ctx)) {
        const q = Math.floor((when * ctx.sampleRate) / 128);
        if (q * 128 <= Math.round(ctx.currentTime * ctx.sampleRate)) { run(); return; }
        let queues = offlineQueues.get(ctx);
        if (!queues) { queues = new Map(); offlineQueues.set(ctx, queues); }
        const queue = queues.get(q);
        if (queue) { queue.push(run); return; }
        const fns = [run];
        queues.set(q, fns);
        ctx.suspend((q * 128) / ctx.sampleRate).then(() => {
          queues.delete(q);
          try { for (const f of fns) f(); } finally { void ctx.resume(); }
        }, () => { queues.delete(q); /* past the end of the render */ });
        return;
      }
      const id = setTimeout(() => { timers.delete(id); run(); }, (when - ctx.currentTime) * 1000);
      timers.add(id);
    },
    dispose() {
      disposed = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
    },
  };
}

/** prepare() for effects whose worklet lives in public/worklets/<name>.js. */
export const prepareWorklet = (name: string) => (ctx: BaseAudioContext) => loadWorkletModule(ctx, workletUrl(name));

/** Stereo node that up-mixes mono to both sides, so splitters and worklets always see L and R. */
export const stereoGain = (ctx: BaseAudioContext, gain = 1) =>
  new GainNode(ctx, { gain, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });

export const stereoWorklet = (ctx: BaseAudioContext, name: string, params: Record<string, number>, extra: AudioWorkletNodeOptions = {}) =>
  new AudioWorkletNode(ctx, name, {
    numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
    channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
    parameterData: params, ...extra,
  });

/** Lets the processor return false from process() so the node can be collected. */
export function disposeWorklet(node: AudioWorkletNode) {
  try { node.port.postMessage('dispose'); } catch { /* closed context */ }
  node.disconnect();
}

/** Note values for tempo sync. `beats` counts quarter notes. Value 0 means off. */
export const SYNC_VALUES: { value: number; label: string; beats: number }[] = [
  { value: 0, label: 'Aus', beats: 0 },
  { value: 1, label: '1/1', beats: 4 },
  { value: 2, label: '1/2', beats: 2 },
  { value: 3, label: '1/4', beats: 1 },
  { value: 4, label: '1/8', beats: 0.5 },
  { value: 5, label: '1/16', beats: 0.25 },
  { value: 6, label: '1/32', beats: 0.125 },
  { value: 7, label: '1/2 triolisch', beats: 4 / 3 },
  { value: 8, label: '1/4 triolisch', beats: 2 / 3 },
  { value: 9, label: '1/8 triolisch', beats: 1 / 3 },
  { value: 10, label: '1/16 triolisch', beats: 1 / 6 },
  { value: 11, label: '1/2 punktiert', beats: 3 },
  { value: 12, label: '1/4 punktiert', beats: 1.5 },
  { value: 13, label: '1/8 punktiert', beats: 0.75 },
  { value: 14, label: '1/16 punktiert', beats: 0.375 },
];
export const syncBeats = (v: number) => SYNC_VALUES[Math.round(v)]?.beats ?? 0;
export const syncParam = (id: string, name: string, def = 0): ParamSpec => ({
  id, name, min: 0, max: SYNC_VALUES.length - 1, default: def, step: 1,
  choices: SYNC_VALUES.map(({ value, label }) => ({ value, label })),
});

export const choices = (...labels: string[]) => labels.map((label, value) => ({ value, label }));
export const onOff = choices('Aus', 'An');

/**
 * Writes the musical clock into the worklet params bps, beatHi and beatLo, which every tempo-synced
 * processor reads as beat(t) = beatHi + beatLo + t * bps. The split keeps float32 precision.
 */
export function applyClock(ctx: BaseAudioContext, node: AudioWorkletNode, clock: FxClock) {
  const bps = Math.max(0.01, clock.bpm / 60);
  const beat0 = clock.beat - clock.time * bps;
  const hi = Math.round(beat0);
  const at = Math.max(clock.time, ctx.currentTime);
  for (const [name, v] of [['bps', bps], ['beatHi', hi], ['beatLo', beat0 - hi]] as const) {
    const p = workletParam(node, name);
    p.cancelScheduledValues(ctx.currentTime);
    p.setValueAtTime(v, at);
  }
}

/** Gain-reduction meter: the worklet writes its linear gain to a mono output, read back per frame. */
export function reductionProbe(ctx: BaseAudioContext, source: AudioNode, outputIndex: number) {
  const analyser = new AnalyserNode(ctx, { fftSize: 32 });
  source.connect(analyser, outputIndex);
  const buf = new Float32Array(32);
  return {
    analyser,
    read(): number {
      analyser.getFloatTimeDomainData(buf);
      let min = 1;
      for (let i = 0; i < buf.length; i++) if (buf[i] < min) min = buf[i];
      // All zeros: the processor has not run yet.
      return min <= 0 ? 0 : Math.min(0, gainToDb(min));
    },
  };
}
