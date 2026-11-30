import { secondsPerTick, songLengthTicks, patternLengthTicks } from '../model/time';
import type { Id, Project } from '../model/types';
import { getRenderService, SAMPLE_RATE, type PrerenderProgress } from '../render/RenderService';
import { assetStore } from './assets';
import { collectEvents, noteRequest, scheduleAutomation, type NoteEvent, type PlayMode } from './events';
import { MixerGraph } from './MixerGraph';
import { channelOf, startAudio } from './play';
import { VoicePool } from './voices';
import { audioBufferChannels, encodeWav } from './wav';
import { ensureWorklets } from './worklets';

/** Longest automatic tail in seconds. */
const MAX_TAIL = 20;
/** The automatic tail ends once the mix stays below -90 dBFS. */
const SILENCE = Math.pow(10, -90 / 20);
/** Fade at the very end of the file, so a tail that is still sounding isn't cut off hard. */
const END_FADE = 0.05;

export interface ExportOptions {
  /** 'song' renders the playlist; 'pattern' renders one pass of `patternId`. Default: song, or pattern if the playlist is empty. */
  mode?: PlayMode;
  patternId?: Id;
  /**
   * Seconds of reverb/release tail after the last tick, faded out at the end. Default: until the mix
   * falls below -90 dBFS, at most 20 s.
   */
  tail?: number;
  bitDepth?: 16 | 24;
  onProgress?: (p: PrerenderProgress & { phase: 'render' | 'mix' }) => void;
}

export interface ExportResult {
  wav: Uint8Array<ArrayBuffer>;
  seconds: number;
  /** Notes that failed to render or couldn't be played and are missing in the file. */
  failed: number;
}

/** Renders the project offline with the same graph as playback and returns a WAV file. */
export async function exportWav(project: Project, opts: ExportOptions = {}): Promise<ExportResult> {
  const mode: PlayMode = opts.mode ?? (project.playlist.clips.length ? 'song' : 'pattern');
  const patternId = opts.patternId ?? project.patterns[0].id;
  const pattern = project.patterns.find((p) => p.id === patternId) ?? project.patterns[0];
  const endTick = mode === 'song' ? songLengthTicks(project) : patternLengthTicks(pattern, project.timeSig);
  const spt = secondsPerTick(project.bpm);
  const renders = getRenderService();

  const events = collectEvents(project, mode, pattern.id, 0, endTick).sort((a, b) => a.tick - b.tick);
  const allNotes = events.filter((e): e is NoteEvent => e.kind === 'note');
  const notePairs = allNotes.flatMap((e) => {
    const ch = channelOf(project, e.channelId);
    return ch ? [{ ev: e, ch, req: noteRequest(ch, e, project.bpm, spt) }] : [];
  });
  let missing = allNotes.length - notePairs.length;
  const reqs = notePairs.map((p) => p.req);
  // Buffers are kept here rather than looked up in the render cache, whose LRU may already have
  // evicted early notes of a long song.
  const buffers = new Map<string, AudioBuffer>();
  const prog = await renders.prerender(reqs, (p) => opts.onProgress?.({ ...p, phase: 'render' }), undefined, buffers);

  const songSeconds = endTick * spt;
  const probeCtx = new OfflineAudioContext({ numberOfChannels: 2, length: 1, sampleRate: SAMPLE_RATE });
  await ensureWorklets(probeCtx);
  const probeGraph = new MixerGraph(probeCtx);
  probeGraph.sync(project);
  const latency = probeGraph.latency;
  probeGraph.dispose();

  const length = Math.max(1, Math.ceil((songSeconds + latency + Math.max(0, opts.tail ?? MAX_TAIL)) * SAMPLE_RATE));
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length, sampleRate: SAMPLE_RATE });
  await Promise.all([assetStore.ensure(ctx, project.audioAssets), ensureWorklets(ctx)]);
  const graph = new MixerGraph(ctx);
  graph.sync(project);

  const pool = new VoicePool(graph);
  for (const { ev, ch, req } of notePairs) {
    const key = renders.keyOf(req);
    const buf = key ? buffers.get(key) : undefined;
    if (!buf || !pool.play(buf, ev, ch, ev.tick * spt, spt)) missing++;
  }
  if (missing) console.warn(`Export: ${missing} von ${allNotes.length} Noten fehlen in der Datei`);
  for (const ev of events) if (ev.kind === 'audio') startAudio(graph, ev, ev.tick * spt, spt);
  if (mode === 'song') {
    scheduleAutomation(project, 0, endTick, true, (target, value, tick, ramp) =>
      graph.setParam(target, value, tick * spt, { ramp }));
  }

  opts.onProgress?.({ done: prog.done, total: prog.total, failed: prog.failed, phase: 'mix' });
  const out = await ctx.startRendering();
  const renderedLatency = Math.round(graph.latency * SAMPLE_RATE);
  graph.dispose();
  const rawChannels = audioBufferChannels(out).map((c) => (renderedLatency > 0 && renderedLatency < c.length ? c.subarray(renderedLatency) : c));
  const channels = trimTail(rawChannels, Math.ceil(songSeconds * SAMPLE_RATE), opts.tail === undefined);
  return { wav: encodeWav(channels, SAMPLE_RATE, opts.bitDepth ?? 24), seconds: channels[0].length / SAMPLE_RATE, failed: missing };
}

/**
 * Ends the file after the tail: with `auto` once every channel stays below SILENCE (never before
 * `songEnd`), else at the rendered length. The last END_FADE seconds after `songEnd` fade out.
 */
export function trimTail(channels: Float32Array[], songEnd: number, auto: boolean): Float32Array[] {
  const total = channels[0]?.length ?? 0;
  const fadeLen = Math.round(END_FADE * SAMPLE_RATE);
  let n = total;
  if (auto) {
    let last = Math.min(songEnd, total);
    for (const c of channels) {
      for (let i = total - 1; i >= last; i--) if (Math.abs(c[i]) > SILENCE) { last = i + 1; break; }
    }
    n = Math.min(total, last + fadeLen);
  }
  const out = channels.map((c) => c.slice(0, n));
  const fade = Math.min(fadeLen, Math.max(0, n - songEnd));
  for (const c of out) for (let i = 0; i < fade; i++) c[n - fade + i] *= 1 - (i + 1) / fade;
  return out;
}
