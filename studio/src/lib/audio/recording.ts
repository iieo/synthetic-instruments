import { create } from 'zustand';
import { newId } from '../model/defaults';
import { secondsPerTick } from '../model/time';
import { MASTER_ID, TICKS_PER_STEP, type Id, type Project } from '../model/types';
import { openFile } from '../platform';
import { useStudio } from '../store';
import { assetStore } from './assets';
import { getEngine } from './engine';
import { useTransport, type PlayStateEvent } from './Transport';
import { audioBufferChannels, bytesToBase64, encodeWav } from './wav';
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
}));

const set = (patch: Partial<RecordingState>) => useRecording.setState(patch);

// ---------- live nodes ----------

let stream: MediaStream | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let analyser: AnalyserNode | null = null;
let monitorGain: GainNode | null = null;
let monitorTarget: AudioNode | null = null;
let recorder: AudioWorkletNode | null = null;
let levelTimer: ReturnType<typeof setInterval> | null = null;
let unsubStudio: (() => void) | null = null;
let unsubTransport: (() => void) | null = null;

/** Analyser on the raw input (for meters). Null while the input is off. */
export const inputAnalyser = (): AnalyserNode | null => analyser;

/** First armed mixer track, else master. */
export function armedTrackId(project: Project = useStudio.getState().project): Id {
  return project.mixer.tracks.find((t) => t.armed)?.id ?? MASTER_ID;
}

function describeError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Zugriff auf das Mikrofon wurde verweigert. Erlaube ihn in den Einstellungen des Browsers bzw. des Systems (Datenschutz, Mikrofon).';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Kein Eingangsgerät gefunden. Schließe ein Mikrofon oder Audio-Interface an oder wähle ein anderes Gerät.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'Das Eingangsgerät ist belegt oder lässt sich nicht öffnen. Schließe andere Programme, die es nutzen.';
  if (typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia) return 'Audio-Eingänge werden in dieser Umgebung nicht unterstützt.';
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
  if (!navigator.mediaDevices?.getUserMedia) { set({ error: describeError(null) }); return; }
  set({ opening: true, error: null });
  const { ctx } = getEngine();
  try {
    await ctx.resume();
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
    await loadWorkletModule(ctx, workletUrl('recorder'));
    stream = s;
    const track = s.getAudioTracks()[0];
    const channels = Math.min(2, Math.max(1, track?.getSettings().channelCount ?? 1));
    source = new MediaStreamAudioSourceNode(ctx, { mediaStream: s });
    analyser = new AnalyserNode(ctx, { fftSize: 1024 });
    source.connect(analyser);
    recorder = new AudioWorkletNode(ctx, 'recorder', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCount: channels, channelCountMode: 'explicit', channelInterpretation: 'discrete',
    });
    source.connect(recorder);
    // Silent output keeps the node pulled by the graph.
    recorder.connect(new GainNode(ctx, { gain: 0 })).connect(ctx.destination);
    monitorGain = new GainNode(ctx, { gain: 0 });
    source.connect(monitorGain);
    track?.addEventListener('ended', () => {
      closeInput();
      set({ error: 'Das Eingangsgerät wurde getrennt.' });
    });
    set({ inputEnabled: true, opening: false, channels });
    startLevelMeter();
    attachListeners();
    routeMonitor();
    void listInputDevices();
  } catch (e) {
    closeInput();
    set({ opening: false, error: describeError(e) });
  }
}

export function disableInput(): void {
  closeInput();
  set({ error: null });
}

function closeInput() {
  if (useRecording.getState().capturing) finishCapture(null);
  if (levelTimer) clearInterval(levelTimer);
  levelTimer = null;
  recorder?.port.postMessage({ cmd: 'dispose' });
  for (const n of [source, analyser, monitorGain, recorder]) n?.disconnect();
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; source = null; analyser = null; monitorGain = null; monitorTarget = null; recorder = null;
  unsubStudio?.(); unsubStudio = null;
  set({ inputEnabled: false, level: 0 });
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

function attachListeners() {
  const { transport } = getEngine();
  if (!unsubTransport) unsubTransport = transport.onPlayState(onPlayState);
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
  spt: number;
  latency: number;
  mixerTrack: Id;
  /** Resolves with the result once the worklet flushed. */
  done: Promise<void>;
}

let take: Take | null = null;

/**
 * Input + output latency: what the user hears at context time t left the graph at t, reached the
 * speaker outputLatency later, and the voice singing along reaches the recorder input latency later.
 */
function roundTripLatency(): number {
  const { ctx } = getEngine();
  const trackLatency = (stream?.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number })?.latency;
  return (ctx.baseLatency || 0) + (ctx.outputLatency || 0) + (Number.isFinite(trackLatency) ? trackLatency! : 0);
}

function onPlayState(e: PlayStateEvent) {
  if (e.type === 'start') {
    if (!useTransport.getState().recording) return;
    if (!recorder) {
      set({ error: 'Aufnahme: Der Eingang ist aus. Schalte ihn im Mixer ein.' });
      return;
    }
    startCapture(e.countInTime, e.time, e.tick, e.secondsPerTick);
  } else if (take) {
    recorder?.port.postMessage({ cmd: 'stop', at: e.time });
    const t = take;
    void t.done.then(() => finishCapture(t));
  }
}

function startCapture(captureFrom: number, time: number, tick: number, spt: number) {
  if (!recorder) return;
  let resolve!: () => void;
  const t: Take = {
    chunks: [], firstFrame: -1, time, tick, spt, latency: roundTripLatency(),
    mixerTrack: armedTrackId(), done: new Promise((r) => { resolve = r; }),
  };
  recorder.port.onmessage = (m: MessageEvent) => {
    const d = m.data as { type: 'chunk'; frame: number; data: Float32Array[] } | { type: 'end' };
    if (d.type === 'chunk') {
      if (t.firstFrame < 0) t.firstFrame = d.frame;
      t.chunks.push(d.data);
    } else resolve();
  };
  take = t;
  recorder.port.postMessage({ cmd: 'start', at: captureFrom });
  set({ capturing: true, error: null });
}

function finishCapture(t: Take | null) {
  if (take === t || t === null) take = null;
  set({ capturing: false });
  if (!t || t.firstFrame < 0 || !t.chunks.length) return;
  const { ctx } = getEngine();
  const sr = ctx.sampleRate;
  // Sample captured at context time c belongs to song time c - latency: skip what lies before the clip start.
  const skip = Math.max(0, Math.round((t.time + t.latency) * sr) - t.firstFrame);
  const nch = t.chunks[0].length;
  const total = t.chunks.reduce((n, c) => n + c[0].length, 0);
  const frames = total - skip;
  if (frames < sr * 0.05) return;
  const buffer = new AudioBuffer({ length: frames, numberOfChannels: nch, sampleRate: sr });
  for (let c = 0; c < nch; c++) {
    const out = buffer.getChannelData(c);
    let pos = -skip;
    for (const chunk of t.chunks) {
      const src = chunk[c] ?? chunk[0];
      if (pos + src.length > 0) {
        const from = Math.max(0, -pos);
        out.set(src.subarray(from), pos + from);
      }
      pos += src.length;
    }
  }
  const n = useRecording.getState().nextTake;
  set({ nextTake: n + 1 });
  addBufferToSong(buffer, `Aufnahme ${n}`, t.tick, t.mixerTrack, t.spt);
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
  const wav = encodeWav(audioBufferChannels(buffer), buffer.sampleRate, useRecording.getState().bitDepth);
  const assetId = newId('aud');
  assetStore.set(assetId, buffer);
  st.addAudioAsset({
    id: assetId, name, sampleRate: buffer.sampleRate, numChannels: buffer.numberOfChannels,
    frames: buffer.length, wavBase64: bytesToBase64(wav),
  });
  const start = Math.max(0, Math.round(startTick));
  const length = Math.max(1, Math.round(buffer.duration / sptNow));
  const trackId = freePlaylistTrack(start, start + length);
  const clipId = useStudio.getState().placeClip({ kind: 'audio', trackId, start, length, assetId, gain: 1, mixerTrack });
  return { assetId, clipId };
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
    buffer = await ctx.decodeAudioData(file.bytes.buffer.slice(0) as ArrayBuffer);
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
