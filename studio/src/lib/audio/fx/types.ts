export interface ParamSpec {
  id: string;
  name: string;
  min: number;
  max: number;
  default: number;
  unit?: string;
  /** How a knob maps to the value. 'log' for frequencies and times. */
  scale?: 'linear' | 'log';
  step?: number;
  /** Discrete choices: value -> label. The stored value is the numeric key. */
  choices?: { value: number; label: string }[];
}

/** Musical clock: at context time `time` the song is at quarter note `beat` and runs at `bpm`. */
export interface FxClock {
  bpm: number;
  time: number;
  beat: number;
}

export interface FxPreset {
  name: string;
  /** Partial params; missing ids keep their defaults. */
  params: Record<string, number>;
}

export interface FxParamOptions {
  /**
   * With `time`: glide linearly from the previously scheduled value to `value`, arriving at `time`
   * (automation curves). Discrete params (choices, modes) ignore it and switch at `time`.
   */
  ramp?: boolean;
}

/** A running effect. Must work in AudioContext and OfflineAudioContext. */
export interface FxInstance {
  input: AudioNode;
  output: AudioNode;
  /** Apply a parameter. `time` is context time; undefined means now. */
  setParam(id: string, value: number, time?: number, opts?: FxParamOptions): void;
  /**
   * Fixed delay of the wet path in seconds (lookahead limiters, pitch detection). The slot delays
   * its dry path by it and the mixer compensates it across tracks. Must not change after create().
   */
  latency?: number;
  /**
   * Sidechain input. The mixer connects the post-fader sum of every track that sends into this
   * track (also sends with level 0) here. Optional.
   */
  sidechain?: AudioNode;
  /** Tempo and beat position for tempo-synced effects. Called on creation, play and tempo change. */
  setClock?(clock: FxClock): void;
  /** Live values for the UI, e.g. { reduction: -3.1 } or { inHz, outHz }. Cheap, called per frame. */
  probe?(): Record<string, number>;
  dispose(): void;
}

export interface FxDefinition {
  /** Stable id stored in projects (FxSlot.type). Never rename. */
  type: string;
  /** German display name. */
  name: string;
  category?: string;
  params: ParamSpec[];
  presets?: FxPreset[];
  /** True if the effect uses FxInstance.sidechain (UI hint). */
  sidechain?: boolean;
  /**
   * Async preparation per context, e.g. ctx.audioWorklet.addModule. Use loadWorkletModule() from
   * '../worklets' so every module loads once per context. create() runs only after it resolved.
   */
  prepare?(ctx: BaseAudioContext): Promise<void>;
  /** Build the nodes. `params` holds every param id (defaults filled in). */
  create(ctx: BaseAudioContext, params: Record<string, number>): FxInstance;
}
