import { create } from 'zustand';
import { secondsPerTick, ticksPerBar, ticksPerBeat } from '../model/time';
import { PPQ, type Id, type Project } from '../model/types';
import type { RenderService, PrerenderProgress } from '../render/RenderService';
import { getProject, useStudio } from '../store';
import { resolveCurrentPatternId } from '../store/session';
import {
  collectEvents, loopRange, noteRequest, scheduleAutomation,
  type NoteEvent, type PlayMode,
} from './events';
import type { MixerGraph } from './MixerGraph';
import { channelOf, startAudio, type Voice } from './play';
import { VoicePool } from './voices';
import { ensureWorklets } from './worklets';

const LOOKAHEAD = 0.12; // seconds scheduled ahead
const INTERVAL = 25; // ms between scheduler runs
const START_DELAY = 0.06;
/** Fade when a loop jump cuts an audio clip. */
const AUDIO_CUT = 0.004;
const RECORD_SONG_TICKS = 1000 * 4 * PPQ;

export interface TransportState {
  playing: boolean;
  /** Waiting for the prerender before the first note. */
  preparing: boolean;
  recording: boolean;
  /** Bars of metronome count-in before playback when recording; 0 = off. */
  countIn: number;
  mode: PlayMode;
  metronome: boolean;
  /** Song-mode loop region in ticks; null = whole song. */
  loop: [number, number] | null;
  /** Timeline tick of the playhead (pattern-local in pattern mode). */
  position: number;
  render: PrerenderProgress | null;
}

/** UI-facing transport state. Change it through Transport methods, not directly. */
export const useTransport = create<TransportState>()(() => ({
  playing: false,
  preparing: false,
  recording: false,
  countIn: 0,
  mode: 'pattern',
  metronome: false,
  loop: null,
  position: 0,
  render: null,
}));

type PositionListener = (tick: number, time: number) => void;
type NoteListener = (ev: NoteEvent, time: number) => void;
/** start: tick `tick` sounds at context time `time` (after any count-in, which begins at `countInTime`). */
export type PlayStateEvent =
  | { type: 'start'; time: number; tick: number; secondsPerTick: number; countInTime: number }
  | { type: 'stop'; time: number };
type PlayStateListener = (e: PlayStateEvent) => void;

/**
 * Lookahead scheduler (Chris Wilson's "A Tale of Two Clocks"): a timer schedules every note that
 * falls into the next LOOKAHEAD seconds with sample-accurate start times.
 * Notes come pre-rendered from the RenderService; a note that isn't rendered yet is requested and skipped.
 */
export class Transport {
  private timer: ReturnType<typeof setInterval> | null = null;
  private raf = 0;
  // Continuous play position: tick `anchorTick` sounds at context time `anchorTime`.
  private anchorTick = 0;
  private anchorTime = 0;
  private spt = 0;
  private cursor = 0; // next unscheduled continuous tick
  private next = 0; // timeline tick at `cursor`
  private fresh = false; // nothing scheduled right before `cursor` (play start, loop jump)
  // What has been scheduled: continuous ticks [cont, end) play timeline ticks from `local` on.
  private segments: { cont: number; end: number; local: number }[] = [];
  private range: [number, number] = [0, 1];
  private voices = new Set<Voice>();
  private stoppedVoices = new WeakSet<AudioBufferSourceNode>();
  private clicks = new Set<OscillatorNode>();
  private positionListeners = new Set<PositionListener>();
  private noteListeners = new Set<NoteListener>();
  private playStateListeners = new Set<PlayStateListener>();
  private unsub: (() => void) | null = null;
  private prepareAbort: AbortController | null = null;
  private patternId: Id | null = null;
  private pool: VoicePool;

  constructor(private ctx: AudioContext, private graph: MixerGraph, private renders: RenderService) {
    this.pool = new VoicePool(graph);
  }

  get state() { return useTransport.getState(); }

  /** Loop region [from, to) in timeline ticks while playing; playback wraps at `to`. */
  get playRange(): [number, number] { return [this.range[0], this.range[1]]; }

  setMode(mode: PlayMode) {
    if (mode === this.state.mode) return;
    const wasPlaying = this.state.playing || this.state.preparing;
    this.stop();
    useTransport.setState({ mode });
    if (wasPlaying) void this.play();
  }

  setMetronome(on: boolean) { useTransport.setState({ metronome: on }); }
  setLoop(loop: [number, number] | null) {
    useTransport.setState({ loop });
    if (this.timer) this.range = this.currentRange(getProject());
  }
  /** Recording itself is implemented by the mixer/recording team; this only holds the armed state. */
  setRecording(on: boolean) {
    useTransport.setState({ recording: on });
    // Armed while the song plays: it runs on past its end like a recording started from Stop.
    if (this.timer) this.range = this.currentRange(getProject());
  }
  setCountIn(bars: number) { useTransport.setState({ countIn: Math.max(0, Math.round(bars)) }); }

  /** Called when playback really starts (after prerender) and when it stops (recording). */
  onPlayState(fn: PlayStateListener): () => void {
    this.playStateListeners.add(fn);
    return () => { this.playStateListeners.delete(fn); };
  }

  /** Called on every scheduled playhead update (UI: playheads, step highlight). */
  onPosition(fn: PositionListener): () => void {
    this.positionListeners.add(fn);
    return () => { this.positionListeners.delete(fn); };
  }

  /** Called for every note when it is scheduled (UI: channel LEDs, MIDI out, recording). */
  onNote(fn: NoteListener): () => void {
    this.noteListeners.add(fn);
    return () => { this.noteListeners.delete(fn); };
  }

  /** Timeline tick audible at context time `time`. */
  tickAt(time = this.ctx.currentTime): number {
    if (time < this.anchorTime) return this.anchorTick;
    const cont = this.anchorTick + (time - this.anchorTime) / this.spt;
    for (const s of this.segments) if (cont >= s.cont && cont < s.end) return s.local + (cont - s.cont);
    return this.wrap(cont);
  }

  async play(fromTick?: number) {
    if (this.state.playing || this.state.preparing) return;
    // Claimed before the first await: a second play() returns above, and stop() cancels this one.
    const abort = new AbortController();
    this.prepareAbort = abort;
    const { signal } = abort;
    useTransport.setState({ preparing: true });

    const project = getProject();
    // Takes land in the song: recording always plays song mode.
    if (this.state.recording && this.state.mode === 'pattern') useTransport.setState({ mode: 'song' });
    // An empty pattern only plays silence; with clips in the playlist the song is what's meant.
    if (this.state.mode === 'pattern' && fromTick === undefined && project.playlist.clips.length) {
      const pid = resolveCurrentPatternId();
      const [a, b] = loopRange(project, 'pattern', pid);
      if (!collectEvents(project, 'pattern', pid, a, b).length) useTransport.setState({ mode: 'song', position: 0 });
    }
    const mode = this.state.mode;
    this.patternId = resolveCurrentPatternId();
    this.range = this.currentRange(project);
    const start = fromTick ?? (mode === 'pattern' ? 0 : this.state.position);
    const spt = secondsPerTick(project.bpm);
    // Render the whole loop first, so the first pass plays complete.
    const reqs = collectEvents(project, mode, this.patternId, this.range[0], this.range[1])
      .filter((e): e is NoteEvent => e.kind === 'note')
      .flatMap((e) => { const ch = channelOf(project, e.channelId); return ch ? [noteRequest(ch, e, project.bpm, spt)] : []; });
    try {
      await this.ctx.resume();
      if (signal.aborted) return;
      await Promise.all([ensureWorklets(this.ctx), this.renders.prerender(reqs, (render) => useTransport.setState({ render }), signal)]);
    } catch (e) {
      if (!signal.aborted) { this.prepareAbort = null; useTransport.setState({ preparing: false, render: null }); }
      throw e;
    }
    if (signal.aborted) return;
    this.prepareAbort = null;
    this.halt();
    useTransport.setState({ preparing: false, render: null });
    const latest = getProject();
    const latestSpt = secondsPerTick(latest.bpm);
    this.range = this.currentRange(latest);

    this.spt = latestSpt;
    const countInTime = this.ctx.currentTime + START_DELAY;
    const countInBars = this.state.recording ? this.state.countIn : 0;
    const barTicks = ticksPerBar(latest.timeSig), beatTicks = ticksPerBeat(latest.timeSig);
    for (let t = 0; t < countInBars * barTicks; t += beatTicks) this.click(countInTime + t * latestSpt, t % barTicks === 0);
    this.anchorTime = countInTime + countInBars * barTicks * latestSpt;
    this.anchorTick = Math.max(this.range[0], Math.min(this.range[1] - 1, start));
    this.cursor = this.anchorTick;
    this.next = this.anchorTick;
    this.fresh = true;
    this.segments = [];
    useTransport.setState({ playing: true, position: this.anchorTick });
    this.graph.setClock({ bpm: latest.bpm, time: this.anchorTime, beat: this.anchorTick / PPQ });
    for (const fn of this.playStateListeners) fn({ type: 'start', time: this.anchorTime, tick: this.anchorTick, secondsPerTick: latestSpt, countInTime });

    let lastBpm = latest.bpm;
    this.unsub = useStudio.subscribe((s) => {
      if (s.project.bpm !== lastBpm) {
        // Tempo change: re-anchor at "now" so the playhead doesn't jump (only once playback has started).
        const now = this.ctx.currentTime;
        lastBpm = s.project.bpm;
        if (now >= this.anchorTime) {
          this.anchorTick = this.anchorTick + (now - this.anchorTime) / this.spt;
          this.anchorTime = now;
        }
        this.spt = secondsPerTick(lastBpm);
      }
      this.range = this.currentRange(s.project);
    });

    this.schedule();
    this.timer = setInterval(() => this.schedule(), INTERVAL);
    const frame = () => {
      const tick = this.tickAt();
      useTransport.setState({ position: tick });
      for (const fn of this.positionListeners) fn(tick, this.ctx.currentTime);
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() {
    this.prepareAbort?.abort();
    this.prepareAbort = null;
    this.halt();
    const now = this.ctx.currentTime;
    for (const v of this.voices) {
      const g = v.gain.gain, level = g.value;
      g.cancelScheduledValues(now);
      g.setValueAtTime(level, now);
      g.setTargetAtTime(0, now, 0.01);
      if (!this.stoppedVoices.has(v.source)) {
        this.stoppedVoices.add(v.source);
        try { v.source.stop(now + 0.08); } catch { /* not started yet */ }
      }
    }
    this.voices.clear();
    for (const osc of this.clicks) {
      try { osc.disconnect(); } catch { /* ignore */ }
    }
    this.clicks.clear();
    this.segments = [];
    this.pool.stopAll(now);
    const wasPlaying = this.state.playing;
    if (wasPlaying) for (const fn of this.playStateListeners) fn({ type: 'stop', time: now });
    useTransport.setState({ playing: false, preparing: false, render: null, position: wasPlaying && this.state.mode === 'song' ? Math.max(0, this.state.position) : 0 });
  }

  togglePlay() {
    if (this.state.playing || this.state.preparing) this.stop();
    else void this.play();
  }

  /** Moves the playhead (song mode); restarts if playing. */
  seek(tick: number) {
    const playing = this.state.playing;
    if (playing) this.stop();
    useTransport.setState({ position: Math.max(0, tick) });
    if (playing) void this.play(tick);
  }

  dispose() {
    this.stop();
    this.positionListeners.clear();
    this.noteListeners.clear();
    this.playStateListeners.clear();
  }

  // ---------- internals ----------

  /** Stops the scheduler timer, the frame loop and the store subscription. */
  private halt() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.unsub?.();
    this.unsub = null;
  }

  private currentRange(project: Project): [number, number] {
    const { mode, loop } = this.state;
    if (mode === 'song' && loop && loop[1] > loop[0]) return loop;
    const r = loopRange(project, mode, this.patternId);
    // Recording in song mode without a loop runs on past the song end instead of wrapping to bar 1.
    if (mode === 'song' && this.state.recording) return [r[0], Math.max(r[1], RECORD_SONG_TICKS)];
    return [r[0], Math.max(r[0] + 1, r[1])];
  }

  /** Timeline tick of a continuous tick outside the scheduled segments (count-in, or not yet scheduled). */
  private wrap(cont: number): number {
    const [a, b] = this.range;
    let local = cont;
    if (this.segments.length && cont >= this.cursor) local = (this.next >= b ? a : this.next) + (cont - this.cursor);
    return local < b ? local : a + ((local - a) % (b - a));
  }

  private timeOf(cont: number) {
    return this.anchorTime + (cont - this.anchorTick) * this.spt;
  }

  private schedule() {
    const project = getProject();
    if (this.state.mode === 'pattern') {
      // Switching patterns while playing takes effect at once, like FL.
      const pid = resolveCurrentPatternId();
      if (pid !== this.patternId) { this.patternId = pid; this.range = this.currentRange(project); }
    }
    const now = this.ctx.currentTime;
    const until = this.anchorTick + (now + LOOKAHEAD - this.anchorTime) / this.spt;
    // Scheduled in segments that end at the loop end. The timeline position carries on from `next`,
    // so a changed loop or pattern length takes effect at once without moving the playhead;
    // a position at or past the loop end jumps to the loop start.
    while (this.cursor < until) {
      const [a, b] = this.range;
      if (this.next >= b) this.jumpTo(a);
      const reachesEnd = until >= this.cursor + (b - this.next);
      const segEnd = reachesEnd ? this.cursor + (b - this.next) : until;
      const from = this.next, to = reachesEnd ? b : from + (until - this.cursor);
      const last = this.segments[this.segments.length - 1];
      if (last && last.end === this.cursor && last.local + (last.end - last.cont) === from) last.end = segEnd;
      else this.segments.push({ cont: this.cursor, end: segEnd, local: from });
      this.scheduleSegment(project, from, to, this.cursor - from, this.fresh);
      this.fresh = false;
      this.cursor = segEnd;
      this.next = to;
    }
    const nowCont = this.anchorTick + (now - this.anchorTime) / this.spt;
    while (this.segments.length > 1 && this.segments[0].end < nowCont) this.segments.shift();
    for (const v of this.voices) if (v.end < now) this.voices.delete(v);
    this.pool.prune();
  }

  /** Loop jump at `cursor`: audio clips still running there (past the loop end) are cut with a short fade. */
  private jumpTo(tick: number) {
    const t = this.timeOf(this.cursor);
    const end = Math.max(this.ctx.currentTime, t);
    const start = Math.max(this.ctx.currentTime, end - AUDIO_CUT);
    for (const v of this.voices) {
      if (v.end <= end + 1e-3) continue;
      const g = v.gain.gain;
      g.cancelScheduledValues(start);
      g.setValueAtTime(g.value, start);
      g.linearRampToValueAtTime(0, end);
      if (!this.stoppedVoices.has(v.source)) {
        this.stoppedVoices.add(v.source);
        try { v.source.stop(end + 0.002); } catch { /* not started yet */ }
      }
      v.end = end;
    }
    this.next = tick;
    this.fresh = true;
  }

  private scheduleSegment(project: Project, from: number, to: number, base: number, fresh: boolean) {
    const { mode, metronome } = this.state;
    // Time order matters for cut groups and mono channels.
    const events = collectEvents(project, mode, this.patternId, from, to, fresh).sort((x, y) => x.tick - y.tick);
    for (const ev of events) {
      const time = this.timeOf(base + ev.tick);
      if (time < this.ctx.currentTime - 0.01) continue;
      if (ev.kind === 'audio') {
        const v = startAudio(this.graph, ev, time, this.spt);
        if (v) this.voices.add(v);
        continue;
      }
      const ch = channelOf(project, ev.channelId);
      if (!ch) continue;
      const req = noteRequest(ch, ev, project.bpm, this.spt);
      const buf = this.renders.peek(req);
      if (!buf) { void this.renders.render(req, 'high').catch(() => {}); continue; }
      this.pool.play(buf, ev, ch, time, this.spt);
      for (const fn of this.noteListeners) fn(ev, time);
    }
    if (mode === 'song') {
      const now = this.ctx.currentTime;
      scheduleAutomation(project, from, to, fresh, (target, value, tick, ramp) =>
        this.graph.setParam(target, value, Math.max(now, this.timeOf(base + tick)), { ramp }));
    }
    if (metronome) {
      const beat = ticksPerBeat(project.timeSig), bar = ticksPerBar(project.timeSig);
      for (let t = Math.ceil(from / beat) * beat; t < to; t += beat) {
        const clickTime = this.timeOf(base + t);
        if (clickTime < this.ctx.currentTime - 0.01) continue;
        this.click(clickTime, t % bar === 0);
      }
    }
  }

  private click(time: number, accent: boolean) {
    // The click bypasses the mixer, so it waits for the latency compensation like the music does.
    time += this.graph.latency;
    const osc = new OscillatorNode(this.ctx, { frequency: accent ? 1760 : 1320 });
    const g = new GainNode(this.ctx, { gain: 0 });
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(accent ? 0.3 : 0.18, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(g).connect(this.ctx.destination);
    this.clicks.add(osc);
    osc.onended = () => { this.clicks.delete(osc); g.disconnect(); };
    osc.start(time);
    osc.stop(time + 0.06);
  }
}
