import { toast } from 'sonner';
import { create } from 'zustand';
import { useWindows } from '../../components/shell/windows';
import { newId } from '../model/defaults';
import { secondsPerTick, ticksPerBar, ticksPerBeat } from '../model/time';
import { MASTER_ID, TICKS_PER_STEP, type Id, type Project } from '../model/types';
import { isTauri, openFile } from '../platform';
import { useStudio } from '../store';
import { useSession } from '../store/session';
import { assetStore } from './assets';
import { getEngine } from './engine';
import { useTransport, type PlayStateEvent } from './Transport';
import { audioBufferChannels, bytesToBase64, encodeWav } from './wav';
import { barRange, captureWindow, ensureRecordingTarget, takePasses, takeSpan } from './vocals';
import { loadWorkletModule, workletUrl } from './worklets';

export interface InputDevice {
  id: string;
  label: string;
}

export interface RecordingState {
  devices: InputDevice[];
  /** Chosen input device; null = system default. */
  deviceId: string | null;
  /** Microphone stream is open. */
  inputEnabled: boolean;
  /** Opening the stream (permission prompt). */
  opening: boolean;
  /** Input audible through the armed track and its effects. */
  monitoring: boolean;
  /** Input peak, 0..1 (about 10 updates per second). */
  level: number;
  /** Channels of the open input (1 or 2). */
  channels: number;
  /** Capturing right now (between Play with Record and Stop). */
  capturing: boolean;
  bitDepth: 16 | 24;
  error: string | null;
  /** Number of the next take ("Aufnahme N"). */
  nextTake: number;
  /** Last recorded take (for analysis and the UI). */
  lastTake: PlacedTake | null;
  /** Punch range in song ticks: only this part becomes the clip. Null = record from the play start to Stop. */
  punch: [number, number] | null;
  /** Bars played before the punch range when the take is started with "Aufnahme starten". */
  preroll: number;
}

export const useRecording = create<RecordingState>()(() => ({
  devices: [],
  deviceId: null,
  inputEnabled: false,
  opening: false,
  monitoring: false,
  level: 0,
  channels: 1,
  capturing: false,
  bitDepth: 24,
  error: null,
  nextTake: 1,
  lastTake: null,
  punch: null,
  preroll: 1,
}));

const set = (patch: Partial<RecordingState>) => useRecording.setState(patch);

// ---------- live nodes ----------

let stream: MediaStream | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let analyser: AnalyserNode | null = null;
let monitorGain: GainNode | null = null;
let monitorTarget: AudioNode | null = null;
let silentSink: GainNode | null = null;
let recorder: AudioWorkletNode | null = null;
let openSeq = 0;
let takeSeq = 0;
const activeTakes = new Map<number, { take: Take; resolve: () => void }>();
let levelTimer: ReturnType<typeof setInterval> | null = null;
let unsubStudio: (() => void) | null = null;
let unsubTransport: (() => void) | null = null;

/** Analyser on the raw input (for meters). Null while the input is off. */
export const inputAnalyser = (): AnalyserNode | null => analyser;

/** First armed mixer track, else master. */
export function armedTrackId(project: Project = useStudio.getState().project): Id {
  return project.mixer.tracks.find((t) => t.armed)?.id ?? MASTER_ID;
}

export const MIC_DENIED_TAURI = 'Synth Studio darf das Mikrofon nicht benutzen. Erlaube es unter Systemeinstellungen > Datenschutz & Sicherheit > Mikrofon > Synth Studio, starte die App neu und öffne den Eingang noch einmal.';
const MIC_DENIED_BROWSER = 'Zugriff auf das Mikrofon wurde verweigert. Erlaube ihn für diese Seite (Schloss-Symbol in der Adressleiste) und unter Systemeinstellungen > Datenschutz & Sicherheit > Mikrofon für den Browser.';

function describeError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return isTauri() ? MIC_DENIED_TAURI : MIC_DENIED_BROWSER;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Kein Mikrofon gefunden. Schließe ein Mikrofon oder Audio-Interface an oder wähle oben ein anderes Gerät.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'Das Mikrofon ist belegt oder lässt sich nicht öffnen. Schließe andere Programme, die es nutzen, und versuche es noch einmal.';
  if (typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia) {
    return typeof window !== 'undefined' && !window.isSecureContext
      ? 'Mikrofon-Aufnahme braucht eine sichere Verbindung (https oder localhost).'
      : 'Audio-Eingänge werden in dieser Umgebung nicht unterstützt.';
  }
  return `Eingang konnte nicht geöffnet werden: ${e instanceof Error ? e.message : String(e)}`;
}

/** Input devices. Labels are only filled after the microphone was allowed once. */
export async function listInputDevices(): Promise<InputDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  const devices = all
    .filter((d) => d.kind === 'audioinput')
    .map((d, i) => ({ id: d.deviceId, label: d.label || (d.deviceId === 'default' ? 'Standardeingang' : `Eingang ${i + 1}`) }));
  set({ devices });
  return devices;
}

export async function setInputDevice(id: string | null): Promise<void> {
  set({ deviceId: id || null });
  if (useRecording.getState().inputEnabled) {
    closeInput();
    await enableInput();
  }
}

/** Asks for the microphone (only call from a user action) and opens the input. */
export async function enableInput(): Promise<void> {
  const st = useRecording.getState();
  if (st.inputEnabled || st.opening) return;
  if (!navigator.mediaDevices?.getUserMedia) { inputFailed(describeError(null)); return; }
  set({ opening: true, error: null });
  const seq = ++openSeq;
  const { ctx } = getEngine();
  let openedStream: MediaStream | null = null;
  try {
    await ctx.resume();
    if (seq !== openSeq) { set({ opening: false }); return; }
    const s = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: st.deviceId ? { exact: st.deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: { ideal: 2 },
        sampleRate: { ideal: ctx.sampleRate },
      },
    });
    openedStream = s;
    if (seq !== openSeq) { s.getTracks().forEach((t) => t.stop()); set({ opening: false }); return; }
    await loadWorkletModule(ctx, workletUrl('recorder'));
    if (seq !== openSeq) { s.getTracks().forEach((t) => t.stop()); set({ opening: false }); return; }
    stream = s;
    openedStream = null;
    const track = s.getAudioTracks()[0];
    const channels = Math.min(2, Math.max(1, track?.getSettings().channelCount ?? 1));
    source = new MediaStreamAudioSourceNode(ctx, { mediaStream: s });
    analyser = new AnalyserNode(ctx, { fftSize: 1024 });
    source.connect(analyser);
    recorder = new AudioWorkletNode(ctx, 'recorder', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCount: channels, channelCountMode: 'explicit', channelInterpretation: 'discrete',
    });
    recorder.port.onmessage = (m: MessageEvent) => {
      const d = m.data as
        | { type: 'chunk'; takeId?: number; frame: number; data: Float32Array[] }
        | { type: 'end'; takeId?: number };
      const entry = d.takeId !== undefined ? activeTakes.get(d.takeId) : undefined;
      if (!entry) return;
      if (d.type === 'chunk') {
        if (entry.take.firstFrame < 0) entry.take.firstFrame = d.frame;
        entry.take.chunks.push(d.data);
      } else {
        activeTakes.delete(d.takeId!);
        entry.resolve();
      }
    };
    source.connect(recorder);
    // Silent output keeps the node pulled by the graph.
    silentSink = new GainNode(ctx, { gain: 0 });
    recorder.connect(silentSink).connect(ctx.destination);
    monitorGain = new GainNode(ctx, { gain: 0 });
    source.connect(monitorGain);
    track?.addEventListener('ended', () => {
      const msg = 'Das Mikrofon wurde getrennt. Schließe es wieder an oder wähle ein anderes Gerät und öffne den Eingang neu.';
      const t = take;
      if (t) {
        // Keep what was sung so far: stopping the transport finishes the take, then the input closes.
        getEngine().transport.stop();
        void t.done.then(() => { closeInput(); set({ error: `${msg} Die Aufnahme bis hierhin wurde gespeichert.` }); });
        return;
      }
      closeInput();
      set({ error: msg });
    });
    set({ inputEnabled: true, opening: false, channels });
    startLevelMeter();
    attachListeners();
    routeMonitor();
    void listInputDevices();
    // Record was armed and Play pressed before the microphone was open: start recording now.
    if (useTransport.getState().recording && getEngine().transport.state.playing && !take) startCaptureNow();
  } catch (e) {
    openedStream?.getTracks().forEach((t) => t.stop());
    closeInput();
    inputFailed(describeError(e));
  }
}

/** Shown in the panel; also as toast while Record is armed, so it is not lost when the panel is closed. */
function inputFailed(msg: string) {
  set({ opening: false, error: msg });
  if (useTransport.getState().recording) toast.error('Aufnahme nicht möglich', { id: 'recording', description: msg, duration: 12000 });
}

export function disableInput(): void {
  closeInput();
  set({ error: null });
}

function closeInput() {
  openSeq++;
  // Keeps what arrived so far (the recorder's last unflushed block is lost with the node).
  if (take) stopTake(take, getEngine().ctx.currentTime);
  for (const { resolve } of activeTakes.values()) resolve();
  activeTakes.clear();
  if (levelTimer) clearInterval(levelTimer);
  levelTimer = null;
  if (recorder) {
    recorder.port.onmessage = null;
    recorder.port.postMessage({ cmd: 'dispose' });
  }
  for (const n of [source, analyser, monitorGain, silentSink, recorder]) n?.disconnect();
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; source = null; analyser = null; monitorGain = null; monitorTarget = null; silentSink = null; recorder = null;
  unsubStudio?.(); unsubStudio = null;
  set({ inputEnabled: false, opening: false, level: 0 });
}

export function setMonitoring(on: boolean): void {
  set({ monitoring: on });
  routeMonitor();
}

/** Monitoring goes into the armed track's input, so its effects (e.g. autotune) are audible live. */
function routeMonitor() {
  if (!monitorGain) return;
  const { ctx, mixer } = getEngine();
  const target = mixer.trackInput(armedTrackId());
  if (target !== monitorTarget) {
    if (monitorTarget) monitorGain.disconnect(monitorTarget);
    if (target) monitorGain.connect(target);
    monitorTarget = target;
  }
  monitorGain.gain.setTargetAtTime(useRecording.getState().monitoring ? 1 : 0, ctx.currentTime, 0.015);
}

function startLevelMeter() {
  const buf = new Float32Array(1024);
  levelTimer = setInterval(() => {
    if (!analyser) return;
    analyser.getFloatTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]));
    const prev = useRecording.getState().level;
    const level = Math.max(peak, prev * 0.7);
    if (Math.abs(level - prev) > 0.002) set({ level });
  }, 100);
}

function listenToTransport() {
  if (!unsubTransport) unsubTransport = getEngine().transport.onPlayState(onPlayState);
}

function attachListeners() {
  listenToTransport();
  unsubStudio?.();
  let tracks = useStudio.getState().project.mixer.tracks;
  // Re-route the monitor when the armed track changes or its strip is rebuilt.
  unsubStudio = useStudio.subscribe((s) => {
    if (s.project.mixer.tracks === tracks) return;
    tracks = s.project.mixer.tracks;
    routeMonitor();
  });
}

// ---------- capture ----------

interface Take {
  chunks: Float32Array[][];
  firstFrame: number;
  /** Context time where the clip begins (tick `tick`). */
  time: number;
  tick: number;
  /** Context time of the punch out; null = until Stop. */
  until: number | null;
  spt: number;
  latency: number;
  mixerTrack: Id;
  /** Loop region of the transport at the start: a take that runs past its end is split into passes. */
  range: [number, number];
  /** Context time the take was stopped (Stop, disarm or punch out). */
  stoppedAt: number | null;
  /** Resolves once the worklet flushed. */
  done: Promise<void>;
  finished?: boolean;
}

let take: Take | null = null;
/** The last transport start, so a take can begin while the song already plays (Record pressed late). */
let lastStart: Extract<PlayStateEvent, { type: 'start' }> | null = null;

const MAX_LATENCY = 0.5;
const sane = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 && x < MAX_LATENCY ? x : 0);

/**
 * Input + output latency: what the user hears at context time t left the graph at t, reached the
 * speaker outputLatency later, and the voice singing along reaches the recorder input latency later.
 * WebKit reports some of these as 0, undefined or nonsense; such values count as 0.
 */
function roundTripLatency(): number {
  const { ctx } = getEngine();
  const trackLatency = (stream?.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number })?.latency;
  return sane(ctx.baseLatency) + sane(ctx.outputLatency) + sane(trackLatency);
}

/**
 * Offset of the recorded voice against the song clock: the music leaves the mixer
 * `MixerGraph.latency` after its scheduled time (latency compensation of the effect chains), then the
 * round trip through speaker and microphone follows.
 */
export function recordingOffset(): number {
  return roundTripLatency() + sane(getEngine().mixer.latency);
}

/** Delay of live monitoring in ms (input, armed track's effects, output), for the UI hint. */
export function monitorLatencyMs(): number {
  return Math.round(recordingOffset() * 1000);
}

function onPlayState(e: PlayStateEvent) {
  if (e.type === 'start') {
    lastStart = e;
    if (!useTransport.getState().recording) return;
    // Not open yet (Record armed and Play pressed right away): enableInput starts the take once it is.
    if (!recorder) { if (!useRecording.getState().opening) void enableInput(); return; }
    beginTake({ time: e.time, tick: e.tick, spt: e.secondsPerTick, captureFrom: e.countInTime });
  } else {
    lastStart = null;
    if (take) stopTake(take, e.time);
  }
}

/** Starts a take while the song already plays: at the current position, or at the play start during the count-in. */
function startCaptureNow() {
  const { ctx, transport } = getEngine();
  if (!transport.state.playing) return;
  const s = lastStart;
  const now = ctx.currentTime + 0.02;
  if (s && now <= s.time) beginTake({ time: s.time, tick: s.tick, spt: s.secondsPerTick, captureFrom: now });
  else beginTake({ time: now, tick: transport.tickAt(now), spt: s?.secondsPerTick ?? secondsPerTick(useStudio.getState().project.bpm), captureFrom: now });
}

function beginTake(start: { time: number; tick: number; spt: number; captureFrom: number }) {
  if (!recorder || take) return;
  const range = getEngine().transport.playRange;
  const { punch } = useRecording.getState();
  const w = captureWindow(start, punch, range);
  if (!w) {
    const bar = ticksPerBar(useStudio.getState().project.timeSig);
    notify('error', 'Nichts aufgenommen', `Die Wiedergabe lief schon hinter dem Aufnahmebereich (${barRange(punch![0], punch![1], bar)}). Starte vor dem Bereich oder schalte „Nur Bereich“ aus.`);
    return;
  }
  const takeId = ++takeSeq;
  let resolve!: () => void;
  const t: Take = {
    chunks: [], firstFrame: -1, time: w.time, tick: w.tick, until: w.until, spt: start.spt, latency: recordingOffset(),
    mixerTrack: armedTrackId(), range, stoppedAt: null, done: new Promise((r) => { resolve = r; }),
  };
  activeTakes.set(takeId, { take: t, resolve });
  take = t;
  recorder.port.postMessage({ cmd: 'start', at: w.captureFrom, takeId });
  // Punch out: the recorder stops by itself once the voice for the range end has arrived.
  if (w.until !== null) {
    recorder.port.postMessage({ cmd: 'stop', at: w.until + t.latency });
    void t.done.then(() => { if (take === t) { take = null; set({ capturing: false }); } finishCapture(t); });
  }
  set({ capturing: true, error: null });
}

/** Ends a take at context time `at` and places it once the recorder flushed. */
function stopTake(t: Take, at: number) {
  if (take === t) take = null;
  set({ capturing: false });
  if (t.stoppedAt !== null || t.finished) return;
  t.stoppedAt = at;
  // A punch take may already be complete; then this only fixes the stop time for the message.
  if (t.until === null || at < t.until + t.latency) recorder?.port.postMessage({ cmd: 'stop', at });
  // If the recorder never answers (no audio processing, e.g. a suspended context), keep what arrived.
  const watchdog = setTimeout(() => {
    for (const [id, e] of activeTakes) if (e.take === t) { activeTakes.delete(id); e.resolve(); }
  }, 1500);
  void t.done.then(() => { clearTimeout(watchdog); finishCapture(t); });
}

function notify(kind: 'success' | 'error', title: string, description: string) {
  if (kind === 'error') set({ error: `${title}: ${description}` });
  toast[kind](title, { id: 'recording', description, duration: kind === 'error' ? 12000 : 6000 });
}

function finishCapture(t: Take) {
  if (t.finished) return;
  t.finished = true;
  const { ctx } = getEngine();
  const sr = ctx.sampleRate;
  const total = t.chunks.reduce((n, c) => n + c[0].length, 0);
  const stoppedEarly = t.stoppedAt !== null && t.stoppedAt < t.time + t.latency + 0.05;
  if (t.firstFrame < 0 || !total) {
    notify('error', 'Nichts aufgenommen', stoppedEarly
      ? 'Gestoppt, bevor die Aufnahme begann (im Vorzähler oder Vorlauf).'
      : 'Vom Eingang kam kein Ton an. Prüfe unter Aufnahme im Mixer, ob der Eingang offen ist und der Pegel ausschlägt.');
    return;
  }
  const { skip, frames } = takeSpan(t.firstFrame, total, t.time, t.latency, sr, t.until);
  if (frames < sr * 0.05) {
    notify('error', 'Nichts aufgenommen', stoppedEarly
      ? 'Gestoppt, bevor die Aufnahme begann (im Vorzähler oder Vorlauf).'
      : 'Die Aufnahme war kürzer als 50 ms.');
    return;
  }
  const nch = t.chunks[0].length;
  const buffer = new AudioBuffer({ length: frames, numberOfChannels: nch, sampleRate: sr });
  for (let c = 0; c < nch; c++) {
    const out = buffer.getChannelData(c);
    let pos = -skip;
    for (const chunk of t.chunks) {
      const src = chunk[c] ?? chunk[0];
      const from = Math.max(0, -pos);
      const to = Math.min(src.length, frames - pos);
      if (to > from) out.set(src.subarray(from, to), pos + from);
      pos += src.length;
    }
  }
  const n = useRecording.getState().nextTake;
  set({ nextTake: n + 1 });
  const name = `Aufnahme ${n}`;
  let placed: PlacedTake;
  try {
    placed = placeTake(buffer, name, t.tick, t.mixerTrack, t.spt, t.range);
  } catch (e) {
    notify('error', `${name} ließ sich nicht ablegen`, e instanceof Error ? e.message : String(e));
    return;
  }
  useRecording.setState({ lastTake: placed, error: null });
  announce(name, placed, frames / sr);
}

function announce(name: string, placed: PlacedTake, seconds: number) {
  const p = useStudio.getState().project;
  const track = p.playlist.tracks.find((x) => x.id === placed.trackId)?.name ?? 'Aufnahme';
  const bar = ticksPerBar(p.timeSig);
  const secs = (Math.round(seconds * 10) / 10).toLocaleString('de-DE');
  const extra = [
    placed.movedTakes ? `${placed.movedTakes === 1 ? 'Ein älterer Take liegt' : `${placed.movedTakes} ältere Takes liegen`} jetzt stumm auf „${track} Takes“.` : '',
    placed.clipIds.length > 1 ? `${placed.clipIds.length - 1} frühere Loop-Durchgänge liegen stumm darunter.` : '',
  ].filter(Boolean).join(' ');
  toast.success(`${name} liegt auf Spur „${track}“, ${barRange(placed.start, placed.start + placed.length, bar)}`, {
    id: 'recording', description: `${secs} s.${extra ? ` ${extra}` : ''} Ziehen verschiebt den Clip.`, duration: 6000,
  });
  const audible = placed.clipIds[placed.clipIds.length - 1];
  useSession.getState().setClipSelection([audible]);
  if (typeof window !== 'undefined') useWindows.getState().open('playlist');
}

// ---------- assets and clips ----------

/** First playlist track without a clip in [start, end), else a new track. */
function freePlaylistTrack(start: number, end: number): Id {
  const { playlist } = useStudio.getState().project;
  const free = playlist.tracks.find((tr) => !playlist.clips.some((c) => c.trackId === tr.id && c.start < end && c.start + c.length > start));
  return free?.id ?? useStudio.getState().addPlaylistTrack();
}

/**
 * Stores a buffer as project audio (asset with embedded WAV) and places it as an audio clip at
 * `startTick` on the first free playlist track. Returns the asset and clip ids.
 */
export function addBufferToSong(buffer: AudioBuffer, name: string, startTick: number, mixerTrack: Id, spt?: number): { assetId: Id; clipId: Id } {
  const st = useStudio.getState();
  const sptNow = spt ?? secondsPerTick(st.project.bpm);
  return st.batch(`audio:${name}`, () => {
    const assetId = storeAsset(buffer, name);
    const start = Math.max(0, Math.round(startTick));
    const length = Math.max(1, Math.round(buffer.duration / sptNow));
    const trackId = freePlaylistTrack(start, start + length);
    const clipId = useStudio.getState().placeClip({ kind: 'audio', trackId, start, length, assetId, gain: 1, mixerTrack });
    return { assetId, clipId };
  });
}

function storeAsset(buffer: AudioBuffer, name: string): Id {
  const wav = encodeWav(audioBufferChannels(buffer), buffer.sampleRate, useRecording.getState().bitDepth);
  const assetId = newId('aud');
  assetStore.set(assetId, buffer);
  useStudio.getState().addAudioAsset({
    id: assetId, name, sampleRate: buffer.sampleRate, numChannels: buffer.numberOfChannels,
    frames: buffer.length, wavBase64: bytesToBase64(wav),
  });
  return assetId;
}

export interface PlacedTake {
  assetId: Id; clipIds: Id[]; trackId: Id; start: number; length: number; mixerTrack: Id;
  /** Older clips in the same range that moved to the "<name> Takes" track. */
  movedTakes: number;
}

/**
 * Places a recorded take as ONE undo step. Goes to the recording target track (ensureRecordingTarget:
 * set up with the vocal track, named like the armed mixer track, or a new "Aufnahme" track instead of
 * the master); clips already there in the same range move to a "<name> Takes" track and are muted, so
 * the newest take plays. With loop recording every pass becomes a clip of the same audio; only the
 * last one stays audible.
 */
function placeTake(buffer: AudioBuffer, name: string, startTick: number, mixerTrack: Id, spt: number, range: [number, number]): PlacedTake {
  const st = useStudio.getState();
  return st.batch(`recording:${name}`, () => {
    const s = () => useStudio.getState();
    const assetId = storeAsset(buffer, name);
    const start = Math.max(0, Math.round(startTick));
    const total = Math.max(1, Math.round(buffer.duration / spt));
    const passes = takePasses(start, total, range, ticksPerBeat(s().project.timeSig));
    const dest = ensureRecordingTarget(mixerTrack);
    const target = dest.playlistTrack;
    const clipIds: Id[] = [];
    let movedTakes = 0;
    passes.forEach((ps, i) => {
      const end = ps.start + ps.length;
      const last = i === passes.length - 1;
      if (last) {
        for (const c of s().project.playlist.clips) {
          if (c.trackId !== target || c.start >= end || c.start + c.length <= ps.start) continue;
          s().updateClips([{ id: c.id, trackId: takesTrack(target, c.start, c.start + c.length), mute: true }]);
          movedTakes++;
        }
      }
      const trackId = last ? target : takesTrack(target, ps.start, end);
      clipIds.push(s().placeClip({
        kind: 'audio', trackId, start: ps.start, length: ps.length, offset: ps.offset, assetId, gain: 1, mixerTrack: dest.mixerTrack, ...(last ? {} : { mute: true }),
      }));
    });
    const lastPass = passes[passes.length - 1];
    return { assetId, clipIds, trackId: target, start: lastPass.start, length: lastPass.length, mixerTrack: dest.mixerTrack, movedTakes };
  });
}

/** A "<target> Takes" playlist track free in [start, end), new ones right below the target. */
function takesTrack(target: Id, start: number, end: number): Id {
  const s = useStudio.getState();
  const { playlist } = s.project;
  const base = playlist.tracks.find((t) => t.id === target);
  const name = `${base?.name ?? 'Aufnahme'} Takes`;
  const free = playlist.tracks.find((t) => t.name === name && !playlist.clips.some((c) => c.trackId === t.id && c.start < end && c.start + c.length > start));
  if (free) return free.id;
  const at = playlist.tracks.findIndex((t) => t.id === target);
  const below = playlist.tracks.filter((t, i) => i > at && t.name === name).length;
  const id = s.addPlaylistTrack(name);
  if (at >= 0) useStudio.getState().moveTrack(id, at + 1 + below);
  if (base) useStudio.getState().updatePlaylistTrack(id, { color: base.color });
  return id;
}

/**
 * Opens an audio file, decodes it (resampled to the context rate) and places it at the song
 * position (song mode, rounded down to a step) or bar 1, playing into `mixerTrack`.
 */
export async function importAudioFile(mixerTrack: Id = MASTER_ID): Promise<{ assetId: Id; clipId: Id } | null> {
  const file = await openFile('bytes', [{ name: 'Audio', extensions: ['wav', 'mp3', 'ogg', 'flac', 'm4a'] }]);
  if (!file?.bytes) return null;
  const { ctx } = getEngine();
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(file.bytes.buffer.slice(file.bytes.byteOffset, file.bytes.byteOffset + file.bytes.byteLength) as ArrayBuffer);
  } catch {
    throw new Error(`${file.name} lässt sich nicht lesen. Unterstützt sind WAV, MP3, OGG, FLAC und M4A.`);
  }
  const ts = useTransport.getState();
  const project = useStudio.getState().project;
  const pos = ts.mode === 'song' && Number.isFinite(ts.position) ? ts.position : 0;
  const start = Math.floor(pos / TICKS_PER_STEP) * TICKS_PER_STEP;
  const name = file.name.replace(/\.[^.]+$/, '') || 'Audio';
  return addBufferToSong(buffer, name, start, project.mixer.tracks.some((t) => t.id === mixerTrack) ? mixerTrack : MASTER_ID);
}

/** Count-in bars before recording (0 = off). */
export const setCountIn = (bars: number) => getEngine().transport.setCountIn(bars);

// ---------- start, stop, prepare ----------

export interface RecordingPlan {
  /** Song tick where playback starts (with a punch range: its start minus the preroll). */
  startTick: number;
  /** Loop region for loop recording, else null. */
  loop: [number, number] | null;
  countIn: number;
  /** Only this range of song ticks becomes the clip (punch in and out); null = everything from the start. */
  punch?: [number, number] | null;
}

/** Prepared by the AI or the vocal setup; "Aufnahme starten" records from here again (next take). */
export const useRecordingPlan = create<{ plan: RecordingPlan | null }>()(() => ({ plan: null }));

/** Song tick playback starts from for a punch range: `preroll` bars before it. */
export function punchStartTick(punch: [number, number], preroll = useRecording.getState().preroll): number {
  return Math.max(0, punch[0] - Math.max(0, preroll) * ticksPerBar(useStudio.getState().project.timeSig));
}

/** Sets or clears the punch range; every take while it is set keeps only this range. */
export function setPunch(range: [number, number] | null): void {
  if (range && !(range[1] > range[0] && range[0] >= 0)) throw new Error('Der Bereich muss hinter seinem Anfang enden.');
  if (useRecording.getState().capturing) throw new Error('Gerade läuft eine Aufnahme. Erst stoppen.');
  set({ punch: range ? [Math.round(range[0]), Math.round(range[1])] : null });
  const plan = useRecordingPlan.getState().plan;
  if (plan) useRecordingPlan.setState({ plan: { ...plan, punch: range, loop: range ? null : plan.loop, startTick: range ? punchStartTick(range) : plan.startTick } });
}

export const setPreroll = (bars: number) => set({ preroll: Math.max(0, Math.min(4, Math.round(bars))) });

/**
 * Sets song mode, position, count-in, loop and punch range for the next take, without opening the
 * microphone or starting anything (that stays a click of the user).
 */
export function prepareRecording(plan: RecordingPlan): void {
  const { transport } = getEngine();
  if (useRecording.getState().capturing) throw new Error('Gerade läuft eine Aufnahme. Erst stoppen.');
  if (transport.state.playing || transport.state.preparing) transport.stop();
  transport.setMode('song');
  transport.setCountIn(plan.countIn);
  transport.setLoop(plan.punch ? null : plan.loop);
  transport.seek(plan.startTick);
  set({ punch: plan.punch ?? null });
  useRecordingPlan.setState({ plan });
}

/**
 * Starts a take on the armed track: opens the microphone if needed (call from a click), arms the
 * transport and plays in song mode from the prepared start, the preroll before the punch range, or
 * the current position.
 */
export async function startRecording(): Promise<boolean> {
  const { transport } = getEngine();
  if (!useRecording.getState().inputEnabled) await enableInput();
  if (!useRecording.getState().inputEnabled) return false;
  if (transport.state.playing || transport.state.preparing) transport.stop();
  if (transport.state.mode !== 'song') transport.setMode('song');
  const plan = useRecordingPlan.getState().plan;
  const { punch } = useRecording.getState();
  if (plan) transport.setCountIn(plan.countIn);
  if (punch) transport.setLoop(null);
  else if (plan) transport.setLoop(plan.loop);
  transport.setRecording(true);
  await transport.play(punch ? punchStartTick(punch) : plan ? plan.startTick : undefined);
  return true;
}

export function stopRecording(): void {
  const { transport } = getEngine();
  transport.stop();
  transport.setRecording(false);
}

// Arming Record in the transport is a click of the user: open the microphone with it, so Play records.
// Recording happens in song mode; armed while the song plays, the take starts at once (punch in), and
// disarming ends it (punch out) while playback goes on.
if (typeof window !== 'undefined') {
  useTransport.subscribe((s, prev) => {
    if (s.recording === prev.recording) return;
    const { transport } = getEngine();
    // Before the microphone is open, so a Play right after arming is seen (the take starts once it is).
    listenToTransport();
    if (s.recording) {
      const open = useRecording.getState().inputEnabled;
      if (!open) void enableInput();
      // Switching restarts a playing song, and the restart records.
      if (s.mode !== 'song') queueMicrotask(() => transport.setMode('song'));
      else if (open && s.playing && !take) startCaptureNow();
    } else if (take) {
      stopTake(take, getEngine().ctx.currentTime);
    }
  });
}
