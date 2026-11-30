// Genre profiles: tempo, drum building blocks, bass/chord/melody styles, instruments and mix.
//
// Rhythm templates are strings of 16 characters per bar (32 = two bars), one character per 16th:
//   X accent   x hit   o optional (more likely with higher complexity)   g ghost note (quiet, complexity)
//   - holds the previous note (pitched parts)   . rest
import type { ArrangementEntry, GenreId, GenreInfo, KeyName, MixSuggestion, ScaleId, SectionId } from './types';

export interface Src {
  id: string;
  pad?: string;
  options?: Record<string, string>;
  /** Relative weight when several sources are available. Default 1. */
  w?: number;
}

export type LaneKey =
  | 'kick' | 'snare' | 'clap' | 'rim' | 'ghost' | 'hat' | 'hatO' | 'ride' | 'shaker' | 'perc' | 'conga' | 'metal' | 'crash';

export interface DrumLane {
  key: LaneKey;
  name: string;
  src: Src[];
  bars: string[];
  vol?: number;
  pan?: number;
  /** Lane only appears from this complexity on. */
  minCx?: number;
  /** 1/32 rolls and triplets as notes (trap hats). */
  rolls?: boolean;
  /** Gets the fill at the pattern end and the snare roll in the build. */
  fill?: boolean;
  cut?: number;
  /** Pitched lane (hardstyle kick): plays the chord roots around this pitch. */
  pitchedCenter?: number;
  /** Step pitch for pitched instruments used as drums (chip noise hat). */
  root?: number;
}

export interface PitchedPart {
  src: Src[];
  rhythms: string[];
  center: number;
  vol?: number;
  pan?: number;
}

export interface BassPart extends PitchedPart {
  /** '808': follows the kick with long notes. 'pattern': rhythm templates. */
  style: '808' | 'pattern';
  /** 'alt': every second note an octave up (euro, synthwave). 'some': occasional octaves. */
  octaves?: 'alt' | 'some';
  fifths?: boolean;
  /** Scale step into the next chord root before a change. */
  approach?: boolean;
}

export interface ChordPart extends PitchedPart {
  /** 3 triads, 4 sevenths, 5 ninths. */
  size: 3 | 4 | 5;
  /** Arpeggiate instead of block chords (chiptune). */
  arp?: boolean;
}

export interface MelodyPart extends PitchedPart {
  motifBars: 1 | 2;
}

export interface GenreProfile extends GenreInfo {
  bpmDefault: number;
  swing: [number, number];
  timeSig: { num: number; den: number };
  fourOnFloor: boolean;
  /** Bars per chord in patterns of 4 or more bars. Default 1. */
  chordBars?: 1 | 2;
  drums: DrumLane[];
  bass: BassPart;
  chords: ChordPart;
  melody: MelodyPart;
  /** Roman numerals; minor list for minor-ish scales, major list for the rest. */
  progressions: { minor: string[][]; major: string[][] };
  arrangement: ArrangementEntry[];
  labels?: Partial<Record<SectionId, string>>;
  /** Riser in the build, impact on the drop. */
  risers?: boolean;
  mix: MixSuggestion;
}

export const DEFAULT_LABELS: Record<SectionId, string> = {
  intro: 'Intro', verse: 'Verse', build: 'Build', drop: 'Drop', break: 'Break', outro: 'Outro',
};

const FOUR = 'X...X...X...X...';
const BACK = '....X.......X...';
const OFF_OPEN = '..X...X...X...X.';
const HATS8 = 'x.x.x.x.x.x.x.x.';
const SUSTAIN = 'x---------------';
const HALF = 'x-------x-------';

const crash: DrumLane = { key: 'crash', name: 'Crash', src: [{ id: 'drums', pad: 'crash' }, { id: 'delta-drums', pad: 'crash' }], bars: ['X...............'], vol: 0.55, pan: -0.15 };

const k = (id: string, pad?: string, options?: Record<string, string>, w?: number): Src => ({ id, pad, options, w });

const MINOR_POP = [['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VI', 'V'], ['i', 'VI', 'VII', 'i'], ['i', 'VII', 'VI', 'VII']];
const MAJOR_POP = [['I', 'V', 'vi', 'IV'], ['vi', 'IV', 'I', 'V'], ['I', 'vi', 'IV', 'V'], ['IV', 'I', 'V', 'vi']];

const ARR_EDM: ArrangementEntry[] = [
  { section: 'intro', bars: 8 }, { section: 'build', bars: 8 }, { section: 'drop', bars: 16 }, { section: 'break', bars: 8 },
  { section: 'build', bars: 8 }, { section: 'drop', bars: 16 }, { section: 'outro', bars: 8 },
];
const ARR_TECHNO: ArrangementEntry[] = [
  { section: 'intro', bars: 16 }, { section: 'verse', bars: 16 }, { section: 'break', bars: 8 }, { section: 'build', bars: 8 },
  { section: 'drop', bars: 16 }, { section: 'verse', bars: 8 }, { section: 'outro', bars: 16 },
];
const ARR_HIPHOP: ArrangementEntry[] = [
  { section: 'intro', bars: 4 }, { section: 'drop', bars: 8 }, { section: 'verse', bars: 16 }, { section: 'drop', bars: 8 },
  { section: 'verse', bars: 16 }, { section: 'break', bars: 4 }, { section: 'drop', bars: 8 }, { section: 'outro', bars: 4 },
];
const ARR_LOFI: ArrangementEntry[] = [
  { section: 'intro', bars: 4 }, { section: 'drop', bars: 16 }, { section: 'break', bars: 8 }, { section: 'drop', bars: 16 }, { section: 'outro', bars: 4 },
];
const ARR_POP: ArrangementEntry[] = [
  { section: 'intro', bars: 4 }, { section: 'verse', bars: 8 }, { section: 'build', bars: 4 }, { section: 'drop', bars: 8 },
  { section: 'verse', bars: 8 }, { section: 'build', bars: 4 }, { section: 'drop', bars: 8 }, { section: 'break', bars: 4 },
  { section: 'drop', bars: 8 }, { section: 'outro', bars: 4 },
];
const ARR_CHIP: ArrangementEntry[] = [
  { section: 'intro', bars: 4 }, { section: 'verse', bars: 8 }, { section: 'drop', bars: 8 }, { section: 'break', bars: 4 },
  { section: 'drop', bars: 8 }, { section: 'outro', bars: 4 },
];
const ARR_DNB: ArrangementEntry[] = [
  { section: 'intro', bars: 16 }, { section: 'build', bars: 8 }, { section: 'drop', bars: 16 }, { section: 'break', bars: 16 },
  { section: 'build', bars: 8 }, { section: 'drop', bars: 16 }, { section: 'outro', bars: 8 },
];

const HIPHOP_LABELS = { verse: 'Verse', drop: 'Hook', build: 'Pre-Hook', break: 'Bridge' };

const MIX_CLUB: MixSuggestion = {
  fx: [
    { group: 'drums', type: 'compressor' },
    { group: 'music', type: 'reverb', mix: 0.2 },
    { group: 'music', type: 'delay', mix: 0.15 },
    { group: 'master', type: 'limiter' },
  ],
  volumes: { drums: 0.8, kick: 0.9, bass: 0.8, music: 0.65 },
  sidechain: true,
};
const MIX_HARD: MixSuggestion = {
  fx: [
    { group: 'kick', type: 'distortion', mix: 0.3 },
    { group: 'drums', type: 'compressor' },
    { group: 'music', type: 'reverb', mix: 0.25 },
    { group: 'master', type: 'limiter' },
  ],
  volumes: { drums: 0.8, kick: 0.95, bass: 0.75, music: 0.6 },
  sidechain: true,
};
const MIX_HIPHOP: MixSuggestion = {
  fx: [
    { group: 'drums', type: 'compressor' },
    { group: 'music', type: 'reverb', mix: 0.2 },
    { group: 'master', type: 'limiter' },
  ],
  volumes: { drums: 0.85, bass: 0.85, music: 0.7 },
  sidechain: false,
};

export const GENRE_PROFILES: Record<GenreId, GenreProfile> = {
  trap: {
    id: 'trap', name: 'Trap', bpmRange: [130, 160], bpmDefault: 140, defaultKey: 'F', defaultScale: 'minor',
    description: 'Halftime-Groove mit 808, schnellen Hi-Hat-Rolls und dunklen Flächen.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: ['X.....x...x.....', 'X......xx.....x.', 'X.....X.......o.', 'X..........x....X......x..x..o..'], vol: 0.9 },
      { key: 'snare', name: 'Snare', src: [k('drums', 'snare'), k('drum-machine', 'snare')], bars: ['........X.......', '........X......o'], vol: 0.8 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap'), k('delta-drums', 'clap')], bars: ['........X.......'], vol: 0.65, pan: 0.05 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drums', 'hihatClosed', undefined, 2), k('drum-machine', 'hatClosed')], bars: ['xoxoxoxoxoxoxoxo', 'xoxoxoxoxoxoxxxo'], vol: 0.55, pan: 0.15, rolls: true, cut: 1 },
      { key: 'hatO', name: 'Open Hat', src: [k('drum-machine', 'hatOpen'), k('drums', 'hihatOpen')], bars: ['..............o.', '......o.......o.'], vol: 0.45, pan: 0.1, minCx: 0.4, cut: 1 },
      { key: 'perc', name: 'Perc', src: [k('drum-machine', 'perc'), k('drum-machine', 'rim')], bars: ['...o......o..o..', '......o....o...o'], vol: 0.45, pan: -0.25, minCx: 0.55 },
      crash,
    ],
    bass: { style: '808', src: [k('sub808', undefined, { preset: 'clean' }, 2), k('sub808', undefined, { preset: 'distorted' })], rhythms: [], center: 34, vol: 0.85, octaves: 'some', fifths: true },
    chords: { src: [k('string-machine', undefined, { preset: 'strings' }, 2), k('string-machine', undefined, { preset: 'vox' }), k('piano'), k('vox', undefined, { preset: 'choir' })], rhythms: [SUSTAIN, HALF], size: 3, center: 62, vol: 0.5 },
    melody: { src: [k('pluck', undefined, { preset: 'bell' }, 2), k('flute'), k('music-box')], rhythms: ['x.x.x.x.x..x.x..', 'x..x..x.x..x..x.', 'x.x.x...x.x.x...'], center: 74, motifBars: 2, vol: 0.55 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VI', 'V'], ['i', 'VI', 'iv', 'V'], ['i', 'i', 'VI', 'VII'], ['i', 'iv', 'i', 'VI']], major: MAJOR_POP },
    arrangement: ARR_HIPHOP, labels: HIPHOP_LABELS,
    mix: { ...MIX_HIPHOP, fx: [{ group: 'bass', type: 'distortion', mix: 0.25 }, ...MIX_HIPHOP.fx] },
  },

  'boom-bap': {
    id: 'boom-bap', name: 'Boom-Bap', bpmRange: [84, 96], bpmDefault: 90, defaultKey: 'D', defaultScale: 'minor',
    description: 'Klassischer Hip-Hop: harte Snare auf 2 und 4, Swing, Ghost Notes, jazzige Akkorde.',
    swing: [0.35, 0.55], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick', undefined, 2), k('breakbeat', 'kick')], bars: ['X.........X.....', 'X......x..X.....', 'X.........X..x..X......x.x......'], vol: 0.9 },
      { key: 'snare', name: 'Snare', src: [k('drums', 'snare', undefined, 2), k('breakbeat', 'snare')], bars: ['....X.......X...', '....X..g....X..g', '....X.......X.g.'], vol: 0.85, fill: true },
      { key: 'hat', name: 'Hi-Hat', src: [k('drums', 'hihatClosed')], bars: [HATS8, 'x.xox.x.x.xox.x.'], vol: 0.5, pan: 0.15, cut: 1 },
      { key: 'hatO', name: 'Open Hat', src: [k('drums', 'hihatOpen')], bars: ['..............o.'], vol: 0.4, pan: 0.1, minCx: 0.5, cut: 1 },
      { key: 'rim', name: 'Rim', src: [k('drums', 'rim')], bars: ['..........o.....', '.......o......o.'], vol: 0.4, pan: -0.2, minCx: 0.7 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('bass', undefined, { style: 'upright' }, 2), k('bass', undefined, { style: 'electric' })], rhythms: ['x-----..x-.x-...', 'x-----....x-..x-', 'x--.....x--..x..'], center: 38, vol: 0.8, fifths: true, approach: true },
    chords: { src: [k('epiano', undefined, undefined, 2), k('piano')], rhythms: ['x-------x-------', 'x-----.x-------.', 'x---------x-----'], size: 4, center: 62, vol: 0.5 },
    melody: { src: [k('vibraphone'), k('flute'), k('saxophone', undefined, { preset: 'soft' })], rhythms: ['x..x....x.x.....', 'x-..x-..x.x-....', '..x.x..x....x...'], center: 72, motifBars: 2, vol: 0.5 },
    progressions: { minor: [['i', 'iv', 'i', 'v'], ['i', 'VI', 'iv', 'v'], ['ii', 'v', 'i', 'i'], ['i', 'iv', 'VII', 'III']], major: [['ii', 'V', 'I', 'vi'], ['I', 'vi', 'ii', 'V'], ['IV', 'iii', 'ii', 'I']] },
    arrangement: ARR_HIPHOP, labels: HIPHOP_LABELS,
    mix: MIX_HIPHOP,
  },

  lofi: {
    id: 'lofi', name: 'Lofi', bpmRange: [70, 90], bpmDefault: 80, defaultKey: 'F', defaultScale: 'major',
    description: 'Entspannter, staubiger Beat mit viel Swing, Septakkorden auf dem E-Piano und weichem Bass.',
    swing: [0.4, 0.6], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('breakbeat', 'kick', undefined, 2), k('drums', 'kick')], bars: ['X......x..x.....', 'X.........X..o..', 'X.....x...X.....'], vol: 0.8 },
      { key: 'snare', name: 'Snare', src: [k('breakbeat', 'snare', undefined, 2), k('drums', 'snare')], bars: [BACK], vol: 0.7 },
      { key: 'ghost', name: 'Ghost', src: [k('breakbeat', 'ghost'), k('drums', 'rim')], bars: ['......g.......g.', '..g....g..g...g.'], vol: 0.5, minCx: 0.3 },
      { key: 'hat', name: 'Hi-Hat', src: [k('breakbeat', 'hat', undefined, 2), k('drums', 'hihatClosed')], bars: [HATS8, 'x.xox.x.x.xox.xo'], vol: 0.45, pan: 0.15 },
      { key: 'shaker', name: 'Shaker', src: [k('drums', 'shaker')], bars: ['g.g.g.g.g.g.g.g.'], vol: 0.35, pan: 0.3, minCx: 0.6 },
    ],
    bass: { style: 'pattern', src: [k('bass', undefined, { style: 'electric' }, 2), k('bass', undefined, { style: 'upright' })], rhythms: ['x-----..x-----..', 'x-------..x-..x-', 'x-----...x--..x.'], center: 38, vol: 0.75, approach: true },
    chords: { src: [k('epiano', undefined, undefined, 3), k('piano'), k('guitar', undefined, { type: 'nylon' })], rhythms: [SUSTAIN, HALF, 'x--.....x--.....'], size: 4, center: 60, vol: 0.5 },
    melody: { src: [k('vibraphone'), k('kalimba'), k('epiano')], rhythms: ['x...x.x.....x...', 'x.x...x...x.x...', '..x.x...x.......'], center: 70, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'iv', 'VII', 'III'], ['ii', 'v', 'i', 'i'], ['i', 'VI', 'III', 'VII'], ['iv', 'v', 'i', 'i']], major: [['IV', 'iii', 'ii', 'I'], ['I', 'vi', 'ii', 'V'], ['ii', 'V', 'I', 'IV'], ['IV', 'V', 'iii', 'vi']] },
    arrangement: ARR_LOFI, labels: { drop: 'Loop' },
    mix: {
      fx: [
        { group: 'drums', type: 'filter', params: { type: 0, frequency: 7000 } },
        { group: 'music', type: 'filter', params: { type: 0, frequency: 3500 } },
        { group: 'music', type: 'reverb', mix: 0.3 },
        { group: 'master', type: 'limiter' },
      ],
      volumes: { drums: 0.8, bass: 0.8, music: 0.7 },
      sidechain: false,
    },
  },

  house: {
    id: 'house', name: 'House', bpmRange: [120, 126], bpmDefault: 124, defaultKey: 'A', defaultScale: 'minor',
    description: 'Four to the floor, Clap auf 2 und 4, offene Hi-Hats auf dem Offbeat, Piano-Akkorde.',
    swing: [0.05, 0.2], timeSig: { num: 4, den: 4 }, fourOnFloor: true,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: [FOUR], vol: 0.9 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap'), k('delta-drums', 'clap')], bars: [BACK], vol: 0.7, fill: true },
      { key: 'hatO', name: 'Open Hat', src: [k('drum-machine', 'hatOpen'), k('drums', 'hihatOpen')], bars: [OFF_OPEN], vol: 0.5, pan: 0.1, cut: 1 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drum-machine', 'hatClosed'), k('drums', 'hihatClosed')], bars: ['xo..xo..xo..xo..', 'x...xo..x...xo..'], vol: 0.4, pan: 0.2, cut: 1 },
      { key: 'perc', name: 'Perc', src: [k('drum-machine', 'perc'), k('drum-machine', 'rim')], bars: ['...o..o....o..o.', '.o....o..o....o.'], vol: 0.4, pan: -0.25, minCx: 0.35 },
      { key: 'shaker', name: 'Shaker', src: [k('drums', 'shaker')], bars: ['.g.g.g.g.g.g.g.g'], vol: 0.3, pan: 0.3, minCx: 0.6 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('rolling-bass', undefined, { preset: 'offbeat' }, 2), k('fm-synth', undefined, { preset: 'bass' }), k('bass', undefined, { style: 'electric' })], rhythms: ['..x-..x-..x-..x-', '..x-..x-..x-.xx-', '..x...x-..x...xx'], center: 40, vol: 0.75, octaves: 'some' },
    chords: { src: [k('piano', undefined, undefined, 2), k('tonewheel-organ', undefined, { preset: 'gospel' }), k('rave', undefined, { preset: 'stab' })], rhythms: ['x..x..x...x..x..', '..x-..x-..x-..x-', 'x-.x-.x-..x-.x-.'], size: 3, center: 64, vol: 0.5 },
    melody: { src: [k('pluck', undefined, { preset: 'pluck' }, 2), k('vox', undefined, { preset: 'lead' }), k('supersaw', undefined, { preset: 'lead' })], rhythms: ['x..x..x...x..x..', 'x-.x-.x-..x-.x-.', '..x...x.x...x...'], center: 72, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VII', 'III'], ['i', 'VII', 'VI', 'VII'], ['i', 'v', 'VI', 'iv']], major: MAJOR_POP },
    arrangement: ARR_EDM, risers: true,
    mix: MIX_CLUB,
  },

  'deep-house': {
    id: 'deep-house', name: 'Deep House', bpmRange: [118, 124], bpmDefault: 122, defaultKey: 'F', defaultScale: 'minor',
    description: 'Warme Septakkorde, rollender Bass, Shaker und Rim, mehr Groove als Druck.',
    swing: [0.1, 0.25], timeSig: { num: 4, den: 4 }, fourOnFloor: true,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: [FOUR], vol: 0.85 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK, '....X.......X..o'], vol: 0.6 },
      { key: 'rim', name: 'Rim', src: [k('drum-machine', 'rim'), k('drums', 'rim')], bars: ['o..o..o...o..o..', '...o..o....o..o.'], vol: 0.4, pan: -0.2, minCx: 0.3 },
      { key: 'hatO', name: 'Open Hat', src: [k('drum-machine', 'hatOpen'), k('drums', 'hihatOpen')], bars: [OFF_OPEN], vol: 0.45, pan: 0.1, cut: 1 },
      { key: 'shaker', name: 'Shaker', src: [k('drums', 'shaker')], bars: ['xgxgxgxgxgxgxgxg', 'g.g.g.g.g.g.g.g.'], vol: 0.3, pan: 0.3 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('fm-synth', undefined, { preset: 'bass' }, 2), k('bass', undefined, { style: 'electric' }), k('sub808', undefined, { preset: 'clean' })], rhythms: ['x--..x-...x-..x.', '..x-..x-..x-..x-', 'x-..x-.x..x-..x.'], center: 38, vol: 0.75, approach: true, octaves: 'some' },
    chords: { src: [k('epiano', undefined, undefined, 2), k('string-machine', undefined, { preset: 'strings' }), k('rave', undefined, { preset: 'pad' })], rhythms: ['x-.x-...x-.x-...', '...x-.....x-....', 'x--.....x--..x-.'], size: 4, center: 62, vol: 0.5 },
    melody: { src: [k('pluck', undefined, { preset: 'mallet' }, 2), k('vox', undefined, { preset: 'lead' }), k('marimba')], rhythms: ['x-..x-....x-x-..', '..x-..x-..x-....', 'x..x..x.....x...'], center: 70, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'iv', 'VII', 'III'], ['i', 'VI', 'iv', 'v'], ['i', 'iv', 'i', 'VI'], ['ii', 'v', 'i', 'iv']], major: [['ii', 'V', 'I', 'vi'], ['I', 'iii', 'IV', 'V'], ['IV', 'V', 'iii', 'vi']] },
    arrangement: ARR_EDM, risers: true,
    mix: MIX_CLUB,
  },

  techno: {
    id: 'techno', name: 'Techno', bpmRange: [125, 140], bpmDefault: 132, defaultKey: 'A', defaultScale: 'minor',
    description: 'Treibende Kick, rollender Bass, 16tel-Hats und sparsame Stabs. Hypnotisch statt melodisch.',
    swing: [0, 0.1], timeSig: { num: 4, den: 4 }, fourOnFloor: true, chordBars: 2,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('techno-kick', 'hard')], bars: [FOUR], vol: 0.9 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK, '....o.......X...'], vol: 0.55, minCx: 0.2, fill: true },
      { key: 'hatO', name: 'Open Hat', src: [k('drum-machine', 'hatOpen')], bars: [OFF_OPEN], vol: 0.45, pan: 0.1, cut: 1 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drum-machine', 'hatClosed')], bars: ['xgxgxgxgxgxgxgxg', 'xxgxxxgxxxgxxxgx'], vol: 0.35, pan: 0.2, cut: 1 },
      { key: 'ride', name: 'Ride', src: [k('drum-machine', 'ride'), k('drums', 'ride')], bars: ['..x...x...x...x.', 'x.x.x.x.x.x.x.x.'], vol: 0.3, pan: -0.15, minCx: 0.5 },
      { key: 'perc', name: 'Rim', src: [k('drum-machine', 'rim'), k('drum-machine', 'perc')], bars: ['...o..o...o..o..', '.o.o...o..o...o.'], vol: 0.35, pan: -0.3, minCx: 0.4 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('rolling-bass', undefined, { preset: 'rolling' }, 2), k('acid', undefined, { waveform: 'saw' })], rhythms: ['.xxx.xxx.xxx.xxx', '..xx..xx..xx..xx', '..x-..x-..x-..x-'], center: 36, vol: 0.75, octaves: 'some' },
    chords: { src: [k('rave', undefined, { preset: 'stab' }, 2), k('pluck', undefined, { preset: 'pluck' }), k('string-machine', undefined, { preset: 'strings' })], rhythms: ['..x.....x.......', 'x.....x.....x...', '...x......x.....'], size: 3, center: 60, vol: 0.4 },
    melody: { src: [k('acid', undefined, { waveform: 'saw' }, 2), k('acid', undefined, { waveform: 'square' }), k('pluck', undefined, { preset: 'chip' })], rhythms: ['x.xxx.x.x.xx.x.x', 'xx.x.xx.x.x.xx.x', 'x.x.xx.xx.x.x.xx'], center: 52, motifBars: 1, vol: 0.45 },
    progressions: { minor: [['i'], ['i', 'VI'], ['i', 'VII'], ['i', 'i', 'iv', 'i']], major: [['I'], ['I', 'IV'], ['I', 'I', 'IV', 'I']] },
    arrangement: ARR_TECHNO, risers: true,
    mix: MIX_CLUB,
  },

  hardtechno: {
    id: 'hardtechno', name: 'Hardtechno', bpmRange: [145, 165], bpmDefault: 155, defaultKey: 'F', defaultScale: 'phrygian',
    description: 'Verzerrte Industrial-Kick mit Rumble, harte Clap, metallische Percussion und schreiende Leads.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: true, chordBars: 2,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('techno-kick', 'industrial', undefined, 2), k('techno-kick', 'rumble', undefined, 2), k('techno-kick', 'gabber')], bars: [FOUR], vol: 0.95 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK], vol: 0.6, fill: true },
      { key: 'hatO', name: 'Open Hat', src: [k('drum-machine', 'hatOpen')], bars: [OFF_OPEN], vol: 0.45, pan: 0.1, cut: 1 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drum-machine', 'hatClosed')], bars: ['xgxgxgxgxgxgxgxg'], vol: 0.35, pan: 0.2, cut: 1 },
      { key: 'metal', name: 'Metal', src: [k('metal', 'pipe', undefined, 2), k('metal', 'chain'), k('metal', 'anvil')], bars: ['o.......o.....o.', '......o.......o.'], vol: 0.35, pan: -0.3, minCx: 0.45 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('rolling-bass', undefined, { preset: 'howl' }, 2), k('reese', undefined, { preset: 'dark' })], rhythms: ['.xxx.xxx.xxx.xxx', '..xx..xx..xx..xx'], center: 36, vol: 0.7 },
    chords: { src: [k('rave', undefined, { preset: 'stab' }, 2), k('rave', undefined, { preset: 'pad' })], rhythms: ['x..x..x...x..x..', '..x..x....x..x..'], size: 3, center: 60, vol: 0.4 },
    melody: { src: [k('rave', undefined, { preset: 'screech' }, 2), k('acid', undefined, { waveform: 'saw' })], rhythms: ['x--.x--.x--.x...', 'x.x.x.x.x--.x.x.'], center: 64, motifBars: 1, vol: 0.4 },
    progressions: { minor: [['i'], ['i', 'II'], ['i', 'VI'], ['i', 'i', 'VII', 'II']], major: [['I'], ['I', 'IV']] },
    arrangement: ARR_TECHNO, risers: true,
    mix: MIX_HARD,
  },

  dnb: {
    id: 'dnb', name: "Drum'n'Bass", bpmRange: [170, 178], bpmDefault: 174, defaultKey: 'E', defaultScale: 'minor',
    description: 'Zweischritt-Beat mit Ghost Notes, Reese-Bass und breiten Flächen.',
    swing: [0, 0.05], timeSig: { num: 4, den: 4 }, fourOnFloor: false, chordBars: 2,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('breakbeat', 'kick', undefined, 2), k('drums', 'kick')], bars: ['X.........X.....', 'X.........x..o..', 'X.........X.....X.......x.X.....'], vol: 0.9 },
      { key: 'snare', name: 'Snare', src: [k('breakbeat', 'snare', undefined, 2), k('drums', 'snare')], bars: [BACK], vol: 0.85, fill: true },
      { key: 'ghost', name: 'Ghost', src: [k('breakbeat', 'ghost')], bars: ['..g....g.g....g.', '.......g.g..g..g'], vol: 0.5, minCx: 0.25 },
      { key: 'hat', name: 'Hi-Hat', src: [k('breakbeat', 'hat', undefined, 2), k('drums', 'hihatClosed')], bars: ['x.x.x.x.x.x.x.x.', 'xox.xox.xox.xox.'], vol: 0.45, pan: 0.15 },
      { key: 'ride', name: 'Ride', src: [k('breakbeat', 'ride'), k('drums', 'ride')], bars: ['..o...o...o...o.'], vol: 0.3, pan: -0.2, minCx: 0.6 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('reese', undefined, { preset: 'clean' }, 2), k('reese', undefined, { preset: 'dark' }), k('reese', undefined, { preset: 'growl' }), k('rolling-bass', undefined, { preset: 'rolling' })], rhythms: ['x---------x-----', 'x-------x-x-----', 'x-----x---x-----'], center: 36, vol: 0.75, octaves: 'some' },
    chords: { src: [k('string-machine', undefined, { preset: 'strings' }, 2), k('supersaw', undefined, { preset: 'pad' }), k('rave', undefined, { preset: 'pad' })], rhythms: [SUSTAIN], size: 4, center: 62, vol: 0.4 },
    melody: { src: [k('pluck', undefined, { preset: 'pluck' }, 2), k('supersaw', undefined, { preset: 'lead' }), k('fm-synth', undefined, { preset: 'bell' })], rhythms: ['x...x...x.x.x...', 'x--.x--.x-x-x---', 'x..x..x...x.....'], center: 72, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VI', 'v'], ['i', 'VI', 'i', 'VII'], ['i', 'III', 'VII', 'VI']], major: MAJOR_POP },
    arrangement: ARR_DNB, risers: true,
    mix: { ...MIX_CLUB, sidechain: false },
  },

  breakbeat: {
    id: 'breakbeat', name: 'Breakbeat', bpmRange: [125, 140], bpmDefault: 132, defaultKey: 'G', defaultScale: 'minor',
    description: 'Gebrochener Beat mit Ghost Notes, Acid- oder Reese-Bass und Rave-Stabs.',
    swing: [0.05, 0.15], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('breakbeat', 'kick')], bars: ['X.........X.....', 'X.X.......X..x..', 'X.........XX....X.X.......X.....'], vol: 0.9 },
      { key: 'snare', name: 'Snare', src: [k('breakbeat', 'snare')], bars: ['....X..g.g..X..g', '....X.......X...'], vol: 0.85, fill: true },
      { key: 'ghost', name: 'Ghost', src: [k('breakbeat', 'ghost')], bars: ['.g....g...g..g..'], vol: 0.45, minCx: 0.3 },
      { key: 'hat', name: 'Hi-Hat', src: [k('breakbeat', 'hat')], bars: ['x.x.x.x.x.x.x.x.', 'xoxoxoxoxoxoxoxo'], vol: 0.45, pan: 0.15 },
      { key: 'ride', name: 'Ride', src: [k('breakbeat', 'ride')], bars: ['..x...x...x...x.'], vol: 0.3, pan: -0.2, minCx: 0.55 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('acid', undefined, { waveform: 'saw' }, 2), k('reese', undefined, { preset: 'clean' })], rhythms: ['x-.x-...x-.x..x.', 'x-......x-.x-...'], center: 36, vol: 0.75, octaves: 'some', approach: true },
    chords: { src: [k('rave', undefined, { preset: 'stab' }, 2), k('pluck', undefined, { preset: 'pluck' })], rhythms: ['x..x..x.....x...', '..x..x....x..x..'], size: 3, center: 62, vol: 0.45 },
    melody: { src: [k('rave', undefined, { preset: 'whoop' }), k('pluck', undefined, { preset: 'pluck' }, 2)], rhythms: ['x.x..x.x..x.x...', 'x..x..x...x.x...'], center: 70, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'VI', 'VII', 'i'], ['i', 'iv', 'VII', 'III'], ['i', 'VII', 'VI', 'VII']], major: MAJOR_POP },
    arrangement: ARR_EDM, risers: true,
    mix: { ...MIX_CLUB, sidechain: false },
  },

  reggaeton: {
    id: 'reggaeton', name: 'Reggaeton', bpmRange: [88, 100], bpmDefault: 95, defaultKey: 'A', defaultScale: 'minor',
    description: 'Dembow-Rhythmus: Kick auf jedem Schlag, Snare auf der 3 und dem Offbeat, Bass im Tresillo.',
    swing: [0, 0.1], timeSig: { num: 4, den: 4 }, fourOnFloor: true,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: [FOUR], vol: 0.9 },
      { key: 'snare', name: 'Snare', src: [k('drum-machine', 'snare'), k('drums', 'snare')], bars: ['...X..X....X..X.', '...X..X....X..XX'], vol: 0.75, fill: true },
      { key: 'rim', name: 'Rim', src: [k('drum-machine', 'rim'), k('drums', 'rim')], bars: ['...x..x....x..x.'], vol: 0.45, pan: -0.15, minCx: 0.35 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drums', 'hihatClosed'), k('drum-machine', 'hatClosed')], bars: [HATS8, 'xoxoxoxoxoxoxoxo'], vol: 0.4, pan: 0.15 },
      { key: 'perc', name: 'Timbal', src: [k('bongos', 'macho-open'), k('congas', 'quinto-slap')], bars: ['......o.......o.', '..o...o...o..oo.'], vol: 0.4, pan: 0.25, minCx: 0.55 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('sub808', undefined, { preset: 'clean' }, 2), k('bass', undefined, { style: 'electric' })], rhythms: ['x--x--x-x--x--x-', 'x--x....x--x....', 'x--x--x.x--x--..'], center: 36, vol: 0.8, octaves: 'some', fifths: true },
    chords: { src: [k('piano', undefined, undefined, 2), k('guitar', undefined, { type: 'nylon' }), k('pluck', undefined, { preset: 'pluck' })], rhythms: ['x..x..x.x..x..x.', 'x..x..x...x.....', HALF], size: 3, center: 62, vol: 0.45 },
    melody: { src: [k('pluck', undefined, { preset: 'pluck' }), k('flute'), k('marimba')], rhythms: ['x..x..x.x..x..x.', 'x.x..x..x.x..x..'], center: 72, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VII', 'III'], ['i', 'VII', 'VI', 'VII']], major: MAJOR_POP },
    arrangement: ARR_HIPHOP, labels: HIPHOP_LABELS,
    mix: MIX_HIPHOP,
  },

  afrobeats: {
    id: 'afrobeats', name: 'Afrobeats', bpmRange: [100, 115], bpmDefault: 108, defaultKey: 'G', defaultScale: 'major',
    description: 'Federnder Groove mit Shaker, Rim und Congas, synkopiertem Bass und hellen Gitarren- und Marimba-Linien.',
    swing: [0.15, 0.3], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: ['X......x..X.....', 'X..x....X..x....', 'X......x..X..o..'], vol: 0.9 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK], vol: 0.6, fill: true },
      { key: 'rim', name: 'Rim', src: [k('drum-machine', 'rim'), k('drums', 'rim')], bars: ['...x..x....x..x.', '..x..x....x..x..'], vol: 0.45, pan: -0.15 },
      { key: 'shaker', name: 'Shaker', src: [k('drums', 'shaker')], bars: ['xgxxxgxxxgxxxgxx', 'x.xxx.xxx.xxx.xx'], vol: 0.35, pan: 0.3 },
      { key: 'conga', name: 'Conga', src: [k('congas', 'conga-open', undefined, 2), k('djembe', 'tone')], bars: ['o..x..o.x..o..x.', '..x..o..x..x..o.'], vol: 0.45, pan: 0.2, minCx: 0.3 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drums', 'hihatClosed')], bars: ['..x...x...x...x.'], vol: 0.35, pan: 0.15, minCx: 0.5 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('bass', undefined, { style: 'electric' }, 2), k('sub808', undefined, { preset: 'clean' })], rhythms: ['x--x..x...x-x...', 'x-.x-...x-.x-.x.', 'x--x..x.x--x....'], center: 38, vol: 0.8, fifths: true, approach: true },
    chords: { src: [k('epiano', undefined, undefined, 2), k('guitar', undefined, { type: 'nylon' }), k('electric-guitar', undefined, { preset: 'clean' })], rhythms: ['..x..x....x..x..', 'x..x...x.x..x...', 'x-.x-...x-.x-...'], size: 4, center: 62, vol: 0.45 },
    melody: { src: [k('marimba', undefined, undefined, 2), k('kalimba'), k('steelpan'), k('pluck', undefined, { preset: 'mallet' })], rhythms: ['x.x..x.x..x.....', '..x.x..x.x..x...', 'x..x.x..x..x.x..'], center: 72, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'iv', 'VII', 'III'], ['i', 'VI', 'VII', 'i']], major: [['I', 'V', 'vi', 'IV'], ['IV', 'V', 'I', 'I'], ['I', 'IV', 'vi', 'V'], ['ii', 'V', 'I', 'I']] },
    arrangement: ARR_HIPHOP, labels: HIPHOP_LABELS,
    mix: MIX_HIPHOP,
  },

  hardstyle: {
    id: 'hardstyle', name: 'Hardstyle', bpmRange: [148, 160], bpmDefault: 150, defaultKey: 'G', defaultScale: 'minor',
    description: 'Gestimmte, verzerrte Kick spielt die Basslinie, dazu Supersaw-Hymnen und große Breakdowns.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: true,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('hardstyle-kick', undefined, { preset: 'euphoric' }, 2), k('hardstyle-kick', undefined, { preset: 'raw' })], bars: [FOUR], vol: 0.95, pitchedCenter: 33 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK], vol: 0.6, fill: true },
      { key: 'hatO', name: 'Open Hat', src: [k('drum-machine', 'hatOpen')], bars: [OFF_OPEN], vol: 0.4, pan: 0.1, cut: 1 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drum-machine', 'hatClosed')], bars: ['xgxgxgxgxgxgxgxg'], vol: 0.3, pan: 0.2, cut: 1, minCx: 0.3 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('rolling-bass', undefined, { preset: 'offbeat' }), k('reese', undefined, { preset: 'clean' })], rhythms: ['..x-..x-..x-..x-'], center: 40, vol: 0.55 },
    chords: { src: [k('supersaw', undefined, { preset: 'pad' }, 2), k('supersaw', undefined, { preset: 'anthem' })], rhythms: ['..x-..x-..x-..x-', SUSTAIN], size: 3, center: 62, vol: 0.45 },
    melody: { src: [k('supersaw', undefined, { preset: 'hardlead' }, 2), k('supersaw', undefined, { preset: 'lead' })], rhythms: ['x-x-x-.xx-x-x-..', 'x--x--x-x--x--x-', 'x-x-x-x-x---x-x-'], center: 72, motifBars: 2, vol: 0.5 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'VII', 'VI', 'VII'], ['VI', 'VII', 'i', 'i'], ['i', 'iv', 'VI', 'V']], major: MAJOR_POP },
    arrangement: ARR_EDM, risers: true,
    mix: MIX_HARD,
  },

  synthwave: {
    id: 'synthwave', name: 'Synthwave', bpmRange: [95, 118], bpmDefault: 105, defaultKey: 'E', defaultScale: 'minor',
    description: 'Achtziger-Groove: große Snare, Bass in Achteln mit Oktaven, warme Flächen und ein Lead mit Hall.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: [FOUR, 'X.......X.x.....'], vol: 0.85 },
      { key: 'snare', name: 'Snare', src: [k('drums', 'snare')], bars: [BACK], vol: 0.85, fill: true },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK], vol: 0.5, pan: 0.05, minCx: 0.3 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drum-machine', 'hatClosed'), k('drums', 'hihatClosed')], bars: [HATS8, 'xoxoxoxoxoxoxoxo'], vol: 0.4, pan: 0.15 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('fm-synth', undefined, { preset: 'bass' }, 2), k('acid', undefined, { waveform: 'saw' }), k('homecomputer-synth', undefined, { preset: 'bass' })], rhythms: ['x-x-x-x-x-x-x-x-', 'xxxxxxxxxxxxxxxx'], center: 36, vol: 0.7, octaves: 'alt' },
    chords: { src: [k('string-machine', undefined, { preset: 'strings' }, 2), k('supersaw', undefined, { preset: 'pad' }), k('string-machine', undefined, { preset: 'brass' })], rhythms: [SUSTAIN, HALF], size: 3, center: 62, vol: 0.45 },
    melody: { src: [k('supersaw', undefined, { preset: 'lead' }, 2), k('fm-synth', undefined, { preset: 'brass' }), k('homecomputer-synth', undefined, { preset: 'lead' })], rhythms: ['x---x-x-x---x-..', 'x-x-x-x-x-x-x---', 'x--.x--.x-x-x---'], center: 72, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'VII', 'VI', 'VII'], ['VI', 'VII', 'i', 'i'], ['i', 'iv', 'VI', 'VII']], major: MAJOR_POP },
    arrangement: ARR_EDM,
    mix: { fx: [{ group: 'drums', type: 'reverb', mix: 0.2 }, { group: 'music', type: 'chorus', mix: 0.4 }, { group: 'music', type: 'reverb', mix: 0.3 }, { group: 'master', type: 'limiter' }], volumes: { drums: 0.8, bass: 0.75, music: 0.7 }, sidechain: false },
  },

  pop: {
    id: 'pop', name: 'Pop', bpmRange: [95, 125], bpmDefault: 112, defaultKey: 'C', defaultScale: 'major',
    description: 'Klarer Beat mit Clap, Piano-Akkorden aus den bekannten vier Stufen und einer eingängigen Hook.',
    swing: [0, 0.05], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: ['X.....x.X.......', FOUR, 'X.......X.x.....'], vol: 0.9 },
      { key: 'snare', name: 'Snare', src: [k('drums', 'snare')], bars: [BACK], vol: 0.75, fill: true },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK], vol: 0.6, pan: 0.05 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drums', 'hihatClosed'), k('drum-machine', 'hatClosed')], bars: [HATS8, 'x.xox.x.x.xox.x.'], vol: 0.4, pan: 0.15, cut: 1 },
      { key: 'shaker', name: 'Shaker', src: [k('drums', 'shaker'), k('tambourine', 'shake')], bars: ['xgxgxgxgxgxgxgxg'], vol: 0.3, pan: 0.3, minCx: 0.5 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('bass', undefined, { style: 'electric' }, 2), k('fm-synth', undefined, { preset: 'bass' })], rhythms: ['x-------x---x---', 'x---..x-x---..x-', 'x-x-x-x-x-x-x-x-'], center: 38, vol: 0.75, approach: true, octaves: 'some' },
    chords: { src: [k('piano', undefined, undefined, 3), k('epiano'), k('guitar', undefined, { type: 'steel' })], rhythms: ['x-..x-..x-..x-..', 'x-x-x-x-x-x-x-x-', 'x--x--x-x--x--x-'], size: 3, center: 62, vol: 0.5 },
    melody: { src: [k('pluck', undefined, { preset: 'pluck' }, 2), k('vox', undefined, { preset: 'lead' }), k('epiano')], rhythms: ['x.x.x...x.x.x...', '..x.x.x.x--.....', 'x-x-x-x-x---....'], center: 72, motifBars: 2, vol: 0.5 },
    progressions: { minor: MINOR_POP, major: MAJOR_POP },
    arrangement: ARR_POP, labels: { verse: 'Strophe', build: 'Pre-Chorus', drop: 'Refrain', break: 'Bridge' },
    mix: { ...MIX_HIPHOP, fx: [...MIX_HIPHOP.fx, { group: 'music', type: 'delay', mix: 0.12 }] },
  },

  rock: {
    id: 'rock', name: 'Rock', bpmRange: [100, 150], bpmDefault: 124, defaultKey: 'E', defaultScale: 'minor',
    description: 'Backbeat mit Achtel-Hi-Hats, Crash auf den Teilanfängen und Tom-Fill, verzerrte Gitarrenakkorde und Achtelbass.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: ['X.......x.x.....', 'X.......X.......', 'X.....x.x.x.....'], vol: 0.9 },
      { key: 'snare', name: 'Snare', src: [k('drums', 'snare')], bars: [BACK, '....X.......X..g'], vol: 0.85, fill: true },
      { key: 'hat', name: 'Hi-Hat', src: [k('drums', 'hihatClosed')], bars: ['X.x.X.x.X.x.X.x.', HATS8], vol: 0.45, pan: 0.15, cut: 1 },
      { key: 'hatO', name: 'Open Hat', src: [k('drums', 'hihatOpen')], bars: ['..............o.'], vol: 0.4, pan: 0.15, minCx: 0.5, cut: 1 },
      { key: 'perc', name: 'Toms', src: [k('drums', 'tomMid'), k('delta-drums', 'tom-low')], bars: ['........................................................xxxX....'], vol: 0.7, pan: -0.1 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('babyblue-bass', undefined, undefined, 2), k('growlybass'), k('bass', undefined, { style: 'electric' })], rhythms: ['x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x.x.'], center: 40, vol: 0.75, approach: true },
    chords: { src: [k('electric-guitar', undefined, { preset: 'crunch' }, 3), k('fp-eguitar-dist'), k('gm-overdrive-guitar')], rhythms: ['x-x-x-x-x-x-x-x-', 'x-------x-------', 'x--x--x-x--x--x-'], size: 3, center: 55, vol: 0.5 },
    melody: { src: [k('electric-guitar', undefined, { preset: 'lead' }, 2), k('fp-eguitar-clean')], rhythms: ['x.x.x-..x.x.x---', 'x-x-x-x-x---....'], center: 67, motifBars: 2, vol: 0.45 },
    progressions: { minor: [['i', 'VII', 'VI', 'VII'], ['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VII', 'i']], major: [['I', 'IV', 'V', 'IV'], ['I', 'V', 'vi', 'IV'], ['I', 'bVII', 'IV', 'I']] },
    arrangement: ARR_POP, labels: { verse: 'Strophe', build: 'Pre-Chorus', drop: 'Refrain', break: 'Bridge' },
    mix: { fx: [{ group: 'drums', type: 'compressor' }, { group: 'music', type: 'reverb', mix: 0.12 }, { group: 'master', type: 'limiter' }], volumes: { drums: 0.85, bass: 0.8, music: 0.7 }, sidechain: false },
  },

  indie: {
    id: 'indie', name: 'Indie / Garage', bpmRange: [110, 165], bpmDefault: 140, defaultKey: 'D', defaultScale: 'major',
    description: 'Trockener, tighter Garage-Groove: Kick auf 1 und 3 mit Pushes, 16tel-Hi-Hats mit Achtel-Akzenten, offene Hat am Ende von Takt 4, hohe enge Gitarren-Dreiklänge in Achteln, Achtelbass und ein Staccato-Lead.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: ['X.......X.....x.', 'X.......X.x.....', 'X.....x.X.......'], vol: 0.85 },
      { key: 'snare', name: 'Snare', src: [k('drums', 'snare')], bars: [BACK], vol: 0.8 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drums', 'hihatClosed')], bars: ['XxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxX.'], vol: 0.4, pan: 0.15, cut: 1 },
      { key: 'hatO', name: 'Open Hat', src: [k('drums', 'hihatOpen')], bars: ['...............................................................x'], vol: 0.4, pan: 0.15, cut: 1 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('babyblue-bass', undefined, undefined, 2), k('growlybass'), k('bass', undefined, { style: 'electric' })], rhythms: ['x-x-x-x-x-x-x-x-', 'x.x.x.x.x.x.x.x.'], center: 40, vol: 0.75 },
    chords: { src: [k('electric-guitar', undefined, { preset: 'clean' }, 3), k('fp-eguitar-clean'), k('shiny-guitar')], rhythms: ['x.x.x.x.x.x.x.x.', 'x-x-x-x-x-x-x-x-'], size: 3, center: 67, vol: 0.45, pan: -0.2 },
    melody: { src: [k('electric-guitar', undefined, { preset: 'crunch' }, 2), k('fp-eguitar-clean')], rhythms: ['x.x.x.x.x.x.x...', 'x.xx.x.xx.x.x...', 'x.x.x...x.x.x.x.'], center: 71, motifBars: 2, vol: 0.45, pan: 0.2 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VI', 'V']], major: [['I', 'vi', 'IV', 'V'], ['I', 'iii', 'IV', 'V'], ['vi', 'IV', 'I', 'V']] },
    arrangement: ARR_POP, labels: { verse: 'Strophe', build: 'Pre-Chorus', drop: 'Refrain', break: 'Bridge' },
    mix: { fx: [{ group: 'drums', type: 'compressor' }, { group: 'music', type: 'reverb', mix: 0.08 }, { group: 'master', type: 'limiter' }], volumes: { drums: 0.85, bass: 0.8, music: 0.7 }, sidechain: false },
  },

  chiptune: {
    id: 'chiptune', name: 'Chiptune', bpmRange: [130, 160], bpmDefault: 145, defaultKey: 'C', defaultScale: 'major',
    description: '8-Bit wie auf alten Konsolen: Pulswellen-Lead, Dreiecks-Bass, Arpeggien und Delta-Drums.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: false,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('delta-drums', 'kick')], bars: ['X.....x.X.......', 'X.......X.x.....'], vol: 0.85 },
      { key: 'snare', name: 'Snare', src: [k('delta-drums', 'snare')], bars: [BACK], vol: 0.75, fill: true },
      { key: 'hat', name: 'Noise Hat', src: [k('chiptune', undefined, { preset: 'hat' }), k('square-chip', undefined, { preset: 'noise-hat' })], bars: [HATS8, 'xoxoxoxoxoxoxoxo'], vol: 0.35, pan: 0.15, root: 72 },
      { key: 'crash', name: 'Crash', src: [k('delta-drums', 'crash')], bars: ['X...............'], vol: 0.5 },
    ],
    bass: { style: 'pattern', src: [k('chiptune', undefined, { preset: 'triangle' }, 2), k('square-chip', undefined, { preset: 'buzz-tri' }), k('wavetable-chip', undefined, { preset: 'soft-bass' })], rhythms: ['x-x-x-x-x-x-x-x-', 'x-xxx-xxx-xxx-xx'], center: 40, vol: 0.75, octaves: 'alt' },
    chords: { src: [k('chiptune', undefined, { preset: 'pulse25' }, 2), k('square-chip', undefined, { preset: 'square' }), k('fm-chip', undefined, { preset: 'organ' })], rhythms: ['xxxxxxxxxxxxxxxx'], size: 3, center: 64, vol: 0.35, arp: true },
    melody: { src: [k('chiptune', undefined, { preset: 'lead' }, 2), k('square-chip', undefined, { preset: 'echo-lead' }), k('wavetable-chip', undefined, { preset: 'square-ish' })], rhythms: ['x.xxx.x.x.xxx.x.', 'x-x-x-xxx-x-x---', 'x-.xx-.xx-x-x-..'], center: 76, motifBars: 2, vol: 0.5 },
    progressions: { minor: [['i', 'VI', 'VII', 'i'], ['i', 'iv', 'VII', 'III'], ['i', 'VI', 'III', 'VII']], major: [['I', 'IV', 'V', 'I'], ['I', 'vi', 'IV', 'V'], ['I', 'V', 'vi', 'IV'], ['vi', 'IV', 'V', 'I']] },
    arrangement: ARR_CHIP,
    mix: { fx: [{ group: 'music', type: 'delay', mix: 0.15 }, { group: 'master', type: 'limiter' }], volumes: { drums: 0.8, bass: 0.8, music: 0.7 }, sidechain: false },
  },

  eurodance: {
    id: 'eurodance', name: 'Eurodance', bpmRange: [135, 145], bpmDefault: 140, defaultKey: 'A', defaultScale: 'minor',
    description: 'Neunziger-Rave-Pop: Offbeat-Oktavbass, Supersaw-Stabs auf dem Offbeat und eine große Hook.',
    swing: [0, 0], timeSig: { num: 4, den: 4 }, fourOnFloor: true,
    drums: [
      { key: 'kick', name: 'Kick', src: [k('drums', 'kick')], bars: [FOUR], vol: 0.9 },
      { key: 'clap', name: 'Clap', src: [k('drum-machine', 'clap')], bars: [BACK], vol: 0.65, fill: true },
      { key: 'hatO', name: 'Open Hat', src: [k('drum-machine', 'hatOpen')], bars: [OFF_OPEN], vol: 0.45, pan: 0.1, cut: 1 },
      { key: 'hat', name: 'Hi-Hat', src: [k('drum-machine', 'hatClosed')], bars: ['xg..xg..xg..xg..'], vol: 0.35, pan: 0.2, cut: 1, minCx: 0.3 },
      { key: 'perc', name: 'Tambourine', src: [k('tambourine', 'hit'), k('drum-machine', 'perc')], bars: ['....x.......x...', '..o...o...o...o.'], vol: 0.35, pan: -0.25, minCx: 0.5 },
      crash,
    ],
    bass: { style: 'pattern', src: [k('rolling-bass', undefined, { preset: 'offbeat' }, 2), k('fm-synth', undefined, { preset: 'bass' })], rhythms: ['..x-..x-..x-..x-', '..x.x.x...x.x.x.'], center: 40, vol: 0.75, octaves: 'alt' },
    chords: { src: [k('supersaw', undefined, { preset: 'anthem' }, 2), k('rave', undefined, { preset: 'stab' }), k('supersaw', undefined, { preset: 'pad' })], rhythms: ['..x-..x-..x-..x-', '..x...x...x.x.x.'], size: 3, center: 64, vol: 0.45 },
    melody: { src: [k('supersaw', undefined, { preset: 'lead' }, 2), k('pluck', undefined, { preset: 'pluck' }), k('vox', undefined, { preset: 'lead' })], rhythms: ['x.xx.x.xx.x.x.x.', 'x..x..x.x..x..x.', 'x-x-x-x-x-..x-x-'], center: 72, motifBars: 2, vol: 0.5 },
    progressions: { minor: [['i', 'VI', 'III', 'VII'], ['i', 'VI', 'VII', 'i'], ['VI', 'VII', 'i', 'i'], ['i', 'iv', 'VII', 'III']], major: MAJOR_POP },
    arrangement: ARR_EDM, risers: true,
    mix: MIX_CLUB,
  },
};

export const GENRES: GenreInfo[] = Object.values(GENRE_PROFILES).map(
  ({ id, name, bpmRange, defaultKey, defaultScale, description }) => ({ id, name, bpmRange, defaultKey, defaultScale, description }),
);

/** Generic fallbacks per drum lane, when the genre's own sources are missing from the manifest. */
export const LANE_FALLBACK: Record<LaneKey, Src[]> = {
  kick: [k('drums', 'kick'), k('breakbeat', 'kick'), k('delta-drums', 'kick')],
  snare: [k('drums', 'snare'), k('drum-machine', 'snare'), k('breakbeat', 'snare'), k('delta-drums', 'snare')],
  clap: [k('drum-machine', 'clap'), k('delta-drums', 'clap'), k('drums', 'snare')],
  rim: [k('drum-machine', 'rim'), k('drums', 'rim')],
  ghost: [k('breakbeat', 'ghost'), k('drums', 'rim')],
  hat: [k('drums', 'hihatClosed'), k('drum-machine', 'hatClosed'), k('breakbeat', 'hat')],
  hatO: [k('drums', 'hihatOpen'), k('drum-machine', 'hatOpen')],
  ride: [k('drums', 'ride'), k('drum-machine', 'ride'), k('breakbeat', 'ride')],
  shaker: [k('drums', 'shaker'), k('tambourine', 'shake')],
  perc: [k('drum-machine', 'perc'), k('drum-machine', 'rim'), k('drums', 'rim')],
  conga: [k('congas', 'conga-open'), k('drum-machine', 'perc')],
  metal: [k('metal', 'pipe'), k('drum-machine', 'perc')],
  crash: [k('drums', 'crash'), k('delta-drums', 'crash')],
};

export const ROLE_FALLBACK: Record<'bass' | 'chords' | 'melody', Src[]> = {
  bass: [k('bass'), k('sub808'), k('fm-synth', undefined, { preset: 'bass' }), k('acid')],
  chords: [k('piano'), k('epiano'), k('string-machine'), k('organ')],
  melody: [k('pluck'), k('piano'), k('supersaw'), k('flute')],
};

export const FX_SOURCES: Record<'riser' | 'impact', Src> = {
  riser: k('fx', 'riser'),
  impact: k('fx', 'impact'),
};

export const isGenreId = (id: string): id is GenreId => id in GENRE_PROFILES;

export function defaultKeyScale(genre: GenreId): { key: KeyName; scale: ScaleId } {
  const p = GENRE_PROFILES[genre];
  return { key: p.defaultKey, scale: p.defaultScale };
}
