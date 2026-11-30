// Project data model. Everything here is plain JSON: no class instances, no audio objects.
// Times are in ticks (PPQ per quarter note). One step of the step sequencer is a 16th note.
import type { SongLyrics } from '../music/lyrics';
import type { SongBrief } from '../music/seed';

export const PPQ = 96;
export const STEPS_PER_BEAT = 4;
export const TICKS_PER_STEP = PPQ / STEPS_PER_BEAT; // 24
export const PROJECT_VERSION = 1;
export const MASTER_ID = 'master';
/** Most steps a pattern's step grid can have when set by hand or by the AI (16 bars of 4/4). */
export const MAX_PATTERN_STEPS = 256;

export type Id = string;

export interface TimeSignature {
  num: number; // beats per bar
  den: number; // note value of one beat (4 = quarter)
}

export interface Project {
  /** Stable per project, kept across saves. Older files get a new one on load. */
  id: Id;
  version: typeof PROJECT_VERSION;
  name: string;
  bpm: number;
  timeSig: TimeSignature;
  /** 0..1. Delays every second 16th by up to half a step. */
  swing: number;
  channels: Channel[];
  patterns: Pattern[];
  playlist: Playlist;
  mixer: Mixer;
  automations: AutomationLane[];
  audioAssets: Record<Id, AudioAsset>;
  /** Key of the song (autotune, AI). Absent or null = unknown. */
  key?: ProjectKey | null;
  /** Song brief rolled from the creative seed (plan_song). Absent or null = none. */
  songBrief?: SongBrief | null;
  /** Structured lyrics with bar timing and delivery cues for singing/teleprompter. */
  lyrics?: SongLyrics | null;
}

export const KEY_SCALES = [
  'major', 'minor', 'harmonicMinor', 'melodicMinor', 'dorian', 'phrygian', 'phrygianDominant', 'lydian', 'mixolydian',
  'pentatonicMajor', 'pentatonicMinor', 'blues', 'chromatic',
] as const;
export type KeyScale = (typeof KEY_SCALES)[number];

export interface ProjectKey {
  /** Pitch class of the tonic, 0 = C .. 11 = B. */
  root: number;
  scale: KeyScale;
}

// ---------- Channel Rack ----------

export interface Channel {
  id: Id;
  name: string;
  color: string;
  /** Instrument id from /engine/manifest.json. */
  instrumentId: string;
  /** Option key -> option value id (manifest `options[].values[].id`). */
  options: Record<string, string>;
  /** For percussion/pad instruments: the pad this channel plays (FL: one channel per drum sound). */
  pad?: string;
  /** Pitch used by steps of pitched instruments. */
  rootMidi: number;
  /** Linear gain, 0..1.25 (1 = 0 dB). */
  volume: number;
  /** -1 (left) .. 1 (right). */
  pan: number;
  /** Mixer track id the channel feeds (MASTER_ID or an insert id). */
  mixerTrack: Id;
  mute: boolean;
  solo: boolean;
  /** Render seed, so a channel always sounds the same. */
  seed: number;
  /** Share of the global swing, 0..1 (FL "channel swing"). Absent = 1. Swings only if both are > 0. */
  swing?: number;
  /** Cut group, 1..n. A note in a group cuts every sounding note of the group (open/closed hi-hat). 0/absent = none. */
  cutGroup?: number;
  /** Each new note cuts this channel's previous note. */
  mono?: boolean;
}

// ---------- Patterns ----------

export interface Step {
  on: boolean;
  velocity: number; // 0..1
  pan?: number; // -1..1, overrides nothing when absent
  /** Pitch override for pitched channels; defaults to channel.rootMidi. */
  midi?: number;
  /** Fine pitch in cents, -100..100. */
  fine?: number;
}

export interface Note {
  id: Id;
  start: number; // ticks from pattern start
  length: number; // ticks
  midi: number; // pitched instruments
  /** Pad id for percussion instruments (piano roll rows = pads). Falls back to channel.pad. */
  pad?: string;
  velocity: number; // 0..1
  pan: number; // -1..1
  /**
   * Slide note (FL): silent itself; a note of the same channel that sounds at its start glides to
   * its pitch over its length. Ignored for pad instruments (plays as a normal note).
   */
  slide?: boolean;
  /** Muted notes stay in the piano roll but don't play. */
  mute?: boolean;
  /** Fine pitch in cents, -100..100. */
  fine?: number;
}

export interface PatternChannelData {
  /** Step sequencer cells, length = pattern.stepCount. */
  steps: Step[];
  /** Piano roll notes. */
  notes: Note[];
}

export interface Pattern {
  id: Id;
  name: string;
  color: string;
  /** Number of steps shown in the Channel Rack (16 = one 4/4 bar). */
  stepCount: number;
  /** Keyed by channel id. Missing entry = empty. */
  data: Record<Id, PatternChannelData>;
  /**
   * Set on the per-instrument copies made by splitClipsByChannel ("<Pattern> · <Channel>"). Their
   * channel data stays in sync with the source pattern in both directions (model/split.ts).
   */
  splitOf?: { pattern: Id; channel: Id };
}

// ---------- Playlist ----------

export interface PlaylistTrack {
  id: Id;
  name: string;
  color: string;
  mute: boolean;
  height?: number;
}

interface ClipBase {
  id: Id;
  trackId: Id;
  start: number; // ticks in song
  length: number; // ticks
  /** Ticks skipped at the clip's beginning (for trimmed clips). */
  offset: number;
  mute?: boolean;
}

export interface PatternClip extends ClipBase {
  kind: 'pattern';
  patternId: Id;
}

export interface AudioClip extends ClipBase {
  kind: 'audio';
  assetId: Id;
  /** Linear gain. */
  gain: number;
  /** Mixer track the clip plays into. */
  mixerTrack: Id;
}

export interface AutomationClip extends ClipBase {
  kind: 'automation';
  automationId: Id;
}

export type Clip = PatternClip | AudioClip | AutomationClip;

export interface Playlist {
  tracks: PlaylistTrack[];
  clips: Clip[];
}

// ---------- Automation ----------

/**
 * Parameter path, slash separated:
 *  - `mixer/<trackId>/volume` | `mixer/<trackId>/pan`
 *  - `mixer/<trackId>/fx/<slotId>/<paramId>`
 *  - `channel/<channelId>/volume` | `channel/<channelId>/pan`
 *  - `project/bpm` (reserved, not applied by the transport yet)
 */
export type ParamPath = string;

export interface AutomationPoint {
  tick: number; // relative to clip start
  value: number; // in the parameter's own units
  /** Curve towards the next point. */
  curve?: 'linear' | 'hold';
}

export interface AutomationLane {
  id: Id;
  name: string;
  target: ParamPath;
  points: AutomationPoint[];
}

// ---------- Mixer ----------

export interface MixerSend {
  targetId: Id;
  amount: number; // linear gain 0..1
}

export interface FxSlot {
  id: Id;
  /** FX type registered in src/lib/audio/fx/registry.ts. */
  type: string;
  enabled: boolean;
  /** Dry/wet, 0..1. */
  mix: number;
  params: Record<string, number>;
}

export interface MixerTrack {
  id: Id;
  name: string;
  color: string;
  volume: number; // linear 0..1.25
  pan: number; // -1..1
  mute: boolean;
  solo: boolean;
  /** Where the track output goes. Inserts default to MASTER_ID; ignored for master. */
  output: Id;
  sends: MixerSend[];
  fx: FxSlot[];
  /** Armed for recording (used by the recording feature). */
  armed?: boolean;
}

export interface Mixer {
  /** tracks[0] is always the master (id MASTER_ID). */
  tracks: MixerTrack[];
}

// ---------- Audio ----------

export interface AudioAsset {
  id: Id;
  name: string;
  sampleRate: number;
  numChannels: number;
  frames: number;
  /** Embedded audio as base64 WAV, so a project JSON is self-contained. Optional at runtime. */
  wavBase64?: string;
  /** Path on disk (Tauri) as an alternative to embedding. */
  path?: string;
}
