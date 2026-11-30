import { getInstrument } from '../engine/manifest';
import type { Channel } from '../model/types';
import type { NoteEvent } from './events';
import type { MixerGraph } from './MixerGraph';

/**
 * Seconds over which an instrument that doesn't render the note length itself (plucked and struck
 * samples that ring) falls 60 dB after the note end, exponentially like a damped string. A short
 * linear cut chopped 16ths and gated chords into clicks.
 */
const RING_RELEASE = 0.45;
const RING_FLOOR = 0.001;
/** Fade when a cut group or mono channel chokes a voice. */
const CHOKE = 0.012;

interface PoolVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  start: number;
  /** Context time where the current fade (release or choke) starts, null = buffer plays out at gain 1. */
  fadeAt: number | null;
  /** Length of that fade in seconds. */
  fade: number;
  /** The fade falls exponentially to RING_FLOOR (note end release) instead of linearly to 0 (choke). */
  exp: boolean;
  end: number;
  keys: string[];
  stopped: boolean;
}

/** Cut keys of a channel: notes with a common key cut each other. */
function cutKeys(ch: Channel): string[] {
  const keys: string[] = [];
  if (ch.cutGroup && ch.cutGroup > 0) keys.push(`g:${ch.cutGroup}`);
  if (ch.mono) keys.push(`c:${ch.id}`);
  return keys;
}

/**
 * Plays rendered note buffers with the rules shared by live playback and export:
 * - Pitched instruments without `usesDuration` (their buffer ignores the note length) are damped at
 *   the note end with an exponential release. Instruments with `usesDuration` render length and release themselves and play out.
 *   Pads and step-sequencer notes play out like FL steps.
 * - Cut groups and mono channels choke sounding voices with a short fade.
 * - Slides bend the voice with a playbackRate ramp (pitch changes duration slightly, like a tape).
 * - Fine pitch via playbackRate.
 * Notes should come in time order; a voice that starts before an already scheduled one of its group is cut there.
 */
export class VoicePool {
  private voices: PoolVoice[] = [];

  constructor(private graph: MixerGraph) {}

  play(buffer: AudioBuffer, ev: NoteEvent, ch: Channel, time: number, secondsPerTick: number): boolean {
    const ctx = this.graph.ctx;
    const input = this.graph.channelInput(ev.channelId);
    if (!input) return false;
    const inst = getInstrument(ch.instrumentId);
    const pads = !!inst?.pads?.length;
    const at = Math.max(time, ctx.currentTime);

    const keys = cutKeys(ch);
    if (keys.length) {
      for (const v of this.voices) {
        if (v.start < at - 1e-4 && v.end > at && v.keys.some((k) => keys.includes(k))) this.choke(v, at);
      }
    }

    const source = new AudioBufferSourceNode(ctx, { buffer });
    const base = ev.fine ? Math.pow(2, ev.fine / 1200) : 1;
    let minRate = base;
    if (base !== 1 || ev.glides?.length) source.playbackRate.setValueAtTime(base, at);
    if (ev.glides?.length && !pads) {
      let rate = base;
      for (const g of ev.glides) {
        const target = base * Math.pow(2, g.semis / 12);
        const t0 = at + g.at * secondsPerTick;
        source.playbackRate.setValueAtTime(rate, t0);
        source.playbackRate.exponentialRampToValueAtTime(target, t0 + Math.max(0.005, g.length * secondsPerTick));
        rate = target;
        minRate = Math.min(minRate, target);
      }
    }

    const gain = new GainNode(ctx);
    source.connect(gain);
    if (ev.pan) gain.connect(new StereoPannerNode(ctx, { pan: Math.max(-1, Math.min(1, ev.pan)) })).connect(input);
    else gain.connect(input);

    const cutAtEnd = !pads && !ev.fromStep && !!inst && !inst.usesDuration;
    let fadeAt: number | null = null;
    let end = at + buffer.duration / minRate;
    if (cutAtEnd) {
      const noteEnd = at + ev.lengthTicks * secondsPerTick;
      if (noteEnd + RING_RELEASE < end) {
        fadeAt = noteEnd;
        gain.gain.setValueAtTime(1, noteEnd);
        gain.gain.exponentialRampToValueAtTime(RING_FLOOR, noteEnd + RING_RELEASE);
        gain.gain.linearRampToValueAtTime(0, noteEnd + RING_RELEASE + 0.01);
        end = noteEnd + RING_RELEASE + 0.01;
      }
    }
    source.start(at);
    const voice: PoolVoice = { source, gain, start: at, fadeAt, fade: RING_RELEASE, exp: true, end, keys, stopped: false };
    if (keys.length) {
      // A later voice was scheduled first (swing across scheduler windows): it cuts this one.
      let cutAt = Infinity;
      for (const v of this.voices) if (v.start > at + 1e-4 && v.keys.some((k) => keys.includes(k))) cutAt = Math.min(cutAt, v.start);
      if (cutAt < voice.end) this.choke(voice, cutAt);
    }
    this.voices.push(voice);
    return true;
  }

  private choke(v: PoolVoice, t: number) {
    const left = this.holdAt(v, t);
    const end = t + CHOKE * left;
    if (left > 0) v.gain.gain.linearRampToValueAtTime(0, end);
    v.fadeAt = t - CHOKE * (1 - left);
    v.fade = CHOKE;
    v.exp = false;
    if (!v.stopped) {
      v.stopped = true;
      try { v.source.stop(end + 0.002); } catch { /* not started */ }
    }
    v.end = Math.min(v.end, end);
  }

  /**
   * Drops the voice's gain automation from `t` on and keeps the gain it has at `t` (also in the middle
   * of a fade), so a new fade starts there without a jump. Returns that gain.
   */
  private holdAt(v: PoolVoice, t: number): number {
    const g = v.gain.gain;
    const k = v.fadeAt === null || t <= v.fadeAt ? 0 : (t - v.fadeAt) / v.fade;
    const level = k <= 0 ? 1 : v.exp ? (k >= 1 ? 0 : RING_FLOOR ** k) : Math.max(0, 1 - k);
    g.cancelScheduledValues(t);
    // After the cancel the last event left is the fade's start (setValueAtTime(1, fadeAt)), so a ramp
    // of the same kind to `level` at `t` redraws the cut-off part of the fade exactly.
    if (level >= 1) g.setValueAtTime(1, t);
    else if (v.exp && level > 0) g.exponentialRampToValueAtTime(level, t);
    else g.linearRampToValueAtTime(level, t);
    return level;
  }

  /** Fades every voice out (transport stop). */
  stopAll(now = this.graph.ctx.currentTime) {
    for (const v of this.voices) {
      this.holdAt(v, now);
      v.gain.gain.setTargetAtTime(0, now, 0.01);
      if (!v.stopped) {
        v.stopped = true;
        try { v.source.stop(now + 0.08); } catch { /* not started */ }
      }
    }
    this.voices = [];
  }

  /** Forgets voices that ended before `now`. */
  prune(now = this.graph.ctx.currentTime) {
    if (this.voices.length) this.voices = this.voices.filter((v) => v.end >= now);
  }
}
