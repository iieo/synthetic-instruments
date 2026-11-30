import type { Project } from '../model/types';
import { assetStore } from './assets';
import type { AudioEvent, NoteEvent } from './events';
import type { MixerGraph } from './MixerGraph';

export interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  end: number;
}

/** Starts a rendered note buffer at `time` into the channel's strip. */
export function startNote(graph: MixerGraph, buffer: AudioBuffer, ev: NoteEvent, time: number): Voice | null {
  const ctx = graph.ctx;
  const input = graph.channelInput(ev.channelId);
  if (!input) return null;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const gain = new GainNode(ctx);
  source.connect(gain);
  if (ev.pan) gain.connect(new StereoPannerNode(ctx, { pan: Math.max(-1, Math.min(1, ev.pan)) })).connect(input);
  else gain.connect(input);
  const at = Math.max(time, ctx.currentTime);
  source.start(at);
  return { source, gain, end: at + buffer.duration };
}

/** Starts an audio clip at `time`. `secondsPerTick` converts clip offset/length. */
export function startAudio(graph: MixerGraph, ev: AudioEvent, time: number, secondsPerTick: number, skipSeconds = 0): Voice | null {
  const buffer = assetStore.get(ev.assetId);
  const input = graph.trackInput(ev.mixerTrack);
  if (!buffer || !input) return null;
  const ctx = graph.ctx;
  // A late start skips the part that should already have played, so the clip stays in time.
  const late = Math.max(0, ctx.currentTime - time);
  const offset = ev.offsetTicks * secondsPerTick + skipSeconds + late;
  const dur = ev.lengthTicks * secondsPerTick - skipSeconds - late;
  if (dur <= 0 || offset < 0 || offset >= buffer.duration) return null;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const gain = new GainNode(ctx, { gain: ev.gain });
  source.connect(gain).connect(input);
  source.start(time + late, offset, dur);
  return { source, gain, end: time + late + dur };
}

export function channelOf(project: Project, id: string) {
  return project.channels.find((c) => c.id === id);
}
