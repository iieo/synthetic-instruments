// Contract between the beat generator (generate.ts, apply.ts) and its users (BeatGenerator UI, AI tools).
import type { Id, Step } from '../model/types';
import type { NoteInput } from '../store/slices/patterns';

export type GenreId =
  | 'trap' | 'boom-bap' | 'lofi' | 'house' | 'deep-house' | 'techno' | 'hardtechno' | 'dnb'
  | 'breakbeat' | 'reggaeton' | 'afrobeats' | 'hardstyle' | 'synthwave' | 'pop' | 'chiptune' | 'eurodance' | 'rock' | 'indie';

export type ScaleId =
  | 'major' | 'minor' | 'dorian' | 'phrygian' | 'mixolydian' | 'lydian'
  | 'harmonicMinor' | 'pentatonicMajor' | 'pentatonicMinor' | 'blues';

/** Pitch class name with sharps or flats: 'C', 'F#', 'Bb'. */
export type KeyName = string;

export type TrackRole = 'drums' | 'bass' | 'chords' | 'melody';
export type SectionId = 'intro' | 'verse' | 'build' | 'drop' | 'break' | 'outro';

export interface BeatSpec {
  genre: GenreId;
  /** Default: genre's favourite key. */
  key?: KeyName;
  /** Default: genre's favourite scale. */
  scale?: ScaleId;
  /** Default: random inside the genre's BPM range. */
  bpm?: number;
  /** 0..1, default 0.5. More ghost notes, rolls, fills, busier melody. */
  complexity?: number;
  /** Length of one pattern in bars (1, 2, 4 or 8). Default 4. */
  bars?: number;
  /** Generate section variants (intro, verse/drop, break …) instead of one pattern. Default false. */
  sections?: boolean;
  /** Which parts to generate. Default all true. */
  parts?: Partial<Record<TrackRole, boolean>>;
  /** Per-part seed override (the "dice" per track). Missing = derived from the main seed. */
  partSeeds?: Partial<Record<TrackRole, number>>;
  /** Override instrument choice per part: instrument id from the manifest (plus optional options). */
  instruments?: Partial<Record<Exclude<TrackRole, 'drums'>, { instrumentId: string; options?: Record<string, string> }>>;
}

export interface PlanChannel {
  /** Stable key inside the plan, e.g. 'kick', 'hat', 'bass', 'chords', 'lead'. */
  key: string;
  role: TrackRole;
  name: string;
  instrumentId: string;
  pad?: string;
  /** Already validated with resolveOptions. */
  options: Record<string, string>;
  rootMidi: number;
  volume: number;
  pan: number;
  color?: string;
  /** Mixer insert group: channels with the same group share one insert track. */
  mixGroup?: 'drums' | 'kick' | 'bass' | 'music';
  /** Each new note cuts the previous one (808, bass lines, pitched kicks). */
  mono?: boolean;
  /** Cut group (open and closed hi-hat). */
  cutGroup?: number;
}

export interface PlanPattern {
  section: SectionId;
  name: string;
  stepCount: number;
  /** Keyed by PlanChannel.key. Steps for drum pads, notes for pitched parts. */
  data: Record<string, { steps?: (boolean | Partial<Step>)[]; notes?: NoteInput[] }>;
}

export interface ArrangementEntry {
  section: SectionId;
  /** Song length of this section in bars; the section's pattern repeats. */
  bars: number;
}

export interface MixSuggestion {
  /** Fx per mix group, types must exist in listFx() at apply time (unknown types are skipped). */
  fx: { group: 'drums' | 'kick' | 'bass' | 'music' | 'master'; type: string; params?: Record<string, number>; mix?: number }[];
  /** Linear volumes per group. */
  volumes?: Partial<Record<'drums' | 'kick' | 'bass' | 'music', number>>;
  /** Kick ducks bass/music (house, techno …). Applied only if a sidechain-capable fx is registered. */
  sidechain?: boolean;
}

export interface BeatPlan {
  spec: BeatSpec;
  seed: number;
  genre: GenreId;
  key: KeyName;
  scale: ScaleId;
  bpm: number;
  swing: number;
  timeSig: { num: number; den: number };
  /** Chord symbols of the progression, e.g. ['Am', 'F', 'C', 'G']. */
  chords: string[];
  channels: PlanChannel[];
  patterns: PlanPattern[];
  arrangement: ArrangementEntry[];
  mix: MixSuggestion;
  /** Short German description for UI and AI. */
  summary: string;
}

export interface ApplyOptions {
  /** 'pattern': only patterns + channels. 'song': also lay out the arrangement in the playlist. Default 'pattern'. */
  mode?: 'pattern' | 'song';
  /** Reuse matching existing channels (same instrument and pad) instead of adding new ones. Default true. */
  reuseChannels?: boolean;
  /** Set project tempo, swing, time signature. Default true. */
  setTempo?: boolean;
  /** Route groups to free mixer inserts and add the suggested fx. Default true. */
  mixer?: boolean;
  /** Song mode: first bar in the playlist (0-based). Default: after the last clip. */
  startBar?: number;
}

export interface ApplyResult {
  patternIds: Partial<Record<SectionId, Id>>;
  channelIds: Record<string, Id>;
  clipIds: Id[];
  /** Short German description of what changed. */
  summary: string;
}

export interface GenreInfo {
  id: GenreId;
  name: string;
  bpmRange: [number, number];
  defaultKey: KeyName;
  defaultScale: ScaleId;
  description: string;
}
