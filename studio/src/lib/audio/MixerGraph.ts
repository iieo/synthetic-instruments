import { MASTER_ID, type Channel, type FxSlot, type Id, type MixerTrack, type ParamPath, type Project } from '../model/types';
import { getFx, resolveFxParams } from './fx/registry';
import type { FxClock, FxInstance, FxParamOptions } from './fx/types';
import { isFxReady, prepareFx } from './worklets';

const SMOOTH = 0.012;
/** Fade out and in around a rebuild of an effect chain, so reconnecting doesn't click. */
const CHAIN_FADE = 0.01;
const MAX_COMPENSATION = 1;

const isOffline = (ctx: BaseAudioContext) => typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;

function setValue(ctx: BaseAudioContext, p: AudioParam, v: number, time?: number, ramp = false) {
  if (time !== undefined && ramp) p.linearRampToValueAtTime(v, time);
  else if (isOffline(ctx) || time !== undefined) p.setValueAtTime(v, time ?? 0);
  else p.setTargetAtTime(v, ctx.currentTime, SMOOTH);
}

class FxSlotNode {
  readonly input: GainNode;
  readonly output: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private dryDelay: DelayNode | null = null;
  inst: FxInstance | null = null;
  slot: FxSlot;
  private disposed = false;

  constructor(private ctx: BaseAudioContext, slot: FxSlot, private host: FxHost) {
    this.slot = slot;
    this.input = new GainNode(ctx);
    this.output = new GainNode(ctx);
    this.dry = new GainNode(ctx);
    this.wet = new GainNode(ctx);
    this.input.connect(this.dry).connect(this.output);
    const def = getFx(slot.type);
    if (def && isFxReady(ctx, def)) this.build();
    else if (def) {
      // Worklet not loaded yet: pass dry until it is, then build in place.
      prepareFx(ctx, def).then(() => {
        if (this.disposed) return;
        this.build();
        this.applyMix();
        if (this.latency > 0) this.host.latencyChanged();
      }).catch((e) => console.error(`Effekt ${slot.type} konnte nicht vorbereitet werden`, e));
    }
    this.applyMix(true);
  }

  /** Delay of this slot in seconds; wet and dry path line up at it. */
  get latency(): number {
    return this.inst?.latency && this.inst.latency > 0 ? this.inst.latency : 0;
  }

  private build() {
    const def = getFx(this.slot.type);
    if (!def) return;
    try {
      const inst = def.create(this.ctx, resolveFxParams(def, this.slot.params));
      this.input.connect(inst.input);
      inst.output.connect(this.wet).connect(this.output);
      if (inst.latency && inst.latency > 0) {
        // Delay the dry path by the effect latency so Mix < 100 % doesn't comb-filter.
        this.input.disconnect(this.dry);
        this.dryDelay = new DelayNode(this.ctx, { maxDelayTime: Math.max(1, inst.latency), delayTime: inst.latency });
        this.input.connect(this.dryDelay).connect(this.dry);
      }
      if (inst.sidechain) this.host.sidechainBus.connect(inst.sidechain);
      inst.setClock?.(this.host.clock());
      this.inst = inst;
    } catch (e) {
      console.error(`Effekt ${this.slot.type} konnte nicht erstellt werden`, e);
      this.inst = null;
    }
  }

  private applyMix(initial = false) {
    const on = this.slot.enabled && !!this.inst;
    const mix = on ? Math.max(0, Math.min(1, this.slot.mix)) : 0;
    if (initial) { this.dry.gain.value = 1 - mix; this.wet.gain.value = mix; return; }
    // Equal-gain crossfade between dry and wet, smoothed: no clicks on bypass.
    setValue(this.ctx, this.dry.gain, 1 - mix);
    setValue(this.ctx, this.wet.gain, mix);
  }

  update(slot: FxSlot) {
    const prev = this.slot;
    this.slot = slot;
    if (prev.enabled !== slot.enabled || prev.mix !== slot.mix) this.applyMix();
    if (prev.params !== slot.params && this.inst) {
      const def = getFx(slot.type);
      const params = def ? resolveFxParams(def, slot.params) : slot.params;
      for (const [k, v] of Object.entries(params)) if (prev.params[k] !== slot.params[k]) this.inst.setParam(k, v);
    }
  }

  dispose() {
    this.disposed = true;
    this.input.disconnect();
    this.output.disconnect();
    this.dry.disconnect();
    this.wet.disconnect();
    this.dryDelay?.disconnect();
    if (this.inst?.sidechain) try { this.host.sidechainBus.disconnect(this.inst.sidechain); } catch { /* already gone */ }
    this.inst?.dispose();
  }
}

interface FxHost {
  sidechainBus: GainNode;
  clock(): FxClock;
  latencyChanged(): void;
}

interface SendNodes {
  /** Latency compensation of this route. */
  delay: DelayNode;
  gain: GainNode;
  /** Feeds the target's sidechain bus; open unless the track is muted (solo keeps it open). */
  sc: GainNode;
  target: TrackStrip;
  amount: number;
  comp: number;
}

/**
 * Insert or master. Signal: direct -> directDelay -> input (+ routed tracks) -> FX chain -> chainOut
 * -> fader -> panner -> mute -> outDelay -> output track. Sends tap the panner through their own
 * delay, so the sidechain keeps running while solo mutes the track.
 */
class TrackStrip implements FxHost {
  /** Channels, audio clips and recordings connect here. */
  readonly direct: GainNode;
  private readonly directDelay: DelayNode;
  /** Sum of the delayed direct input and every track routed here; the FX chain starts here. */
  readonly input: GainNode;
  private readonly chainOut: GainNode;
  /** Volume only (sync and automation). Mute and solo live in `mute`. */
  readonly fader: GainNode;
  readonly panner: StereoPannerNode;
  readonly mute: GainNode;
  readonly outDelay: DelayNode;
  readonly analyser: AnalyserNode;
  readonly analyserL: AnalyserNode;
  readonly analyserR: AnalyserNode;
  /** Sum of every track that sends into this one, for sidechain inputs of its effects. */
  readonly sidechainBus: GainNode;
  private splitter: ChannelSplitterNode;
  fx: FxSlotNode[] = [];
  sends = new Map<Id, SendNodes>();
  track: MixerTrack | null = null;
  outputTarget: AudioNode | null = null;
  outputStrip: TrackStrip | null = null;
  silenced: boolean | null = null;
  directComp = 0;
  outComp = 0;
  private rebuildTimer: ReturnType<typeof setTimeout> | undefined;
  private retired: FxSlotNode[] = [];

  constructor(private ctx: BaseAudioContext, readonly clock: () => FxClock, readonly latencyChanged: () => void) {
    this.direct = new GainNode(ctx);
    this.directDelay = new DelayNode(ctx, { maxDelayTime: MAX_COMPENSATION, delayTime: 0 });
    this.input = new GainNode(ctx);
    this.chainOut = new GainNode(ctx);
    this.fader = new GainNode(ctx);
    this.panner = new StereoPannerNode(ctx);
    this.mute = new GainNode(ctx);
    this.outDelay = new DelayNode(ctx, { maxDelayTime: MAX_COMPENSATION, delayTime: 0 });
    this.analyser = new AnalyserNode(ctx, { fftSize: 1024 });
    this.analyserL = new AnalyserNode(ctx, { fftSize: 1024 });
    this.analyserR = new AnalyserNode(ctx, { fftSize: 1024 });
    this.splitter = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    this.sidechainBus = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit' });
    this.direct.connect(this.directDelay).connect(this.input);
    this.chainOut.connect(this.fader).connect(this.panner).connect(this.mute);
    this.mute.connect(this.outDelay);
    this.mute.connect(this.analyser);
    this.mute.connect(this.splitter);
    this.splitter.connect(this.analyserL, 0);
    this.splitter.connect(this.analyserR, 1);
  }

  /** Sum of the latencies of the effect chain. */
  get chainLatency(): number {
    return this.fx.reduce((sum, s) => sum + s.latency, 0);
  }

  /** Slots removed from the chain; they stay connected until the chain is faded out. */
  retire(nodes: Iterable<FxSlotNode>) {
    this.retired.push(...nodes);
  }

  rebuildChain(immediate = false) {
    clearTimeout(this.rebuildTimer);
    this.rebuildTimer = undefined;
    const live = !immediate && !isOffline(this.ctx) && (this.ctx as AudioContext).state === 'running';
    if (!live) {
      this.connectChain();
      const g = this.chainOut.gain;
      const now = this.ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(1, now);
      return;
    }
    const g = this.chainOut.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + CHAIN_FADE);
    this.rebuildTimer = setTimeout(() => {
      this.rebuildTimer = undefined;
      this.connectChain();
      const t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(1, t + CHAIN_FADE);
    }, CHAIN_FADE * 1000 + 5);
  }

  private connectChain() {
    this.input.disconnect();
    for (const s of this.fx) s.output.disconnect();
    for (const s of this.retired) s.dispose();
    this.retired = [];
    let prev: AudioNode = this.input;
    for (const s of this.fx) { prev.connect(s.input); prev = s.output; }
    prev.connect(this.chainOut);
  }

  /** Mute and solo: the main output and audible sends close, sidechain feeds only close on mute. */
  applyMute(silenced: boolean) {
    this.silenced = silenced;
    setValue(this.ctx, this.mute.gain, silenced ? 0 : 1);
    for (const sn of this.sends.values()) {
      setValue(this.ctx, sn.gain.gain, silenced ? 0 : sn.amount);
      setValue(this.ctx, sn.sc.gain, this.track?.mute ? 0 : 1);
    }
  }

  setCompensation(directComp: number, outComp: number) {
    if (directComp !== this.directComp) setValue(this.ctx, this.directDelay.delayTime, (this.directComp = directComp));
    if (outComp !== this.outComp) setValue(this.ctx, this.outDelay.delayTime, (this.outComp = outComp));
  }

  dispose() {
    clearTimeout(this.rebuildTimer);
    for (const n of [this.direct, this.directDelay, this.input, this.chainOut, this.fader, this.panner, this.mute, this.outDelay,
      this.analyser, this.splitter, this.sidechainBus]) n.disconnect();
    for (const s of this.sends.values()) for (const n of [s.delay, s.gain, s.sc]) n.disconnect();
    for (const s of [...this.fx, ...this.retired]) s.dispose();
    this.retired = [];
  }
}

class ChannelStrip {
  readonly input: GainNode;
  readonly volume: GainNode;
  readonly panner: StereoPannerNode;
  readonly mute: GainNode;
  channel: Channel | null = null;
  target: Id | null = null;
  silenced: boolean | null = null;

  constructor(ctx: BaseAudioContext) {
    this.input = new GainNode(ctx);
    this.volume = new GainNode(ctx);
    this.panner = new StereoPannerNode(ctx);
    this.mute = new GainNode(ctx);
    this.input.connect(this.volume).connect(this.panner).connect(this.mute);
  }

  dispose() {
    this.input.disconnect();
    this.volume.disconnect();
    this.panner.disconnect();
    this.mute.disconnect();
  }
}

/**
 * Tracks that stay audible while an insert is soloed, or null without solo: the soloed tracks,
 * every track that feeds them, every track they feed (output and sends above 0, down to master)
 * and master. Sidechain-only sends (level 0) don't keep a track audible.
 */
export function soloAudible(list: readonly MixerTrack[]): Set<Id> | null {
  if (!list.some((t) => t.solo && t.id !== MASTER_ID)) return null;
  const ids = new Set(list.map((t) => t.id));
  const down = new Map<Id, Id[]>();
  const up = new Map<Id, Id[]>();
  for (const t of list) {
    if (t.id === MASTER_ID) continue;
    const targets = [ids.has(t.output) ? t.output : MASTER_ID, ...t.sends.filter((s) => s.amount > 0 && ids.has(s.targetId)).map((s) => s.targetId)];
    for (const to of targets) {
      down.set(t.id, [...(down.get(t.id) ?? []), to]);
      up.set(to, [...(up.get(to) ?? []), t.id]);
    }
  }
  const soloed = list.filter((t) => t.solo && t.id !== MASTER_ID).map((t) => t.id);
  const audible = new Set<Id>([MASTER_ID, ...soloed]);
  for (const edges of [down, up]) {
    const seen = new Set(soloed);
    const stack = [...soloed];
    while (stack.length) {
      for (const n of edges.get(stack.pop()!) ?? []) if (!seen.has(n)) { seen.add(n); audible.add(n); stack.push(n); }
    }
  }
  return audible;
}

/**
 * Web Audio graph for Channel Rack and mixer: channel strip -> insert track -> ... -> master -> destination.
 * Call sync(project) after every project change; unchanged tracks/channels (same object) are skipped.
 * The same class runs in an OfflineAudioContext for WAV export.
 */
export class MixerGraph {
  private tracks = new Map<Id, TrackStrip>();
  private channels = new Map<Id, ChannelStrip>();
  private clockState: FxClock | null = null;
  private totalLatency = 0;
  private readonly getClock = () => this.clockState ?? { bpm: 120, time: this.ctx.currentTime, beat: 0 };
  private readonly onLatency = () => this.compensate();

  constructor(readonly ctx: BaseAudioContext, private destination: AudioNode = ctx.destination) {}

  /** Current musical clock (tempo-synced effects). */
  get clock(): FxClock { return this.getClock(); }

  /**
   * Seconds from a channel input to the destination after latency compensation: the largest
   * effect latency along any route. Every track and channel is delayed to it.
   */
  get latency(): number { return this.totalLatency; }

  /**
   * Anchors tempo-synced effects: at context time `time` the song is at quarter note `beat`.
   * Transport calls this on play; sync() re-anchors on tempo changes.
   */
  setClock(clock: FxClock) {
    this.clockState = { ...clock };
    for (const strip of this.tracks.values()) for (const s of strip.fx) s.inst?.setClock?.(this.clockState);
  }

  /** Running effect of a slot, e.g. for probe() in the UI. */
  fxInstance(trackId: Id, slotId: Id): FxInstance | null {
    return this.tracks.get(trackId)?.fx.find((s) => s.slot.id === slotId)?.inst ?? null;
  }

  /** Post-fader analysers per side [left, right], for stereo meters. */
  meterStereo(trackId: Id): [AnalyserNode, AnalyserNode] | null {
    const t = this.tracks.get(trackId);
    return t ? [t.analyserL, t.analyserR] : null;
  }

  /** Node that notes of a channel connect to. */
  channelInput(channelId: Id): AudioNode | null {
    return this.channels.get(channelId)?.input ?? null;
  }

  /** Node that audio clips or recordings for a mixer track connect to. */
  trackInput(trackId: Id): AudioNode | null {
    return (this.tracks.get(trackId) ?? this.tracks.get(MASTER_ID))?.direct ?? null;
  }

  /** Post-fader analyser of a track, for meters. */
  meter(trackId: Id): AnalyserNode | null {
    return this.tracks.get(trackId)?.analyser ?? null;
  }

  sync(project: Project) {
    const ctx = this.ctx;
    const c = this.clockState;
    if (!c) this.clockState = { bpm: project.bpm, time: ctx.currentTime, beat: 0 };
    else if (c.bpm !== project.bpm) {
      const now = ctx.currentTime;
      this.setClock({ bpm: project.bpm, time: now, beat: c.beat + ((now - c.time) * c.bpm) / 60 });
    }
    const list = project.mixer.tracks;

    const ids = new Set(list.map((t) => t.id));
    for (const [id, strip] of this.tracks) if (!ids.has(id)) { strip.dispose(); this.tracks.delete(id); }
    for (const t of list) if (!this.tracks.has(t.id)) this.tracks.set(t.id, new TrackStrip(ctx, this.getClock, this.onLatency));

    const changed = new Set<TrackStrip>();
    for (const t of list) {
      const strip = this.tracks.get(t.id)!;
      const prev = strip.track;
      const expectedOut = t.id === MASTER_ID ? null : (this.tracks.get(t.output) ?? this.tracks.get(MASTER_ID))!;
      const routingStale = strip.outputStrip !== expectedOut
        || [...strip.sends.entries()].some(([tid, sn]) => this.tracks.get(tid) !== sn.target);
      if (prev === t && !routingStale) continue;
      strip.track = t;
      changed.add(strip);

      if (!prev || prev.fx !== t.fx) this.syncFx(strip, t.fx, !prev);

      setValue(ctx, strip.fader.gain, t.volume);
      setValue(ctx, strip.panner.pan, Math.max(-1, Math.min(1, t.pan)));

      const outStrip = expectedOut;
      const target = outStrip?.input ?? this.destination;
      if (strip.outputTarget !== target) {
        if (strip.outputTarget) strip.outDelay.disconnect(strip.outputTarget);
        strip.outDelay.connect(target);
        strip.outputTarget = target;
        strip.outputStrip = outStrip;
      }

      if (!prev || prev.sends !== t.sends || routingStale) {
        // Post-fader sends. Every send also feeds the target's sidechain bus; level 0 is sidechain only.
        const want = new Map(t.id === MASTER_ID ? [] : t.sends.filter((s) => this.tracks.has(s.targetId)).map((s) => [s.targetId, s.amount]));
        for (const [tid, sn] of strip.sends) {
          if (want.has(tid) && this.tracks.get(tid) === sn.target) continue;
          strip.panner.disconnect(sn.delay);
          for (const n of [sn.delay, sn.gain, sn.sc]) n.disconnect();
          strip.sends.delete(tid);
        }
        for (const [tid, amount] of want) {
          const sn = strip.sends.get(tid);
          if (sn) { sn.amount = Math.max(0, amount); continue; }
          const target = this.tracks.get(tid)!;
          const delay = new DelayNode(ctx, { maxDelayTime: MAX_COMPENSATION, delayTime: 0 });
          const gain = new GainNode(ctx, { gain: 0 });
          const sc = new GainNode(ctx, { gain: 0 });
          strip.panner.connect(delay);
          delay.connect(gain).connect(target.input);
          delay.connect(sc).connect(target.sidechainBus);
          strip.sends.set(tid, { delay, gain, sc, target, amount: Math.max(0, amount), comp: 0 });
        }
      }
    }

    // Solo depends on the routing of every track, so it is evaluated for all of them on each sync.
    const audible = soloAudible(list);
    for (const t of list) {
      const strip = this.tracks.get(t.id)!;
      const silenced = t.mute || (audible !== null && !audible.has(t.id));
      if (silenced !== strip.silenced || changed.has(strip)) strip.applyMute(silenced);
    }

    const anyChannelSolo = project.channels.some((c) => c.solo);
    const chIds = new Set(project.channels.map((c) => c.id));
    for (const [id, strip] of this.channels) if (!chIds.has(id)) { strip.dispose(); this.channels.delete(id); }
    for (const c of project.channels) {
      let strip = this.channels.get(c.id);
      if (!strip) { strip = new ChannelStrip(ctx); this.channels.set(c.id, strip); }
      const silenced = c.mute || (anyChannelSolo && !c.solo);
      if (silenced !== strip.silenced) { strip.silenced = silenced; setValue(ctx, strip.mute.gain, silenced ? 0 : 1); }
      const target = this.tracks.has(c.mixerTrack) ? c.mixerTrack : MASTER_ID;
      if (strip.channel === c && strip.target === target) continue;
      if (strip.channel !== c) {
        setValue(ctx, strip.volume.gain, c.volume);
        setValue(ctx, strip.panner.pan, Math.max(-1, Math.min(1, c.pan)));
      }
      strip.channel = c;
      if (strip.target !== target) {
        strip.mute.disconnect();
        strip.mute.connect(this.tracks.get(target)!.direct);
        strip.target = target;
      }
    }

    this.compensate();
  }

  /**
   * Latency compensation. Every track input lines up at the latest arrival of the tracks routed
   * into it: direct inputs wait in directDelay, each route (output, send) waits for the difference.
   * Thus everything reaches master, and every bus, at the same time.
   */
  private compensate() {
    const strips = [...this.tracks.values()];
    const incoming = new Map<TrackStrip, TrackStrip[]>();
    for (const s of strips) {
      for (const u of [s.outputStrip, ...[...s.sends.values()].map((sn) => sn.target)]) {
        if (u) incoming.set(u, [...(incoming.get(u) ?? []), s]);
      }
    }
    const arrival = new Map<TrackStrip, number>();
    const visiting = new Set<TrackStrip>();
    const arrive = (u: TrackStrip): number => {
      const known = arrival.get(u);
      if (known !== undefined) return known;
      if (visiting.has(u)) return 0;
      visiting.add(u);
      let a = 0;
      for (const s of incoming.get(u) ?? []) a = Math.max(a, arrive(s) + s.chainLatency);
      visiting.delete(u);
      arrival.set(u, Math.min(a, MAX_COMPENSATION));
      return arrival.get(u)!;
    };
    const comp = (s: TrackStrip, u: TrackStrip) => Math.max(0, Math.min(MAX_COMPENSATION, arrive(u) - arrive(s) - s.chainLatency));
    for (const s of strips) {
      s.setCompensation(arrive(s), s.outputStrip ? comp(s, s.outputStrip) : 0);
      for (const sn of s.sends.values()) {
        const d = comp(s, sn.target);
        if (d !== sn.comp) setValue(this.ctx, sn.delay.delayTime, (sn.comp = d));
      }
    }
    const master = this.tracks.get(MASTER_ID);
    this.totalLatency = master ? arrive(master) + master.chainLatency : 0;
  }

  private syncFx(strip: TrackStrip, slots: FxSlot[], initial: boolean) {
    const old = new Map(strip.fx.map((n) => [n.slot.id, n]));
    const next: FxSlotNode[] = [];
    for (const s of slots) {
      const node = old.get(s.id);
      if (node && node.slot.type === s.type) { node.update(s); next.push(node); old.delete(s.id); }
      else next.push(new FxSlotNode(this.ctx, s, strip));
    }
    strip.retire(old.values());
    const orderChanged = next.length !== strip.fx.length || next.some((n, i) => n !== strip.fx[i]);
    strip.fx = next;
    if (orderChanged || initial) strip.rebuildChain(initial);
  }

  /**
   * Sets an automatable parameter (see ParamPath in model/types.ts). Returns false for unknown paths.
   * Without `time` it glides to the value now; with `time` it steps there at that context time, or
   * with `opts.ramp` ramps linearly from the previous automation value to arrive there. Volume
   * moves the fader only, so mute and solo hold. The value holds until the next sync() of that
   * track/channel or the next automation value.
   */
  setParam(path: ParamPath, value: number, time?: number, opts?: FxParamOptions): boolean {
    if (!Number.isFinite(value)) return false;
    const [scope, id, a, b, c] = path.split('/');
    const ramp = !!opts?.ramp;
    if (scope === 'mixer') {
      const strip = this.tracks.get(id);
      if (!strip) return false;
      if (a === 'volume') setValue(this.ctx, strip.fader.gain, Math.max(0, value), time, ramp);
      else if (a === 'pan') setValue(this.ctx, strip.panner.pan, Math.max(-1, Math.min(1, value)), time, ramp);
      else if (a === 'fx') {
        const slot = strip.fx.find((s) => s.slot.id === b);
        if (!slot?.inst || !c) return false;
        const spec = getFx(slot.slot.type)?.params.find((p) => p.id === c);
        const clamped = spec ? Math.max(spec.min, Math.min(spec.max, value)) : value;
        slot.inst.setParam(c, clamped, time, opts);
      } else return false;
      return true;
    }
    if (scope === 'channel') {
      const strip = this.channels.get(id);
      if (!strip) return false;
      if (a === 'volume') setValue(this.ctx, strip.volume.gain, Math.max(0, value), time, ramp);
      else if (a === 'pan') setValue(this.ctx, strip.panner.pan, Math.max(-1, Math.min(1, value)), time, ramp);
      else return false;
      return true;
    }
    return false;
  }

  dispose() {
    for (const s of this.channels.values()) s.dispose();
    for (const s of this.tracks.values()) s.dispose();
    this.channels.clear();
    this.tracks.clear();
  }
}
