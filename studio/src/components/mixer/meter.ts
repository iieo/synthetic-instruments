import { getEngine } from '@/lib/audio/engine';
import { inputAnalyser } from '@/lib/audio/recording';
import type { ChannelLevel, FrameSource, MeterFrame } from '@/lib/audio/types';
import type { Id } from '@/lib/model/types';
import { addFrameCallback, gainToDb } from './frame';

// Meter sources for the audiocn LevelMeter. They read the analysers on the shared mixer frame loop and
// push frames to subscribers; the meter paints itself from there, nothing goes through React state.

const scratch = new Float32Array(2048);

function measure(a: AnalyserNode): ChannelLevel {
  const n = Math.min(a.fftSize, scratch.length);
  const buf = scratch.subarray(0, n);
  a.getFloatTimeDomainData(buf);
  let peak = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const v = buf[i];
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sum += v * v;
  }
  return { peakDb: gainToDb(peak), rmsDb: gainToDb(Math.sqrt(sum / n)) };
}

function analyserSource(read: () => AnalyserNode[] | null, count: number): FrameSource<MeterFrame> {
  const SILENT: MeterFrame = { channels: Array.from({ length: count }, () => ({ peakDb: -Infinity })) };
  const listeners = new Set<(f: MeterFrame) => void>();
  let stop: (() => void) | null = null;
  let silent = false;
  const tick = () => {
    const nodes = read();
    const frame = nodes ? { channels: nodes.map(measure) } : SILENT;
    const quiet = frame.channels.every((c) => c.peakDb === -Infinity);
    // A silent meter gets one silent frame, then sleeps until there is signal again.
    if (quiet && silent) return;
    silent = quiet;
    for (const l of listeners) l(frame);
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      if (!stop) { silent = false; stop = addFrameCallback(tick); }
      return () => {
        listeners.delete(listener);
        if (!listeners.size && stop) { stop(); stop = null; }
      };
    },
  };
}

const trackSources = new Map<Id, FrameSource<MeterFrame>>();

/** Stereo peak and RMS of a mixer track, post fader. One shared source per track. */
export function trackMeterSource(trackId: Id): FrameSource<MeterFrame> {
  let s = trackSources.get(trackId);
  if (!s) {
    s = analyserSource(() => getEngine().mixer.meterStereo(trackId), 2);
    trackSources.set(trackId, s);
  }
  return s;
}

/** Level of the audio input while it is open (mono). */
export const inputMeterSource: FrameSource<MeterFrame> = analyserSource(() => {
  const a = inputAnalyser();
  return a ? [a] : null;
}, 1);
