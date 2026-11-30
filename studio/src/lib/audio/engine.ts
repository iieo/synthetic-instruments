import { loadManifest } from '../engine/manifest';
import { getRenderService, SAMPLE_RATE, type RenderRequest, type RenderService } from '../render/RenderService';
import { useStudio } from '../store';
import { resolveCurrentPatternId, useSession } from '../store/session';
import { secondsPerTick } from '../model/time';
import { assetStore } from './assets';
import { collectEvents, loopRange, noteRequest, type NoteEvent } from './events';
import { MixerGraph } from './MixerGraph';
import { channelOf } from './play';
import { Transport } from './Transport';

export interface AudioEngine {
  ctx: AudioContext;
  mixer: MixerGraph;
  transport: Transport;
  renders: RenderService;
  /** Plays a single note directly to the master track (browser preview, piano roll clicks). */
  preview(req: RenderRequest): Promise<void>;
  /** Plays a note through a channel's strip (channel volume/pan/insert apply). */
  previewChannel(channelId: string, midi?: number, velocity?: number): Promise<void>;
}

let engine: AudioEngine | null = null;

/** The app-wide audio engine. Browser only; creates the AudioContext on first call. */
export function getEngine(): AudioEngine {
  if (engine) return engine;
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: 'interactive' });
  const mixer = new MixerGraph(ctx);
  const renders = getRenderService();
  const transport = new Transport(ctx, mixer, renders);
  mixer.sync(useStudio.getState().project);

  // WebKit interrupts the context on sleep or an output device change and doesn't resume it itself.
  const wake = () => {
    const state = ctx.state as AudioContextState | 'interrupted';
    if (state === 'interrupted' || (state === 'suspended' && (transport.state.playing || transport.state.preparing))) void ctx.resume().catch(() => {});
  };
  ctx.addEventListener('statechange', wake);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
  window.addEventListener('focus', wake);
  window.addEventListener('pointerdown', () => { if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {}); }, true);

  let warmTimer: ReturnType<typeof setTimeout> | null = null;
  useStudio.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    mixer.sync(s.project);
    if (s.project.audioAssets !== prev.project.audioAssets) void assetStore.ensure(ctx, s.project.audioAssets);
    // Render new notes of the current pattern in the background, so Play starts without waiting.
    if (warmTimer) clearTimeout(warmTimer);
    warmTimer = setTimeout(() => void warmCurrentPattern(renders), 300);
  });
  useSession.subscribe((s, prev) => {
    if (s.currentPatternId !== prev.currentPatternId) void warmCurrentPattern(renders);
  });
  void loadManifest().then(() => warmCurrentPattern(renders));

  const preview = async (req: RenderRequest) => {
    await ctx.resume();
    const buf = await renders.render(req, 'high');
    const src = new AudioBufferSourceNode(ctx, { buffer: buf });
    src.connect(mixer.trackInput('master')!);
    src.start();
  };

  const previewChannel = async (channelId: string, midi?: number, velocity = 0.8) => {
    const project = useStudio.getState().project;
    const ch = channelOf(project, channelId);
    if (!ch) return;
    await ctx.resume();
    const ev = { midi: midi ?? ch.rootMidi, pad: ch.pad, velocity, lengthTicks: 48 };
    const buf = await renders.render(noteRequest(ch, ev, project.bpm, secondsPerTick(project.bpm)), 'high');
    const target = mixer.channelInput(channelId);
    if (!target) return;
    const src = new AudioBufferSourceNode(ctx, { buffer: buf });
    src.connect(target);
    src.start();
  };

  engine = { ctx, mixer, transport, renders, preview, previewChannel };
  return engine;
}

async function warmCurrentPattern(renders: RenderService) {
  await loadManifest();
  const project = useStudio.getState().project;
  const pid = resolveCurrentPatternId();
  const [a, b] = loopRange(project, 'pattern', pid);
  const spt = secondsPerTick(project.bpm);
  const reqs = collectEvents(project, 'pattern', pid, a, b)
    .filter((e): e is NoteEvent => e.kind === 'note')
    .flatMap((e) => { const ch = channelOf(project, e.channelId); return ch ? [noteRequest(ch, e, project.bpm, spt)] : []; })
    .filter((r) => !renders.peek(r));
  if (reqs.length) await renders.prerender(reqs);
}
