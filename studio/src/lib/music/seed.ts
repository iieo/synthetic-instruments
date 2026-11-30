// Creative seed: one song seed, one independent random stream per dimension, weighted rolls from genre
// tables. Locking or rerolling one dimension leaves every other dimension unchanged. Pure, runs in Node.
import { GENRE_PROFILES } from '../beatgen/genres';
import { deriveSeed, mulberry32, type Rng } from '../beatgen/rng';
import type { GenreId } from '../beatgen/types';
import { parseRoman, pcName } from './harmony';

export const DIMENSIONS = [
  'genre', 'key', 'mode', 'timeSig', 'tempo', 'swing', 'progression', 'harmonicRhythm', 'colorChords',
  'form', 'phraseStructure', 'hookArchetype', 'melodicDevice', 'bassApproach', 'texture',
  'drumVariant', 'instruments', 'humanize', 'transitions', 'signatureMoves', 'lyrics',
] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export type Surprise = 'low' | 'medium' | 'high';
export const BRIEF_MODES = [
  'major', 'minor', 'dorian', 'phrygian', 'phrygianDominant', 'lydian', 'mixolydian',
  'harmonicMinor', 'melodicMinor', 'blues',
] as const;
export type BriefMode = (typeof BRIEF_MODES)[number];

export const SOUND_PALETTES = ['hybrid', 'synthetic', 'recorded', 'acoustic', 'vintage', 'world'] as const;
export type SoundPalette = (typeof SOUND_PALETTES)[number];

export const SONG_LENGTHS = ['sketch', 'standard', 'epic'] as const;
export type SongLength = (typeof SONG_LENGTHS)[number];

export const TIME_SIGS = ['4/4', '3/4', '6/8', '5/4', '7/8'] as const;
export type TimeSigLabel = (typeof TIME_SIGS)[number];

export type BriefGenreCategory = 'electronic' | 'hiphop' | 'pop-rock' | 'jazz-world-film';

const MODE_NAMES: Record<BriefMode, string> = {
  major: 'Dur (Ionisch)', minor: 'Moll (Äolisch)', dorian: 'Dorisch', phrygian: 'Phrygisch',
  phrygianDominant: 'Phrygisch-Dominant', lydian: 'Lydisch', mixolydian: 'Mixolydisch',
  harmonicMinor: 'Harmonisch Moll', melodicMinor: 'Melodisch Moll', blues: 'Blues',
};
const MINORISH: BriefMode[] = ['minor', 'dorian', 'phrygian', 'phrygianDominant', 'harmonicMinor', 'melodicMinor', 'blues'];
export const isMinorMode = (m: BriefMode) => MINORISH.includes(m);

const PALETTE_NAMES: Record<SoundPalette, string> = {
  hybrid: 'Gemischt (Synth & Akustik)',
  synthetic: 'Synthetisch',
  recorded: 'Echte Aufnahmen (Open Source)',
  acoustic: 'Akustisch & Orchester',
  vintage: 'Vintage & Analog',
  world: 'Weltmusik & Organisch',
};

type W<T> = [T, number][];

export interface CatalogEntry { id: string; name: string; category?: string; description?: string; pitched?: boolean; pads?: string[] }

interface GenreCard {
  name: string;
  category: BriefGenreCategory;
  description: string;
  beatGenre: GenreId | null;
  tempo: [number, number];
  timeSigs?: W<TimeSigLabel>;
  swing: W<number>;
  modes: W<BriefMode>;
  /** Pitch class weights; missing = flat with the usual producer keys a bit more likely. */
  keys?: Partial<Record<number, number>>;
  major: W<string>;
  minor: W<string>;
  forms: W<string>;
  sketchForms?: W<string>;
  signature: string[];
  instruments: Partial<Record<Role, string[]>>;
  /** Roll only the listed instruments, without matching extras from the catalog. */
  strictInstruments?: boolean;
  humanize: W<[number, number]>;
  /** Idiomatic groove: drum grids, bass and chord rhythm with tool parameters (printed in the brief). */
  groove?: string;
  /** Mix conventions: band owners, sidechain, space, master style. */
  mix?: string;
  /** Genre pools; missing = the shared tables, which hold options that sound wrong in some genres. */
  bass?: W<string>;
  harmonicRhythms?: W<string>;
  /** Section transitions; missing = the shared pools (which include snare rolls and tom runs). */
  transitions?: { big: W<string>; small: W<string> };
}

type Role = 'drums' | 'bass' | 'keys' | 'pad' | 'lead' | 'fx';

const EDM_FORMS: W<string> = [
  ['Intro 16, Build 8, Drop 16, Breakdown 16, Build 8, Drop 16, Outro 16', 3],
  ['Intro 16, Break 16, Build 8, Drop 16, Break 16, Build 8, Drop 32, Outro 16', 2],
  ['Intro 32, Drop 32, Breakdown 16, Build 8, Drop 32, Outro 32', 1],
];
const EDM_SKETCH: W<string> = [
  ['Intro 4, Build 4, Drop 8, Outro 4', 3],
  ['Intro 4, Drop 8, Break 4, Drop 8', 2],
];
const SONG_FORMS: W<string> = [
  ['Intro 8, Verse 16, Chorus 8, Verse 16, Chorus 8, Bridge 8, Chorus 16, Outro 8', 3],
  ['Intro 4, Verse 8, Pre 4, Chorus 8, Verse 8, Pre 4, Chorus 8, Bridge 8, Chorus 16, Outro 4', 2],
  ['Chorus 8, Verse 16, Chorus 8, Verse 8, Bridge 8, Chorus 16, Outro 4', 1],
  ['Intro 4, A 8, B 8, A 8, C 8, B 8, Outro 4', 1],
];
const SONG_SKETCH: W<string> = [
  ['Intro 4, Verse 8, Chorus 8, Outro 4', 3],
  ['Intro 4, A 8, B 8', 2],
];
const POP_MAJOR: W<string> = [
  ['I V vi IV', 3], ['vi IV I V', 3], ['I vi IV V', 2], ['IV V vi I', 2], ['I IV vi V', 2],
  ['I iii IV V', 1.5], ['I V/vi vi IV', 1.5], ['I IV ii V', 1.5], ['IV V iii vi', 1.5], ['I bVII IV I', 1.5],
];
const POP_MINOR: W<string> = [
  ['i VI III VII', 3], ['i iv VI V', 2], ['i VI VII i', 2], ['VI VII i i', 1.5],
  ['i VII VI VII', 1.5], ['i III VII VI', 2], ['i iv VII III', 1.5], ['i v VI iv', 1.5],
];
const SW_STRAIGHT: W<number> = [[50, 5], [54, 2]];
const HUM_TIGHT: W<[number, number]> = [[[0.05, 0], 3], [[0.08, 2], 2], [[0.1, 3], 1]];
const HUM_LOOSE: W<[number, number]> = [[[0.1, 4], 2], [[0.14, 6], 2], [[0.12, 8], 1]];

/** Progressions of the beat generator's profile, weight 1 each. */
const fromProfile = (g: GenreId, kind: 'major' | 'minor'): W<string> => GENRE_PROFILES[g].progressions[kind].map((p) => [p.join(' '), 1]);
const tempoOf = (g: GenreId): [number, number] => [...GENRE_PROFILES[g].bpmRange] as [number, number];

const CARDS: Record<string, GenreCard> = {
  pop: {
    name: 'Pop', category: 'pop-rock', description: 'Eingängige Hooks, klare Strophe-Chorus-Dynamik und moderne Synths',
    beatGenre: 'pop', tempo: [98, 128], timeSigs: [['4/4', 8], ['6/8', 1.5], ['3/4', 0.6]], swing: SW_STRAIGHT,
    modes: [['major', 4], ['minor', 3], ['mixolydian', 1.2], ['dorian', 1.2], ['lydian', 0.8]],
    major: POP_MAJOR, minor: POP_MINOR, forms: SONG_FORMS, sketchForms: SONG_SKETCH,
    signature: [
      'Post-Chorus mit kurzem Synth- oder Vocal-Chop-Hook',
      'Letzter Chorus mit Lift (Gegenmelodie oder Rückung um einen Halbton)',
      'Pre-Chorus auf einem Orgelpunkt (Pedal) über IV oder V',
      'Strophe extrem ausgedünnt (nur Bass, Snap und gedämpfte Keys), Chorus öffnet breit',
    ],
    instruments: {
      drums: ['drums', 'drum-machine'],
      bass: ['moog-bass', 'bass', 'sub808', 'fm-synth'],
      keys: ['piano', 'strum-guitar', 'cp80', 'felt-piano', 'wurlitzer', 'headroom-piano', 'dx-epiano', 'epiano', 'chord-stab'],
      lead: ['pluck', 'supersaw', 'vox', 'prophet-brass', 'karplus-synth'],
      pad: ['juno-pad', 'string-machine', 'crowd-choir-oh', 'granular-pad', 'crowd-choir-ah', 'mellotron'],
      fx: ['vocal-chops', 'crowd-shouts'],
    },
    humanize: HUM_TIGHT,
  },
  rock: {
    name: 'Rock', category: 'pop-rock', description: 'Treibende Gitarren, organische Drums und kraftvolle Refrains',
    beatGenre: 'rock', tempo: [100, 152], timeSigs: [['4/4', 7], ['6/8', 1.5], ['3/4', 0.8], ['5/4', 0.5]], swing: [[50, 6], [54, 1]],
    modes: [['major', 3], ['mixolydian', 3], ['minor', 3], ['dorian', 1.2], ['blues', 1]],
    major: [['I bVII IV', 3], ['I IV V', 3], ['I V IV', 1.5], ['I7 bVII IV I7', 1.5], ['I bIII IV', 1.5], ['I vi bVII IV', 1.5]],
    minor: [['i VII VI', 3], ['i VI VII', 2], ['i iv VII i', 1.5], ['i bIII IV i', 1.5], ['i bVI bVII i', 1.5]],
    forms: [
      ['Intro 8, Verse 16, Chorus 8, Verse 16, Chorus 8, Solo 16, Chorus 16, Outro 4', 3],
      ['Intro 4, Verse 16, Pre 8, Chorus 16, Verse 16, Chorus 16, Bridge 8, Chorus 16', 2],
    ],
    sketchForms: SONG_SKETCH,
    signature: [
      'Powerchords (Grundton und Quinte) im Chorus; die Strophe trägt ein Riff, gedämpfte Achtel oder offene Akkorde (Arpeggio nur als eine Möglichkeit unter mehreren)',
      'Tom-Fill nur vor dem letzten Chorus, sonst kurze Snare- oder Crash-Akzente',
      'Riff in der Strophe, das im Solo-Teil rhythmisch versetzt wiederkommt',
      'Halftime-Breakdown in der Bridge vor dem letzten Chorus',
      'Zwei Gitarren mit getrennten Aufgaben: eine schlägt Achtel, die andere spielt Riff oder Licks',
    ],
    instruments: {
      drums: ['drs-drums', 'big-rusty-drums', 'unruly-drums', 'gm-drums', 'drums'],
      bass: ['babyblue-bass', 'growlybass', 'bass'],
      keys: ['gm-overdrive-guitar', 'power-chords-di', 'fp-eguitar-clean', 'strat-chords-major', 'green-guitar', 'gm-muted-guitar', 'electric-guitar', 'wurlitzer', 'tonewheel-organ', 'piano'],
      lead: ['gm-overdrive-guitar', 'fp-eguitar-dist', 'green-guitar', 'electric-guitar', 'dobro', 'harmonica'],
      pad: ['tonewheel-organ', 'mellotron', 'string-ensemble'],
    },
    strictInstruments: true,
    humanize: HUM_LOOSE,
  },
  indie: {
    name: 'Indie / Garage Rock', category: 'pop-rock', description: 'Verzahnte Gitarren mit knackigen Achteln über maschinentighten Drums',
    beatGenre: 'indie', tempo: [108, 172], timeSigs: [['4/4', 10]], swing: [[50, 8], [52, 1]],
    modes: [['major', 4], ['minor', 2], ['mixolydian', 1.5]],
    major: [
      ['I vi I vi I vi V V', 3], ['ii V I IV', 2.5], ['I IV V', 2], ['I bVII IV', 2], ['vi IV I V', 2],
      ['I iii IV IV', 1.5], ['IV V I vi', 1.5], ['ii7 V7 I IV7 vii°', 1],
    ],
    minor: [['i bVI bIII bVII', 3], ['i iv bVII bIII', 1.5], ['i bVII bVI V', 1.5], ['i bIII bVII IV', 1.5]],
    forms: [
      ['Intro 8, Verse 16, Chorus 8, Verse 16, Chorus 8, Bridge 8, Solo 8, Chorus 8, Hook-Vamp 16', 3],
      ['Intro 4, Verse 16, Pre 4, Chorus 8, Verse 16, Pre 4, Chorus 8, Solo 8, Chorus 8, Outro 4', 2],
      ['Intro 8, Verse 8, Chorus 8, Verse 8, Chorus 8, Bridge 8, Chorus 16, Hook-Vamp 8', 1.5],
    ],
    sketchForms: [['Intro 4, Verse 8, Chorus 8, Hook-Vamp 4', 3], ['Intro 4, Verse 8, Chorus 8, Outro 4', 1.5]],
    signature: [
      'Zwei Gitarren verzahnt, hart links und rechts, nie gedoppelt: die Rhythmusgitarre spielt Teilakkorde (2 bis 3 Töne, hohe enge Lage) in gedämpften Abschlag-Achteln, die Lead-Gitarre ein eigenes Riff',
      'Lead-Riff synkopiert und straff auf dem Raster, Einzeltöne um G3 bis Bb3, pendelnde Terzen mit Tonwiederholungen; jede Note klingt bis zur nächsten, sonst wirkt das Riff roboterhaft',
      'Drums maschinentight: quantisiert, fast keine Fills, Crash nur auf Chorus- und Vamp-Anfang',
      'Genau ein überraschender Akkord (verminderter Akkord oder geborgte Dominante, z. B. in der Bridge)',
      'Chorus-Lead hoch und glockig (etwa C5 bis G5), schrittweise Linie als Antwort auf den Gesang',
      'Langer Hook-Vamp als Coda auf den Chorus-Akkorden, Lead und Gesang variieren darüber',
      'Kurzes komponiertes Solo wie eine zweite Gesangsstimme, nah an der Gesangsmelodie',
      'Beweglicher, melodischer Bass mit Durchgangstönen als eigene Gegenstimme',
      'Gesang: Strophe tief und erzählend, Chorus eine Oktave höher (Falsett)',
    ],
    instruments: {
      drums: ['drs-drums', 'kit-707', 'unruly-drums', 'gm-drums', 'big-rusty-drums'],
      bass: ['babyblue-bass', 'growlybass'],
      keys: ['fp-eguitar-clean', 'strat-chords-major', 'gm-overdrive-guitar', 'green-guitar', 'power-chords-di', 'gm-muted-guitar', 'electric-guitar'],
      lead: ['gm-overdrive-guitar', 'green-guitar', 'fp-eguitar-clean', 'electric-guitar'],
      pad: ['tonewheel-organ', 'string-machine', 'juno-pad'],
    },
    strictInstruments: true,
    humanize: [[[0.03, 0], 3], [[0.05, 0], 2], [[0.06, 2], 1]],
  },
  funk: {
    name: 'Funk / Disco', category: 'pop-rock', description: 'Synkopierte Pocket-Grooves, Clavinet, Bläser-Stabs und treibender Bass',
    beatGenre: 'house', tempo: [102, 124], timeSigs: [['4/4', 9]], swing: [[54, 3], [56, 4], [58, 2], [50, 1]],
    modes: [['dorian', 4], ['mixolydian', 3], ['minor', 2], ['blues', 1]],
    major: [['I7 IV7', 3], ['I9 IV9', 2], ['ii7 V7 I9', 2], ['I7 bVII7 IV7 I7', 1.5]],
    minor: [['i7 IV7', 4], ['i9 iv9', 2.5], ['i7 bVII7 VImaj7 V7', 2], ['i9', 1.5], ['i7 III7 IV7 V7', 1.5]],
    forms: [
      ['Intro 8, Groove 16, Chorus 8, Groove 16, Breakdown 8, Chorus 16, Outro 8', 3],
      ['Intro 4, Verse 8, Pre 4, Chorus 8, Verse 8, Bridge 8, Chorus 16, Outro 4', 2],
    ],
    sketchForms: [['Intro 4, Groove 8, Chorus 8, Outro 4', 3]],
    signature: [
      'Synkopierter 16tel-Slap/Ghost-Bass auf "The One" (starke 1, luftige 2–4)',
      'Kurze Bläser-Stabs (Brass/Sax) als Antwort in den Lücken der Melodie',
      'Clavinet oder Wah-Gitarre mit perkussiven Dead-Notes auf den Offbeats',
      'Oktav-Streicher im Chorus (Disco-Lift)',
    ],
    instruments: {
      drums: ['drums', 'drum-machine', 'congas', 'cowbell', 'cabasa'],
      bass: ['bass', 'moog-bass', 'fm-synth'],
      keys: ['clavinet', 'wurlitzer', 'epiano', 'electric-guitar'],
      lead: ['trumpet', 'baritone-sax', 'soprano-sax', 'prophet-brass', 'vocoder-synth'],
      pad: ['string-ensemble', 'juno-pad'],
    },
    humanize: HUM_LOOSE,
  },
  blues: {
    name: 'Blues / Soul', category: 'pop-rock', description: 'Ausdrucksstarke Blue Notes, Shuffle-Groove, Orgel und warme Bläser',
    beatGenre: null, tempo: [68, 118], timeSigs: [['4/4', 5], ['6/8', 3], ['3/4', 1]], swing: [[62, 3], [66, 4], [58, 2]],
    modes: [['blues', 4], ['mixolydian', 3], ['dorian', 2], ['major', 1.5]],
    major: [['I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7', 3], ['I7 IV7 I7 V7', 2], ['I6 IV7 I6 V9', 2]],
    minor: [['i7 iv7 i7 V7', 3], ['i7 i7 i7 i7 iv7 iv7 i7 i7 bVI7 V7 i7 V7', 2.5], ['i9 iv9 bVI9 V7', 2]],
    forms: [
      ['Intro 4, A 12, A 12, Solo 12, A 12, Outro 4', 3],
      ['Intro 4, Verse 8, Chorus 8, Verse 8, Bridge 8, Chorus 8, Outro 4', 2],
    ],
    sketchForms: [['Intro 4, A 12, Outro 4', 3]],
    signature: [
      'Turnaround in den letzten 2 Takten (chromatisch fallende Basslinie zur V7)',
      'Call-and-Response zwischen Lead-Gitarre/Bläsern und Orgel/Keys',
      'Blue Note (b5/b3) als expressiver Vorhalt vor der Quinte oder Terz',
    ],
    instruments: {
      drums: ['drums', 'tambourine'],
      bass: ['bass', 'contrabass'],
      keys: ['wurlitzer', 'tonewheel-organ', 'piano', 'honky-tonk'],
      lead: ['dobro', 'electric-guitar', 'harmonica', 'baritone-sax', 'cornet'],
      pad: ['tonewheel-organ', 'mellotron'],
    },
    humanize: HUM_LOOSE,
  },
  metal: {
    name: 'Metal / Prog', category: 'pop-rock', description: 'Tiefe Riffs, ungerade Taktarten, dramatische Harmonik und Double-Kick',
    beatGenre: null, tempo: [110, 178], timeSigs: [['4/4', 4], ['7/8', 2.5], ['5/4', 2], ['6/8', 1.5]], swing: [[50, 8]],
    modes: [['phrygian', 3], ['harmonicMinor', 3], ['minor', 3], ['phrygianDominant', 2], ['dorian', 1]],
    major: [['I bII I bVII', 1]],
    minor: [['i bII i VII', 3], ['i VI bII V', 2.5], ['i bV iv bII', 2], ['i VI III VII', 2], ['i iv bII V', 2]],
    forms: [
      ['Intro 8, Riff 8, Verse 16, Chorus 8, Riff 8, Bridge 8, Solo 16, Chorus 16, Outro 8', 3],
      ['Intro 8, A 8, B 8, Break 8, C 16, A 8, Outro 8', 2],
    ],
    sketchForms: [['Intro 4, Riff 8, Chorus 8', 3]],
    signature: [
      'Ungerade Taktart oder Polyrhythmus (z. B. 7/8-Riff über 4/4-Backbeat)',
      'Palmmuted-Riff-Strophe kontrastiert mit weit geöffnetem Chorus',
      'Halftime-Breakdown mit tiefen Powerchords und China/Crash-Akzenten',
      'Harmonische Moll- oder Phrygisch-Dominant-Lead-Linie im Solo',
    ],
    instruments: {
      drums: ['drums', 'timpani'],
      bass: ['bass', 'reese'],
      keys: ['electric-guitar', 'harpsichord', 'organ'],
      lead: ['electric-guitar', 'prophet-brass', 'violin'],
      pad: ['string-ensemble', 'mellotron', 'organ'],
    },
    humanize: HUM_TIGHT,
  },
  trap: {
    name: 'Trap', category: 'hiphop', description: 'Tiefe 808-Glides, Halftime-Snare auf 3 und dunkle Glocken- oder Flöten-Hooks',
    beatGenre: 'trap', tempo: [128, 152], timeSigs: [['4/4', 9]], swing: [[50, 6], [54, 1]],
    modes: [['minor', 4], ['phrygian', 2.5], ['harmonicMinor', 2], ['phrygianDominant', 1]],
    keys: { 1: 2, 5: 2, 7: 2, 9: 2, 2: 1.5, 4: 1.5, 6: 1.5 },
    major: [['vi IV I V', 1]],
    minor: [['i VI', 3], ['i iv VI V', 2], ['i VI III VII', 2], ['i', 1], ['i bII', 1.5], ['i iv', 2], ['i VII VI V', 1.5], ['i bVI bII V', 1.5]],
    forms: [
      ['Intro 8, Hook 16, Verse 16, Hook 16, Verse 16, Hook 16, Outro 8', 3],
      ['Intro 4, Verse 16, Hook 8, Verse 16, Hook 8, Bridge 8, Hook 16', 1.5],
    ],
    sketchForms: [['Intro 4, Hook 8, Verse 8', 3]],
    signature: [
      '1 bis 2 Takte nur 808 und Hook vor dem Hook-Einsatz',
      'Hi-Hat-Muster wechselt pro Teil (Achtel, Triolen-Rolls, 3-3-2)',
      '808 gleitet am Phrasenende eine Quarte oder Oktave nach oben',
      'Drill-Hats 3-3-2 nur im zweiten Verse',
    ],
    instruments: {
      drums: ['drums', 'drum-machine', 'electro-tom'],
      bass: ['sub808', 'moog-bass'],
      keys: ['piano', 'bells', 'music-box', 'harpsichord', 'cp80'],
      lead: ['bells', 'pluck', 'flute', 'vsco-flute', 'duduk', 'pipa', 'guzheng'],
      pad: ['string-ensemble', 'vox', 'granular-pad', 'vsco-cellos', 'mellotron'],
      fx: ['vocal-chops', 'crowd-shouts'],
    },
    humanize: HUM_TIGHT,
  },
  lofi: {
    name: 'Lo-fi Hip-Hop', category: 'hiphop', description: 'Warme Jazz-Septakkorde, lässiger Swing und intime Vintage-Klangfarben',
    beatGenre: 'lofi', tempo: [70, 90], timeSigs: [['4/4', 7], ['3/4', 1.5], ['6/8', 1]], swing: [[56, 2], [58, 3], [62, 2.5]],
    modes: [['major', 2], ['dorian', 3], ['minor', 2], ['lydian', 1]],
    major: [['ii7 V7 Imaj7', 3], ['Imaj7 vi7 ii7 V7', 3], ['IVmaj7 iii7 vi7', 2], ['Imaj7 IVmaj7', 2], ['IVmaj9 iv9 iii7 vi9', 2], ['Imaj9 VI7 ii9 V13', 1.5]],
    minor: [['i7 iv7', 2], ['iiø7 V7 i7', 2.5], ['i9 VImaj7', 2], ['i9 IV7 VImaj7 V7', 1.5]],
    forms: [
      ['Intro 4, A 8, B 8, A 8, B 8, Outro 4', 3],
      ['Intro 8, A 16, B 8, A 16, Outro 8', 2],
    ],
    sketchForms: [['Intro 4, A 8, B 8', 3]],
    signature: [
      'Oberste Akkordstimme bleibt fast liegen (9 und 13 oben, Rootless Voicing)',
      'Tiefpass auf Intro und Outro, der sich in Teil A langsam öffnet',
      'Ghost-Snares und eine leicht späte Snare (laid-back Pocket)',
      '1 Takt Drum-Dropout vor Teil B',
    ],
    instruments: {
      drums: ['boom-bap-kit', 'breakbeat', 'drums', 'cabasa'],
      bass: ['bass', 'meatbass', 'contrabass', 'marimbula'],
      keys: ['felt-piano', 'wurlitzer', 'epiano', 'dx-epiano', 'piano', 'upright-piano-kw', 'vcsl-vibraphone'],
      lead: ['vsco-flute', 'soprano-sax', 'weresax', 'guitar', 'vibraphone', 'kalimba', 'melodica'],
      pad: ['juno-pad', 'mellotron', 'string-machine', 'vsco-cellos'],
      fx: ['vinyl-crackle', 'tape-hiss'],
    },
    humanize: HUM_LOOSE,
  },
  'boom-bap': {
    name: 'Boom Bap', category: 'hiphop', description: 'Druckvolle 90s-Breakbeats, gesampelte Jazz-Chords und trockener Punch',
    beatGenre: 'boom-bap', tempo: [82, 96], timeSigs: [['4/4', 9]], swing: [[56, 2], [58, 3], [62, 2.5]],
    modes: [['minor', 3], ['dorian', 3], ['harmonicMinor', 1]],
    major: fromProfile('boom-bap', 'major'),
    minor: [...fromProfile('boom-bap', 'minor'), ['i9 iv9', 2], ['iiø7 V7 i9', 2]],
    forms: [['Intro 4, Verse 16, Hook 8, Verse 16, Hook 8, Outro 4', 3]],
    sketchForms: [['Intro 4, Verse 8, Hook 8', 3]],
    signature: [
      'Sample-artiger Akkord-Loop mit einem Akkord, der im Hook ausgetauscht wird',
      'Kick-Muster x.....x...x..... mit einer verschobenen Kick im zweiten Takt',
      'Bläser- oder Vibraphon-Stab als Akzent am Phrasenende',
    ],
    instruments: {
      drums: ['boom-bap-kit', 'breakbeat', 'drums'],
      bass: ['bass', 'meatbass', 'contrabass'],
      keys: ['piano', 'felt-piano', 'wurlitzer', 'epiano', 'honky-tonk'],
      lead: ['weresax', 'baritone-sax', 'cornet', 'vsco-trumpet', 'vibraphone'],
      pad: ['string-ensemble', 'mellotron', 'vsco-violins'],
      fx: ['vinyl-crackle', 'tape-hiss', 'crowd-shouts'],
    },
    humanize: HUM_LOOSE,
  },
  rnb: {
    name: 'R&B / Neo-Soul', category: 'hiphop', description: 'Reiche 9er/13er-Voicings, laid-back Groove und chromatische Bass-Slides',
    beatGenre: null, tempo: [64, 96], timeSigs: [['4/4', 6], ['6/8', 2.5], ['3/4', 1]], swing: [[54, 2], [56, 3], [60, 2.5]],
    modes: [['major', 3], ['dorian', 3], ['minor', 1.5], ['lydian', 1]],
    major: [
      ['ii9 V13 Imaj9 vi9', 3], ['Imaj7 IVmaj7', 3], ['IVmaj9 iv9 iii7 vi9', 2.5],
      ['iv9 bVII13 Imaj9', 2], ['ii9 bII9 Imaj9', 1.5], ['Imaj9 V/vi vi9 IVmaj9', 1.5],
    ],
    minor: [['i9 iv9', 2.5], ['i7 VImaj7 VII', 1.5], ['i9 bVI9 bVII13 i9', 2], ['iiø7 V7 i9 VI9', 2]],
    forms: [['Intro 4, Verse 16, Pre 4, Chorus 8, Verse 16, Pre 4, Chorus 8, Bridge 8, Chorus 8, Outro 8', 3]],
    sketchForms: SONG_SKETCH,
    signature: [
      'Gemeinsamer Ton oben über alle Akkorde gehalten (Rootless Neo-Soul Voicing)',
      'Chromatische Slides im Bass vor Akkordwechseln',
      'Geborgte iv9 vor der Tonika (Backdoor-Kadenz iv9 → bVII13 → Imaj9)',
    ],
    instruments: {
      drums: ['drums', 'drum-machine', 'cabasa'],
      bass: ['bass', 'moog-bass', 'sub808'],
      keys: ['wurlitzer', 'dx-epiano', 'epiano', 'tonewheel-organ', 'piano'],
      lead: ['vox', 'soprano-sax', 'weresax', 'pluck', 'vibraphone'],
      pad: ['juno-pad', 'string-ensemble', 'vox', 'granular-pad'],
    },
    humanize: HUM_LOOSE,
  },
  house: {
    name: 'House', category: 'electronic', description: '4-on-the-floor Club-Groove, Offbeat-Chords und pumpende Basslines',
    beatGenre: 'house', tempo: [120, 128], timeSigs: [['4/4', 9]], swing: [[54, 3], [56, 3], [58, 1.5], [50, 1]],
    modes: [['minor', 3], ['dorian', 3], ['major', 1.5]],
    major: [['ii7 V7 Imaj7', 2], ['Imaj7 vi7 ii7 V7', 1.5], ['IVmaj7 V7 iii7 vi7', 1.5]],
    minor: [['i7 iv7', 4], ['i7 VImaj7 VII', 2], ['i9 iv9', 2], ['i7 III VII iv7', 1.5], ['i7 IV7', 2]],
    forms: EDM_FORMS, sketchForms: EDM_SKETCH,
    signature: [
      'Akkord-Stabs auf den Offbeats mit Filter-Automation über 16 Takte',
      'Vocal-Chop oder Vocoder-Hook',
      'Ride kommt erst ab Takt 17 dazu',
      'Bass synkopiert zwischen den Kicks (Grundton, Quinte, Oktave)',
    ],
    instruments: {
      drums: ['drums', 'drum-machine', 'congas', 'cowbell'],
      bass: ['rolling-bass', 'moog-bass', 'bass', 'fm-synth'],
      keys: ['chord-stab', 'dx-epiano', 'wurlitzer', 'epiano', 'tonewheel-organ'],
      lead: ['pluck', 'vox', 'vocoder-synth', 'prophet-brass', 'rave'],
      pad: ['juno-pad', 'string-machine', 'supersaw'],
      fx: ['vocal-chops', 'crowd-shouts'],
    },
    humanize: HUM_TIGHT,
  },
  'deep-house': {
    name: 'Deep House', category: 'electronic', description: 'Hypnotische m9-Akkorde, warme Sub-Bässe und zurückhaltende Club-Eleganz',
    beatGenre: 'deep-house', tempo: [116, 124], timeSigs: [['4/4', 9]], swing: [[54, 2], [56, 3], [58, 2.5]],
    modes: [['minor', 2], ['dorian', 4]],
    major: [['ii9 V9 Imaj9', 2], ['IVmaj7 iii7', 1.5]],
    minor: [['i9 iv9', 4], ['i7 VImaj7', 2], ['i9 VII III iv7', 1.5], ['i11 iv9', 2]],
    forms: [
      ['Intro 16, Break 16, Build 8, Drop 16, Break 16, Build 8, Drop 32, Outro 16', 2],
      ['Intro 32, Groove 32, Break 16, Groove 32, Outro 32', 2],
    ],
    sketchForms: EDM_SKETCH,
    signature: [
      'Gehaltene m9-Akkorde, deren Tiefpass langsam aufgeht',
      'Rim-Muster als Euklid-Rhythmus E(5,16)',
      'Bass mit langen Noten und einem Slide pro Phrase',
    ],
    instruments: {
      drums: ['drums', 'drum-machine', 'cabasa', 'congas'],
      bass: ['moog-bass', 'bass', 'rolling-bass', 'fm-synth'],
      keys: ['dx-epiano', 'wurlitzer', 'epiano', 'chord-stab', 'tonewheel-organ'],
      lead: ['vox', 'pluck', 'soprano-sax', 'weresax', 'karplus-synth'],
      pad: ['juno-pad', 'granular-pad', 'string-machine', 'vox'],
    },
    humanize: HUM_TIGHT,
  },
  techno: {
    name: 'Techno', category: 'electronic', description: 'Hypnotische Riffs, polyrhythmische Percussion und lange Filter-Bögen',
    beatGenre: 'techno', tempo: [125, 138], timeSigs: [['4/4', 9]], swing: [[50, 3], [54, 2], [58, 1], [62, 0.5]],
    modes: [['minor', 3], ['phrygian', 3], ['dorian', 1.5]],
    major: [['I', 1]], minor: [['i', 4], ['i bII', 2.5], ['i VII', 2], ['i iv', 1.5]],
    forms: [
      ['Intro 32, Groove 32, Break 16, Peak 32, Outro 32', 3],
      ['Intro 16, Groove 32, Groove 32, Break 16, Peak 32, Outro 16', 1.5],
    ],
    sketchForms: [['Intro 8, Groove 8, Break 4, Peak 8', 3]],
    signature: [
      'Ein Synth-Riff, dessen Cutoff und Resonanz sich über 32 Takte entwickeln',
      'Percussion auf Euklid-Rhythmen E(3,8), E(5,16), E(7,16), gegeneinander rotiert',
      'Zwei Hi-Hat-Schichten mit unterschiedlichem Swing',
    ],
    instruments: {
      drums: ['techno-kick', 'drum-machine', 'metal', 'zap-perc', 'electro-tom'],
      bass: ['acid', 'rolling-bass', 'moog-bass', 'reese', 'sub-drone'],
      keys: ['chord-stab', 'rave', 'prophet-brass'],
      lead: ['acid', 'west-coast', 'rave', 'vocoder-synth'],
      pad: ['granular-pad', 'sub-drone', 'string-machine'],
      fx: ['crowd-shouts', 'vocal-chops', 'techno-fx'],
    },
    humanize: HUM_TIGHT,
  },
  hardtechno: {
    name: 'Hardtechno', category: 'electronic', description: 'Rumble-Kicks, industrielle Percussion und rohe Rave-Energie',
    beatGenre: 'hardtechno', tempo: tempoOf('hardtechno'), timeSigs: [['4/4', 9]], swing: SW_STRAIGHT,
    modes: [['phrygian', 3], ['minor', 3]], major: fromProfile('hardtechno', 'major'), minor: [...fromProfile('hardtechno', 'minor'), ['i bII', 2]],
    forms: [['Intro 16, Groove 32, Break 16, Build 8, Peak 32, Outro 16', 3]],
    sketchForms: EDM_SKETCH,
    signature: ['Rumble-Kick mit verzerrtem Nachhall statt Bass', 'Metallische Percussion auf E(5,16)', 'Ein Takt komplett ohne Kick vor dem Peak'],
    instruments: { drums: ['techno-kick', 'drum-machine', 'metal', 'zap-perc'], bass: ['techno-kick', 'reese', 'sub-drone'], keys: ['rave'], lead: ['rave', 'acid'], pad: ['sub-drone', 'string-machine'], fx: ['crowd-shouts', 'vocal-chops'] },
    humanize: HUM_TIGHT,
  },
  synthwave: {
    name: 'Synthwave', category: 'electronic', description: '80er-Analog-Synths, Gated-Snare, Oktav-Bass und sehnsüchtige Arpeggios',
    beatGenre: 'synthwave', tempo: [82, 118], timeSigs: [['4/4', 9]], swing: [[50, 6]],
    modes: [['minor', 4.5], ['major', 1.5], ['phrygian', 0.8], ['dorian', 1]],
    keys: { 9: 3, 4: 3, 6: 3, 0: 3, 2: 1.5, 7: 1.5, 5: 1.5 },
    major: [['I V vi IV', 2], ['bVI bVII I', 1.5], ['I iii vi IV', 1.5]],
    minor: [['i VI III VII', 4], ['i VI VII', 2], ['i bII', 1], ['i iv VI V', 1.5], ['i III VII iv', 1.5]],
    forms: [['Intro 8, Verse 16, Pre 8, Chorus 16, Verse 16, Chorus 16, Break 8, Solo 16, Chorus 16, Outro 8', 3]],
    sketchForms: SONG_SKETCH,
    signature: [
      'Arpeggio in Sechzehnteln mit Ping-Pong-Delay',
      'Gated-Reverb-Snare, Tom-Fill in jeden Chorus',
      'Schluss-Lift bVI bVII I in Dur',
      'Bass in Oktav-Achteln mit Moog- oder Prophet-Klang',
    ],
    instruments: {
      drums: ['drums', 'delta-drums', 'electro-tom'],
      bass: ['moog-bass', 'fm-synth', 'reese', 'bass'],
      keys: ['prophet-brass', 'dx-epiano', 'supersaw', 'string-machine'],
      lead: ['prophet-brass', 'supersaw', 'homecomputer-synth', 'vocoder-synth'],
      pad: ['juno-pad', 'string-machine', 'supersaw'],
    },
    humanize: HUM_TIGHT,
  },
  dnb: {
    name: "Drum'n'Bass", category: 'electronic', description: 'Schnelle Two-Step-Breaks (174 BPM), tiefe Sub/Reese-Bässe und Liquid-Pads',
    beatGenre: 'dnb', tempo: [170, 176], timeSigs: [['4/4', 9]], swing: [[50, 3], [54, 3]],
    modes: [['minor', 4], ['dorian', 1.5], ['phrygian', 1]],
    major: fromProfile('dnb', 'major'), minor: [['i7 VImaj7 iv7 v7', 3], ['i VI', 2], ['i iv', 1.5], ['i VII VI VII', 1.5], ['i9 bVImaj7', 2]],
    forms: [
      ['Intro 32, Drop 32, Breakdown 16, Build 8, Drop 32, Outro 32', 3],
      ['Intro 16, Drop 32, Break 16, Drop 32, Outro 16', 1.5],
    ],
    sketchForms: EDM_SKETCH,
    signature: [
      'Zweite Kick pro Takt wandert um einen Step (Roller)',
      'Halftime-Teil mit Snare nur auf 3',
      'Reese eine Oktave über dem Sub, nur in den Drops',
    ],
    instruments: {
      drums: ['breakbeat', 'drums'],
      bass: ['reese', 'sub808', 'wobble-bass', 'moog-bass'],
      keys: ['dx-epiano', 'epiano', 'piano'],
      lead: ['vox', 'pluck', 'supersaw', 'karplus-synth'],
      pad: ['granular-pad', 'juno-pad', 'string-machine', 'vsco-violins'],
    },
    humanize: HUM_TIGHT,
  },
  idm: {
    name: 'IDM / Experimental', category: 'electronic', description: 'Ungerade Metren, euklidische Polyrhythmik, Granular-Pads und unerwartete Harmonik',
    beatGenre: null, tempo: [85, 145], timeSigs: [['5/4', 3], ['7/8', 3], ['4/4', 2.5], ['3/4', 1.5]], swing: [[50, 3], [56, 2], [62, 1]],
    modes: [['lydian', 3], ['dorian', 2.5], ['melodicMinor', 2], ['phrygian', 1.5], ['minor', 1.5]],
    major: [['Imaj9 IIadd9', 2.5], ['Imaj7 bVImaj7', 2.5], ['Iadd9 iii7 bVImaj7', 2]],
    minor: [['i9 VImaj7 #ivø7', 2], ['i11 bIImaj7', 2.5], ['i9 IVmaj7 bIIImaj7', 2]],
    forms: [
      ['Intro 8, A 16, Shift 8, B 16, Deconstruct 8, Peak 16, Outro 8', 3],
      ['Pulse 8, Evolve 16, Fracture 8, Resolve 16', 2],
    ],
    sketchForms: [['Intro 4, A 8, Shift 8', 3]],
    signature: [
      'Polyrhythmische Percussion mit E(5,16) gegen E(7,16) und Zap-Percussion',
      'Chromatic Mediant-Sprung (z. B. Cm9 → Abmaj9 oder Emaj9) beim Sektionswechsel',
      'Melodie nutzt Augmentierung oder Verschiebung (transform_motif displace)',
    ],
    instruments: {
      drums: ['zap-perc', 'electro-tom', 'metal', 'drum-machine', 'breakbeat'],
      bass: ['sub-drone', 'west-coast', 'moog-bass', 'fm-synth'],
      keys: ['karplus-synth', 'dx-epiano', 'celesta', 'music-box'],
      lead: ['west-coast', 'karplus-synth', 'vocoder-synth', 'glass-harmonica'],
      pad: ['granular-pad', 'sub-drone', 'juno-pad', 'ondes'],
    },
    humanize: HUM_LOOSE,
  },
  ambient: {
    name: 'Ambient', category: 'electronic', description: 'Weite Klangflächen, schwebende Lydisch-Harmonik und langsame Entwicklung',
    beatGenre: null, tempo: [56, 90], timeSigs: [['4/4', 5], ['3/4', 2.5], ['5/4', 1.5]], swing: [[50, 1]],
    modes: [['lydian', 3.5], ['major', 2], ['dorian', 1.5], ['minor', 1.5]],
    major: [['Imaj7 II', 2.5], ['Iadd9 IVmaj7', 2.5], ['Imaj7 vi7', 1.5], ['I', 1.5], ['Imaj9 bVImaj9', 1.5]],
    minor: [['i9 VImaj7', 2.5], ['i III', 1.5], ['i11 bVIIadd9', 2]],
    forms: [['Enter 16, Evolve 32, Peak 16, Leave 16', 3], ['Drone 16, A 32, B 32, A 16, Fade 16', 1.5]],
    sketchForms: [['Enter 8, Evolve 8, Leave 4', 3]],
    signature: [
      'Orgelpunkt auf 1 unter langsam wechselnden Quartal- oder add9-Akkorden',
      'Alle 8–16 Takte eine kleine Änderung (Filter, Verstimmung, ein Ton wandert einen Halbton)',
      'Drei-Ton-Motiv mit langen Pausen und weitem Hall',
    ],
    instruments: {
      drums: [],
      bass: ['sub-drone', 'vsco-cellos', 'cello', 'bass-clarinet'],
      keys: ['piano', 'celesta', 'glass-harmonica', 'harp'],
      lead: ['glass-harmonica', 'music-box', 'handpan', 'shakuhachi', 'duduk', 'ney', 'bansuri'],
      pad: ['granular-pad', 'sub-drone', 'juno-pad', 'mellotron', 'string-ensemble', 'ondes', 'vox'],
    },
    humanize: HUM_LOOSE,
  },
  jazz: {
    name: 'Jazz', category: 'jazz-world-film', description: 'ii-V-I-Kadenzen, Rootless-Voicings, Walking Bass und Swing-Ride',
    beatGenre: null, tempo: [92, 165], timeSigs: [['4/4', 6], ['3/4', 2.5], ['5/4', 1.2]], swing: [[62, 3], [66, 4], [58, 2]],
    modes: [['dorian', 3], ['major', 3], ['melodicMinor', 2], ['mixolydian', 2], ['minor', 1.5]],
    major: [
      ['ii7 V7 Imaj7 vi7', 3.5], ['Imaj7 vi7 ii7 V7', 3], ['iii7 VI7 ii7 V7', 2.5],
      ['Imaj9 IVmaj9 iii7 VI7 ii9 V13', 2], ['ii9 bII9 Imaj9', 2],
    ],
    minor: [
      ['iiø7 V7 i7 i7', 3.5], ['i9 iv9 iiø7 V7', 2.5], ['i7 bVImaj7 iiø7 V7', 2.5], ['i9 bII9 i9', 1.5],
    ],
    forms: [
      ['Intro 4, Head A 8, Head A 8, Bridge B 8, Head A 8, Solo 16, Head A 8, Outro 4', 3],
      ['Intro 4, A 8, B 8, A 8, Outro 4', 2],
    ],
    sketchForms: [['Intro 4, Head 8, Bridge 8', 3]],
    signature: [
      'Rootless-Voicings (3-5-7-9) im Klavier/Vibraphon mit Guide-Tone-Stimmführung',
      'Walking Bass in Vierteln mit chromatischen Annäherungen vor jedem Akkordwechsel',
      'Tritonus-Substitution (bII7 → Imaj7) am Ende der Bridge',
      'Ride-Cymbal mit Swing-Pattern und sparsamen Comping-Stabs',
    ],
    instruments: {
      drums: ['drums'],
      bass: ['contrabass', 'bass'],
      keys: ['piano', 'vibraphone', 'wurlitzer', 'epiano', 'guitar'],
      lead: ['soprano-sax', 'baritone-sax', 'cornet', 'trumpet', 'clarinet', 'bass-clarinet', 'flute'],
      pad: ['string-ensemble', 'mellotron'],
    },
    humanize: HUM_LOOSE,
  },
  bossa: {
    name: 'Bossa Nova / Latin', category: 'jazz-world-film', description: 'Sanfte Clave-Rhythmik, Nylongitarre, Maj9-Farben und warmer Bass',
    beatGenre: null, tempo: [112, 138], timeSigs: [['4/4', 9]], swing: [[50, 5], [54, 2]],
    modes: [['major', 3.5], ['dorian', 2.5], ['minor', 2], ['lydian', 1.5]],
    major: [
      ['Imaj9 II7 ii7 V7', 3.5], ['Imaj7 vi7 ii7 bII7', 3], ['Imaj9 #ivø7 IVmaj7 iii7', 2],
      ['Imaj9 bIII7 ii7 bII7', 2],
    ],
    minor: [['i9 iiø7 V7 i9', 3], ['i9 iv9 bVImaj7 V7', 2.5], ['i7 bVII7 VImaj7 V7', 2]],
    forms: [
      ['Intro 8, A 8, A 8, B 8, A 8, Solo 8, A 8, Outro 8', 3],
      ['Intro 4, Verse 16, Bridge 8, Verse 16, Outro 4', 2],
    ],
    sketchForms: [['Intro 4, A 8, B 8', 3]],
    signature: [
      'Bossa-Clave im Rimshot und synkopierte Gitarren-/Piano-Comping-Figuren',
      'Typischer Bossa-Bass: punktierte Viertel auf 1, dann Achtel auf der Quinte',
      'Chromatisch fallende Zwischendominanten (z. B. II7 → ii7 → bII7 → Imaj7)',
    ],
    instruments: {
      drums: ['drums', 'cabasa', 'congas', 'timbales', 'agogo', 'surdo', 'woodblock'],
      bass: ['contrabass', 'bass', 'marimbula'],
      keys: ['guitar', 'piano', 'epiano', 'vibraphone'],
      lead: ['flute', 'soprano-sax', 'cornet', 'guitar', 'cuica'],
      pad: ['string-ensemble', 'juno-pad'],
    },
    humanize: HUM_LOOSE,
  },
  cinematic: {
    name: 'Cinematic / Filmscore', category: 'jazz-world-film', description: 'Epische Streicher, Chromatic Mediants, Hörner und filmische Dynamik',
    beatGenre: null, tempo: [68, 126], timeSigs: [['4/4', 4], ['3/4', 2.5], ['6/8', 2.5], ['5/4', 1]], swing: [[50, 8]],
    modes: [['minor', 3], ['dorian', 2.5], ['lydian', 2.5], ['harmonicMinor', 1.5], ['major', 1.5]],
    major: [['I V/iii bVI bVII', 2.5], ['Imaj7 IIadd9 IVmaj7 I', 2.5], ['I bVI IV V', 2.5], ['I III VI IV', 2]],
    minor: [['i bVI bIII bVII', 3], ['i bVI iv V', 2.5], ['i VI bII V', 2], ['i bIII bVI iv', 2.5], ['i IV bVI V', 2]],
    forms: [
      ['Intro 8, Theme A 8, Build 8, Climax 16, Calm 8, Finale 16, Outro 8', 3],
      ['Whisper 8, Rise 16, Peak 16, Echo 8', 2],
    ],
    sketchForms: [['Intro 4, Theme 8, Climax 8', 3]],
    signature: [
      'Chromatic Mediant-Wechsel (z. B. Cm → Abm oder C → E) für sofortige filmische Weite',
      'Spiccato-Streicher-Ostinato in Achteln unter langer Horn-/Cello-Melodie',
      'Pauken-Crescendo (Timpani) und Orgelpunkt auf der Dominante vor dem Climax',
      'Solo-Instrument (Duduk, Cello oder Klavier) im intimen Intro, volles Orchester im Finale',
    ],
    instruments: {
      drums: ['timpani', 'taiko', 'drums', 'gong'],
      bass: ['contrabass', 'cello', 'tuba', 'sub-drone', 'bass-clarinet'],
      keys: ['piano', 'felt-piano', 'harp', 'celesta', 'santoor'],
      lead: ['french-horn', 'cello', 'violin', 'duduk', 'oboe', 'baritone-horn', 'flute'],
      pad: ['string-ensemble', 'vsco-cellos', 'vsco-violins', 'crowd-choir-ah', 'granular-pad', 'vox'],
      fx: ['foley-kit'],
    },
    humanize: HUM_LOOSE,
  },
  folk: {
    name: 'Folk / Celtic', category: 'jazz-world-film', description: 'Akustische Saiten, Tin Whistle, Bodhrán, Bordun-Klänge und Tanz-Metren',
    beatGenre: null, tempo: [86, 132], timeSigs: [['6/8', 3.5], ['3/4', 2.5], ['4/4', 3.5]], swing: [[50, 5], [56, 2]],
    modes: [['dorian', 3.5], ['mixolydian', 3], ['major', 2.5], ['minor', 2]],
    major: [['I bVII IV I', 3], ['I IV V I', 2.5], ['I vi IV V', 2], ['I V bVII IV', 2]],
    minor: [['i VII i VII', 3], ['i VII VI VII', 2.5], ['i IV i VII', 2.5], ['i III VII i', 2]],
    forms: [
      ['Intro 4, A 8, A 8, B 8, B 8, A 8, Outro 4', 3],
      ['Intro 4, Verse 8, Chorus 8, Verse 8, Instrumental 8, Chorus 8, Outro 4', 2],
    ],
    sketchForms: [['Intro 4, A 8, B 8', 3]],
    signature: [
      'Bordun/Drone auf Grundton und Quinte (Hurdy-Gurdy, Nyckelharpa oder Cello)',
      '6/8-Jig- oder 3/4-Walzer-Groove mit Bodhrán-Akzenten',
      'Verzierungen/Vorschläge in Tin Whistle, Irish Flute oder Fiddle',
    ],
    instruments: {
      drums: ['bodhran', 'frame-drum', 'tambourine'],
      bass: ['cello', 'contrabass', 'hurdy-gurdy'],
      keys: ['bouzouki', 'strum-guitar', 'guitar', 'harp', 'concertina', 'accordion', 'charango', 'mandolin'],
      lead: ['tin-whistle', 'irish-flute', 'nyckelharpa', 'violin', 'fujara', 'dobro'],
      pad: ['hurdy-gurdy', 'harmonium', 'string-ensemble'],
    },
    humanize: HUM_LOOSE,
  },
  world: {
    name: 'Weltmusik / Oriental', category: 'jazz-world-film', description: 'Traditionelle Klangfarben aus Asien, Nahost, Afrika und den Anden',
    beatGenre: null, tempo: [78, 128], timeSigs: [['4/4', 4], ['7/8', 2.5], ['6/8', 2], ['3/4', 1.5], ['5/4', 1]], swing: [[50, 4], [56, 2]],
    modes: [['phrygianDominant', 3.5], ['phrygian', 2.5], ['dorian', 2], ['harmonicMinor', 2], ['lydian', 1.5]],
    major: [['I bII I bVII', 3], ['I II I V', 2]],
    minor: [['i bII i bVII', 3.5], ['i bII III bII', 2.5], ['i iv bII i', 2.5], ['i VII VI bII', 2]],
    forms: [
      ['Intro 8, Theme 8, Groove 16, Solo 8, Groove 16, Outro 8', 3],
      ['Drone 4, A 8, B 8, A 8, C 8, Outro 4', 2],
    ],
    sketchForms: [['Intro 4, A 8, B 8', 3]],
    signature: [
      'Phrygisch-Dominant (Hijaz) mit markantem Schritt b2 → große Terz',
      'Euklidische Hand-Percussion (Udu, Tabla, Djembe, Frame-Drum) als tragendes Geflecht',
      'Call-and-Response zwischen Blasinstrument (Duduk/Ney/Bansuri) und Zupfinstrument (Oud/Guzheng/Sarod)',
    ],
    instruments: {
      drums: ['udu', 'tabla', 'djembe', 'frame-drum', 'berimbau', 'taiko'],
      bass: ['udu', 'cello', 'marimbula', 'didgeridoo'],
      keys: ['guzheng', 'santoor', 'oud', 'kora', 'mbira', 'charango', 'bouzouki'],
      lead: ['duduk', 'ney', 'bansuri', 'sarod', 'pipa', 'erhu', 'suona', 'shakuhachi'],
      pad: ['harmonium', 'string-ensemble', 'granular-pad'],
    },
    humanize: HUM_LOOSE,
  },
  neoclassical: {
    name: 'Neoklassik', category: 'jazz-world-film', description: 'Intimes Klavier, Kammerstreicher, Kontrapunkt und feine Dynamikbögen',
    beatGenre: null, tempo: [62, 108], timeSigs: [['3/4', 3.5], ['4/4', 4], ['6/8', 2]], swing: [[50, 8]],
    modes: [['minor', 3], ['major', 2.5], ['dorian', 2], ['lydian', 2], ['harmonicMinor', 1.5]],
    major: [['I V/vi vi IV', 2.5], ['I iii vi IV', 2.5], ['Iadd9 V6 vi7 IVmaj7', 2.5], ['I IV ii V', 2]],
    minor: [['i VI III VII', 2.5], ['i iv V i', 2.5], ['i bVI iv iiø7 V', 2.5], ['i v VI III', 2]],
    forms: [
      ['Intro 8, A 8, A2 8, B 8, Climax 8, A3 8, Coda 8', 3],
      ['Prelude 8, Theme 16, Variation 16, Postlude 8', 2],
    ],
    sketchForms: [['Intro 4, A 8, B 8, Coda 4', 3]],
    signature: [
      'Gebrochene Arpeggio-Begleitung (broken) im Klavier oder in der Harfe',
      'Strenge Gegenbewegung zwischen Cello-Basslinie und oberer Melodie',
      'Trugschluss (V → VI) vor der finalen Kadenz, dann Picardy-Terz am Schluss',
    ],
    instruments: {
      drums: [],
      bass: ['cello', 'contrabass', 'bassoon', 'bass-clarinet'],
      keys: ['piano', 'felt-piano', 'headroom-piano', 'harp', 'celesta', 'harpsichord'],
      lead: ['violin', 'viola', 'cello', 'oboe', 'clarinet', 'flute'],
      pad: ['string-ensemble', 'vsco-cellos', 'vsco-violins', 'mellotron'],
    },
    humanize: HUM_LOOSE,
  },
  reggae: {
    name: 'Reggae / Dub', category: 'jazz-world-film', description: 'One-Drop-Groove, Offbeat-Skank, tiefer Dub-Bass und Delay-Throws',
    beatGenre: null, tempo: [68, 92], timeSigs: [['4/4', 9]], swing: [[56, 2], [58, 3], [62, 2]],
    modes: [['minor', 3], ['major', 3], ['dorian', 2], ['mixolydian', 1.5]],
    major: [['I IV V IV', 3], ['I V vi IV', 2], ['I ii', 2.5], ['I vi ii V', 2]],
    minor: [['i iv', 3.5], ['i VII', 3], ['i VI VII i', 2], ['i iv v i', 2]],
    forms: [
      ['Intro 8, Verse 16, Chorus 8, Dub Break 8, Verse 16, Chorus 8, Outro 8', 3],
      ['Intro 4, A 8, B 8, Dub 8, A 8, Outro 4', 2],
    ],
    sketchForms: [['Intro 4, Groove 8, Dub 8', 3]],
    signature: [
      'One-Drop-Drums: Kick und Rimshot gemeinsam auf Schlag 3, Schlag 1 bleibt frei',
      'Offbeat-Skank (Stabs auf den Und-Zählzeiten) in Gitarre, Orgel oder Melodica',
      'Delay-Throw (Echo-Ausbruch) auf der Snare oder Melodica am Ende jeder 4. Phrase',
    ],
    instruments: {
      drums: ['drums', 'timbales', 'bongos', 'cowbell'],
      bass: ['bass', 'sub808', 'marimbula'],
      keys: ['tonewheel-organ', 'piano', 'clavinet', 'electric-guitar'],
      lead: ['melodica', 'trumpet', 'trombone', 'baritone-sax', 'dub-siren'],
      pad: ['tonewheel-organ', 'juno-pad'],
    },
    humanize: HUM_LOOSE,
  },
};

const EXTRA_META: Record<string, { category: BriefGenreCategory; description: string }> = {
  breakbeat: { category: 'electronic', description: 'Gechoppte Breakbeats, knarzige Bässe und roher 90s-Rave-Drive' },
  reggaeton: { category: 'hiphop', description: 'Treibender Dembow-Rhythmus, Latin-Plucks und tiefer Sub-Bass' },
  afrobeats: { category: 'jazz-world-film', description: 'Sonnige Polyrhythmik, Log-Drum-Bass, Kalimba und Gitarren-Licks' },
  hardstyle: { category: 'electronic', description: 'Verzerrte Reverse-Bass-Kicks und euphorische Supersaw-Hymnen' },
  chiptune: { category: 'electronic', description: '8-Bit-Arpeggios, Pulsbreiten-Leads und Retro-Konsolen-Energie' },
  eurodance: { category: 'electronic', description: '90s-Club-Hooks, Oktav-Offbeat-Bass und Piano-Stabs' },
};

for (const g of ['breakbeat', 'reggaeton', 'afrobeats', 'hardstyle', 'chiptune', 'eurodance'] as GenreId[]) {
  const p = GENRE_PROFILES[g];
  CARDS[g] = {
    name: p.name,
    category: EXTRA_META[g].category,
    description: EXTRA_META[g].description,
    beatGenre: g, tempo: tempoOf(g), timeSigs: [['4/4', 9]],
    swing: [[Math.round(50 + p.swing[0] * 25), 2], [Math.round(50 + p.swing[1] * 25), 1]],
    modes: [[p.defaultScale === 'major' ? 'major' : 'minor', 3], [p.defaultScale === 'major' ? 'minor' : 'major', 1], ['dorian', 1]],
    major: fromProfile(g, 'major'), minor: fromProfile(g, 'minor'),
    forms: ['breakbeat', 'hardstyle', 'eurodance'].includes(g) ? EDM_FORMS : g === 'chiptune' ? [['Intro 4, A 16, B 16, A 16, Bridge 8, A 16, Outro 4', 1]] : SONG_FORMS,
    sketchForms: ['breakbeat', 'hardstyle', 'eurodance'].includes(g) ? EDM_SKETCH : SONG_SKETCH,
    signature: {
      breakbeat: ['Gechoppter Break, der im zweiten Drop neu angeordnet wird', 'Bass-Stabs auf den Lücken des Breaks'],
      reggaeton: ['Dembow-Snare auf 1.1.4, 1.2.3, 1.3.4, 1.4.3', 'Ein Takt nur Dembow und Vocal vor dem Chorus'],
      afrobeats: ['Log-Drum-artiger Bass mit Slides', 'Conga- und Shaker-Schichten auf Euklid-Rhythmen', 'Gitarren-Licks in den Lücken der Melodie'],
      hardstyle: ['Reverse-Bass-Kick im Drop', 'Melodischer Break mit Supersaw-Hymne', 'Ein Beat Stille vor dem Drop'],
      chiptune: ['Arpeggio statt Akkordblöcke', 'Pulsbreite wechselt pro Teil', 'Noise-Snare-Roll vor jedem Teil'],
      eurodance: ['Offbeat-Bass in Oktaven', 'Piano-Stabs im Chorus', 'Rave-Stab-Hook'],
    }[g as string] ?? [],
    instruments: {
      breakbeat: { drums: ['breakbeat', 'drums'], bass: ['reese', 'acid', 'moog-bass', 'bass'], keys: ['rave', 'chord-stab', 'dx-epiano'], lead: ['rave', 'vox', 'vocoder-synth'], pad: ['juno-pad', 'string-machine'] },
      reggaeton: { drums: ['drums', 'drum-machine', 'bongos', 'timbales'], bass: ['sub808', 'bass'], keys: ['piano', 'pluck', 'marimba', 'charango'], lead: ['pluck', 'vox', 'guitar'], pad: ['juno-pad', 'string-machine'] },
      afrobeats: { drums: ['drums', 'congas', 'udu', 'agogo', 'cabasa', 'vcsl-percussion'], bass: ['bass', 'sub808', 'marimbula'], keys: ['epiano', 'wurlitzer', 'marimba', 'kalimba', 'mbira'], lead: ['guitar', 'pluck', 'kalimba', 'soprano-sax'], pad: ['juno-pad', 'string-machine'] },
      hardstyle: { drums: ['hardstyle-kick', 'drum-machine'], bass: ['hardstyle-kick', 'reese'], keys: ['supersaw', 'prophet-brass'], lead: ['supersaw'], pad: ['supersaw'], fx: ['crowd-shouts', 'vocal-chops'] },
      chiptune: { drums: ['delta-drums', 'chiptune', 'zap-perc'], bass: ['chiptune', 'square-chip'], keys: ['chiptune', 'wavetable-chip'], lead: ['square-chip', 'chiptune'], pad: ['wavetable-chip'] },
      eurodance: { drums: ['drums', 'drum-machine'], bass: ['moog-bass', 'bass', 'fm-synth'], keys: ['rave', 'piano', 'cp80', 'chord-stab'], lead: ['supersaw', 'prophet-brass', 'rave'], pad: ['juno-pad', 'string-machine'], fx: ['vocal-chops', 'crowd-shouts'] },
    }[g as string] ?? {},
    humanize: HUM_TIGHT,
  };
}

// Grids: one character per 16th in 4/4 (K kick, S snare/clap, H closed hat, OH open hat; x hit, o ghost).
type Style = Pick<GenreCard, 'groove' | 'mix' | 'bass' | 'harmonicRhythms' | 'transitions'>;
const HR_LOOP: W<string> = [['1 Akkord pro Takt (2- bis 4-Takt-Loop)', 3], ['2 Takte pro Akkord (weit, Platz für Melodie)', 2.5]];
const HR_STATIC: W<string> = [['Kein Akkordwechsel: ein Ton oder ein Akkord, Spannung über Filter und Layer', 4], ['2 Takte pro Akkord, zwei Akkorde im Wechsel', 1.5]];
const STYLE: Record<string, Style> = {
  pop: {
    groove: 'K x.......x.x..... S ....x.......x... (Clap oder Snap dazu) H x.x.x.x.x.x.x.x., OH auf der Und von 4 nur im Chorus. Strophe ausgedünnt (Kick, Snap, Shaker), Chorus voll. Akkorde: Strophe whole oder broken, Chorus pump8 oder syncopated, voicing open.',
    mix: 'Lead/Gesang besitzt 2 bis 5 kHz, Keys und Pads dort leicht absenken. Bass per Sidechain an der Kick (2 bis 4 dB, compressor "Sidechain Ducking"). Hochpass auf allem außer Kick und Bass, Pads ab etwa 150 Hz. Gesang: deesser vor compressor "Gesang modern", reverb "Großer Hall Pop" oder "Platte hell" auf Send, delay "Gesang Throw 1/4" auf das letzte Wort. strum-guitar mit eq "Akustikgitarre hell" und compressor "Akustikgitarre"; felt-piano oder headroom-piano mit eq "Klavier warm"; Gruppenchor (crowd-choir-oh/ah) breit hinter dem Refrain. Summe oder Instrument-Bus compressor "Bus Glue". master bright oder loud.',
    bass: [['Achtel-Grundton im Chorus (eighths), lange Grundtöne in der Strophe (root)', 3], ['Synkopierte Pocket zwischen den Kicks (syncopated, avoid_kick)', 2], ['Umkehrungen mit schrittweiser Basslinie (Slash-Chords, melodic)', 1.5], ['Orgelpunkt im Pre-Chorus, volle Wechsel im Chorus (pedal)', 1.5], ['Tresillo 3-3-2 für tanzbaren Pop (tresillo)', 1]],
  },
  rock: {
    groove: 'K x.......x.x..... S ....x.......x... H oder Ride in Achteln x.x.x.x.x.x.x.x., Crash auf großen Teilanfängen, Tom-Fill nur vor dem letzten Chorus. Strophe Hi-Hat, Chorus Ride oder halb offene Hat. Akkorde: Chorus voicing power mit pump8 (gate 0.6 bis 0.8, strum down), Strophe wahlweise gedämpfte Achtel (gm-muted-guitar, pump8 mit gate 0.6), ein Riff mit write_notes, offene Akkorde whole mit strum down oder arp-up als eine Option von mehreren.',
    mix: 'Gitarren hart links und rechts (zwei verschiedene Parts oder gedoppelt), Hochpass etwa 100 Hz, Crunch über gm-overdrive-guitar oder amp "Fender crunch" bzw. "Britisch crunch" auf clean aufgenommenen Gitarren und den DI-Akkord-Samples (power-chords-di, strat-chords-major/-minor: eine Note pro Schlag auf dem Grundton, Palm Mute über leise Velocity); der Bass besitzt 60 bis 200 Hz. Snare Körper bei 200 Hz, Crack bei 5 kHz. Kurzer Raumhall (reverb Kleiner Raum) statt langer Flächen. analyze_mix mit target rock. master loud oder bright.',
    bass: [['Achtel-Puls auf dem Grundton mit der Gitarre, Annäherung vor Wechseln (eighths)', 3.5], ['Root-Locked mit der Kick, Oktave im Chorus (root oder octaves)', 2], ['Melodische Gegenlinie in Solo oder Bridge (melodic)', 1.5]],
  },
  indie: {
    groove: 'Gerade Motorik-Achtel, maschinell: Kick und Snare exakt auf dem Raster, kein Humanize auf den Drums. Strophe: K x...x...x...x... S ....x.......x... H x.x.x.x.x.x.x.x. mit X auf den Vierteln. Chorus: K x...x...x...x.x. S ....x.......x... H 16tel XxXxXxXxXxXxXxXx (Achtel laut, Zwischen-16tel leise). OH auf Step 15 (Und von 4) nur in jedem vierten Takt, der geschlossene Hat-Schlag auf der nächsten 1 würgt sie ab. Garage-Variante (frühe Strokes): K x.......x.x..... S ....x.......x... H Achtel, Kit gedämpft. Fast keine Fills, nie Snare-Rolls, Crash nur auf Chorus- und Vamp-Anfang. Arctic-Monkeys-Variante: lebendiger, Kick synkopiert x..x..x.x......., offene Hats auf den Offbeats im Chorus, ein kurzer Fill am Ende jeder 8-Takt-Phrase. Rhythmusgitarre: expand_chords voicing triad, octave 5 (max_voices 2 oder 3 für Teilakkorde), rhythm "x.x.x.x.x.x.x.x." mit gate 0.6 bis 0.7 und strum down, spread "4t" (knackige Abschlag-Achtel) auf fp-eguitar-clean oder strat-chords-major durch amp "Strokes Rhythmus"; gm-muted-guitar nur für einzelne gedämpfte Stellen, sonst klingt es abgehackt. Keine arp-Rhythmen, kein whole, keine offen geschlagenen Akkorde. Lead-Riff: write_notes Einzeltöne, staccato (1 bis 2 Steps), synkopiert, z. B. x..x.xx..x.x.x.. über zwei Töne im Terzabstand mit Tonwiederholungen; im Chorus hohe, schrittweise Linie.',
    mix: 'Trocken, hell und mittig. Drums schmal in der Mitte, compressor "Drums trocken und dicht", transient Trocken, kein Raumhall; noise-gate "Drums trocken" nur auf Kick und Snare (eigene Spuren), nie auf dem Drum-Bus, sonst schneidet er Crash und offene Hats ab. Rhythmusgitarre pan -1 mit amp "Strokes Rhythmus", Lead pan +1 mit amp "Strokes Lead" und delay Slapback, nie doppeln, kein großer Chorus-Effekt (höchstens chorus "Gitarre dezent"); Gitarren Hochpass 120 bis 150 Hz (eq "Gitarre mittig hell"). Clean aufgenommene Gitarren (fp-eguitar-clean, green-guitar, gm-muted-guitar) und die DI-Akkord-Samples (strat-chords-major/-minor, power-chords-di; eine Note pro Schlag auf dem Grundton, Dur und Moll als zwei Channels auf einer Spur) erst durch den amp schicken; gm-overdrive-guitar braucht ihn nicht. Bass Hochpass etwa 45 Hz, Präsenz um 1 kHz, wenig Sub. Gesang trocken und vorne, früher Strokes-Klang mit amp "Kleiner Verstärker Gesang", später clean. Höchstens reverb Kleiner Raum mit wenig Wet. Arctic-Monkeys-Variante: amp "Britisch chime" oder "Britisch crunch", etwas mehr Raum (reverb Drum Room auf den Drums, Studio auf Send) und hellere Becken. analyze_mix mit target indie. master bright oder loud, nie warm.',
    bass: [
      ['Treibende Grundton-Achtel an der Kick, Durchgangstöne vor Wechseln (eighths), mittlere Lage um G2 bis C3, mit Plektrum', 4],
      ['Beweglicher melodischer Bass in Achteln mit Durchgangstönen und eigenen Gegenmelodien (melodic, Arctic-Monkeys-Stil)', 2],
      ['Achtel-Grundton, nur am Phrasenende eine Oktave oder ein Lauf (eighths, Lauf mit write_notes)', 1.5],
    ],
    harmonicRhythms: [['1 Akkord pro Takt', 4], ['Antizipierter Wechsel: die ganze Band wechselt eine Achtel vor der 1 (Push)', 2], ['2 Akkorde pro Takt im Chorus, 1 pro Takt in der Strophe', 1.5]],
    transitions: {
      big: [
        ['Ein einzelner Snare-Schlag auf der Und von 4 (kein Roll), Crash auf der 1', 3],
        ['Stop-Time: die Band setzt eine Achtel vor dem Teil aus, dann alle zusammen auf der 1', 2.5],
        ['Lead-Pickup: 2 bis 3 Achtel vor dem Taktstrich, Drums laufen durch', 2.5],
        ['1 Takt nur Gitarren, dann alle zusammen', 1.5],
        ['Kurzer Tom-Fill über die letzten 2 Achtel (nur vor dem letzten Chorus)', 1],
      ],
      small: [
        ['Kein Fill: der Teil wechselt nur über die Instrumentierung', 3],
        ['Offene Hat auf der Und von 4, abgewürgt auf der 1', 2.5],
        ['Bass 1 Takt stumm', 1.5],
        ['Delay-Throw auf der letzten Lead-Note', 1],
      ],
    },
  },
  funk: {
    groove: 'Funk: K x..x......x..... S ....x..o.o..x..o (Ghosts etwa ein Drittel so laut) H 16tel x.xxx.xxx.xxx.xx mit Akzent auf den Achteln. Disco: K x...x...x...x... OH ..x...x...x...x., Clap auf 2 und 4. Akkorde: kurze Clavinet/Gitarren-Chops im Raster x..x..x...x.x..., Bläser-Stabs in die Lücken der Melodie.',
    mix: 'Trocken und nah: wenig Hall, Kick und Bass vorne, Clavinet und Gitarre Hochpass 150 Hz, Bläser bei 1 bis 4 kHz. master warm.',
    bass: [['16tel-Funk-Pocket mit Ghost-Notes und Oktav-Pops, harte 1 (funk)', 4], ['Disco-Oktaven in Achteln (octaves)', 2.5], ['Synkopierte Pocket zwischen den Kicks (syncopated)', 1.5]],
    harmonicRhythms: [['Ein-Akkord-Vamp über 4 bis 8 Takte, Durchgangsakkorde nur am Phrasenende', 3], ['2 Takte pro Akkord', 2], ['1 Akkord pro Takt', 1.5]],
  },
  blues: {
    groove: 'Shuffle: Ride oder Hi-Hat in Achteln als Noten mit apply_swing grid 8 auf 66 (oder die Offbeats direkt auf Beat.3.16), Snare auf 2 und 4 leicht spät, Kick auf 1 und 3. Slow Blues in 6/8. Akkorde: Orgel whole, Piano oder Gitarre Shuffle-Achtel. Im 12-Takt-Schema immer 1 Akkord pro Takt.',
    mix: 'Warm und live: wenig Kompression, Raumhall, Orgel breit, Lead (Gitarre, Harp, Sax) vorne. master warm.',
    bass: [['Walking oder Shuffle-Figur Grundton, Terz, Quinte, Sexte (walking)', 3.5], ['Grundton-Achtel im Shuffle (eighths, danach apply_swing grid 8)', 1.5]],
    harmonicRhythms: [['1 Akkord pro Takt im 12-Takt-Schema, Turnaround in Takt 11 und 12', 5], ['Quick Change: IV7 schon in Takt 2, sonst 1 Akkord pro Takt', 1.5]],
  },
  metal: {
    groove: 'K Double-Kick in 16teln oder exakt auf den Riff-Akzenten, S ....x.......x... (Halftime: nur Step 9), China und Crash auf Akzenten. Riff palmmuted in 16teln, Akkorde voicing power, rhythm pump8 oder ein Riff-Raster.',
    mix: 'Gitarren doppeln, hart links/rechts, Hochpass 80 bis 100 Hz, Tiefpass 10 bis 12 kHz. Kick-Klick bei 3 bis 5 kHz, damit sie durch die Gitarren kommt. Bass oben verzerrt, unten sauber. master loud.',
    bass: [['Bass synchron zum Riff in Achteln oder 16teln (eighths)', 3], ['Grundton-Pedal unter dem Riff (pedal)', 2]],
    harmonicRhythms: [['Riff über 2 Takte, Akkordwechsel folgen den Riff-Akzenten', 3], ['1 Akkord pro Takt', 2]],
  },
  trap: {
    groove: 'Halftime: K x.........x..... und in Takt 2 und 4 eine Kick auf der Und von 2 (x.....x...x.....), Snare und Clap geschichtet ........x....... (nur Schlag 3), H Achtel x.x.x.x.x.x.x.x. mit Akzent auf den Schlägen, am Phrasenende eine 16tel-Triolen- oder 32stel-Rolle als Noten (write_notes) in die Snare, OH ..............x. am Phrasenende. Akkorde whole, Melodie kurz und oft wiederholt.',
    mix: '808 ist Kick und Bass zugleich: auf die Tonart gestimmt, lang, nie eine zweite Sub-Quelle. Kurze, knackige Kick darüber oder die 808 startet mit der Kick. Hats und Melodie hell, Pads unter 200 Hz leer. Ad-libs (vocal-chops) und Rufe als One-Shots in Hook-Lücken. master loud.',
    bass: [['808-Glide auf den Kicks, am Phrasenende Slide eine Quarte oder Oktave (808-glide)', 4], ['Sparsame 808 nur auf den Hauptakzenten, dazwischen Stille (808-glide)', 2], ['808 hält den Grundton, nur die Melodie wechselt (pedal)', 1.5]],
    harmonicRhythms: [['2 Takte pro Akkord (4- oder 8-Takt-Loop)', 3], ['1 Akkord pro Takt im 4-Takt-Loop', 2.5], ['Ein-Akkord-Riff, Spannung nur über Melodie und 808', 1.5]],
  },
  lofi: {
    groove: 'K x.....x...x..... S ....x.......x... etwas spät (humanize oder Noten 5 bis 15 ms nach hinten), Ghost-Snares o, H Achtel mit wechselnder Velocity. Achtel-Hats als Noten mit apply_swing grid 8 (56 bis 62), Sechzehntel-Hats über den Projekt-Swing. Akkorde whole oder half, voicing rootless, oberste Stimme fast liegend.',
    mix: 'Tiefpass auf Keys und Drums (Höhen ab etwa 8 bis 10 kHz weg), Wärme statt Lautheit, Kick und Bass weich. tape "Lo-Fi Hip-Hop" oder "Kassette" auf Keys oder Bus, bitcrusher "Lo-Fi Hauch" auf den Drums, felt-piano mit eq "Klavier warm". vinyl-crackle oder tape-hiss als eine lange leise Note C4 über den ganzen Teil (Volume 0.15 bis 0.3). master warm.',
    bass: [['Lange, weiche Grundtöne mit Annäherung auf der letzten Achtel (root)', 3], ['Melodische Linie mit Umkehrungen (melodic)', 2], ['Synkopierte Pocket mit der Kick (syncopated)', 1.5]],
    harmonicRhythms: [...HR_LOOP, ['Antizipierter Wechsel: neuer Akkord eine Achtel vor der 1', 1.5]],
  },
  'boom-bap': {
    groove: 'K x.........x..... oder x......x..x....., S ....x.......x... hart und trocken, H Achtel mit apply_swing grid 8 (56 bis 62), offene Hat auf der Und von 4 im vierten Takt. Akkorde: Sample-artiger 1- oder 2-Takt-Loop, stabs oder whole.',
    mix: 'Kick und Snare vorne und trocken, Bass weich unter der Kick, Keys und Samples Tiefpass etwa 10 kHz und Hochpass 150 Hz, die Mitte bleibt frei für Rap. tape "Boom-Bap Drums" auf den Drums (boom-bap-kit ist schon staubig, dort sparsam), bitcrusher "12 Bit Sampler" auf Keys-Samples, vinyl-crackle als leise lange Note darunter. Crowd-Rufe (crowd-shouts heyGroup) nur auf Hook-Akzenten. master warm.',
    bass: [['Lange Grundtöne mit der Kick, gelegentliche Oktave (root)', 3], ['Synkopierte Pocket zwischen den Kicks (syncopated)', 2], ['Melodische Jazz-Linie im Hook (melodic)', 1.5]],
    harmonicRhythms: [['1 Akkord pro Takt (2-Takt-Loop wie ein Sample)', 3], ['2 Takte pro Akkord', 2], ['Ein Akkord über 4 Takte, Wechsel nur im Hook', 1.5]],
  },
  rnb: {
    groove: 'K x......x..x..... S oder Clap ....x.......x... laid back, Rim-Ghosts o, H 16tel mit Velocity-Wellen oder Triolen-Gefühl, Swing 54 bis 60. Akkorde whole mit antizipierten Wechseln, voicing rootless.',
    mix: 'Gesang/Lead in der Mitte mit Platz bei 1 bis 4 kHz, Keys warm (Tiefpass etwa 12 kHz), Bass rund bei 60 bis 120 Hz, Drums trocken. master warm.',
    bass: [['Grundtöne mit chromatischen Slides vor Akkordwechseln (melodic)', 3], ['Sparsame Synkopen mit der Kick (syncopated)', 2], ['Lange Sub- oder 808-Noten auf den Kicks (808-glide)', 1.5]],
  },
  house: {
    groove: 'K x...x...x...x... Clap ....x.......x... OH ..x...x...x...x., geschlossene 16tel-Hats leise mit Swing 54 bis 56, Shaker durchgehend, Ride erst im zweiten Drop. Akkorde stabs oder ..x..x....x..x.. mit Filter-Automation über 16 Takte.',
    mix: 'Kick besitzt 50 bis 100 Hz, Bass per Sidechain an der Kick (4 bis 8 dB, schnelles Release, compressor "Sidechain Pumpen hart" oder pumper "House-Pumpen"), Akkorde Hochpass 200 Hz, Hall nur auf Send und ebenfalls gesidechaint. Vocal-Shots (vocal-chops) als One-Shots in die Lücken, delay "Ping-Pong 1/8 punktiert". master loud.',
    bass: [['Offbeat-Bass zwischen den Kicks (offbeat, avoid_kick)', 3.5], ['Synkopierte 16tel-Pocket (syncopated, avoid_kick)', 3], ['Oktav-Achtel mit Sidechain (octaves)', 1.5]],
    harmonicRhythms: [...HR_LOOP, ['Ein Akkord über 8 Takte, Bewegung nur durch Filter', 1.5]],
  },
  'deep-house': {
    groove: 'K x...x...x...x..., Clap oder Rim leise auf 2 und 4, Rim zusätzlich als euclid E(5,16), OH ..x...x...x...x., Shaker 16tel mit Swing 56 bis 58. Akkorde m9 oder m11 gehalten (whole) oder lange Stabs x.....x........., Tiefpass öffnet langsam.',
    mix: 'Warm und rund: Sub bei 40 bis 80 Hz mit eigenem Raum, Sidechain sanft (2 bis 4 dB), Keys mit Tiefpass, viel Hall auf Send. master warm.',
    bass: [['Lange Noten mit einem Slide pro Phrase (melodic oder root)', 3], ['Offbeat-Bass zwischen den Kicks (offbeat)', 2], ['Synkopierte Pocket (syncopated, avoid_kick)', 2]],
    harmonicRhythms: [['2 Takte pro Akkord', 3], ['1 Akkord pro Takt (2-Takt-Loop)', 2.5], ['Ein Akkord über 8 Takte', 1.5]],
  },
  techno: {
    groove: 'K x...x...x...x... (lauteste Spur), Clap oder Rim auf 2 und 4 oder sparsam, OH ..x...x...x...x., 16tel-Hats, Percussion euclid E(3,8), E(5,16), E(7,16) gegeneinander rotiert. Ein Riff von 1 bis 2 Takten; alle 8 bis 16 Takte ändert sich nur Filter, Notenlänge oder eine Schicht.',
    mix: 'Kick dominiert, Bass oder Rumble per Sidechain dahinter (compressor "Sidechain Pumpen hart"), alles andere Hochpass ab 150 bis 200 Hz, unter 150 Hz mono. Lange Cutoff-Automation. Crowd-Rufe und Air Horn (crowd-shouts) nur als One-Shots auf Peak-Anfängen, mit delay "Dub-Echo". master loud.',
    bass: [['Rollender Bass auf den 16teln zwischen den Kicks (offbeat oder syncopated, avoid_kick)', 3], ['Rumble: tiefer Drone nur hinter der Kick, per Sidechain (pedal)', 2.5], ['Acid-Linie mit Akzenten und Slides (melodic)', 2]],
    harmonicRhythms: HR_STATIC,
  },
  hardtechno: {
    groove: 'K x...x...x...x... verzerrt mit Rumble-Tail, Clap ....x.......x..., OH ..x...x...x...x., Metal-Percussion als euclid E(5,16). Vor dem Peak ein Takt ohne Kick.',
    mix: 'Kick verzerrt und am lautesten, Rumble per Sidechain (compressor "Sidechain Pumpen hart"), unter 150 Hz mono, Hats hell. Rufe (crowd-shouts) nur als One-Shots. master loud.',
    bass: [['Rumble: Drone hinter der Kick, per Sidechain (pedal)', 3], ['Rollender Bass zwischen den Kicks (offbeat, avoid_kick)', 2.5]],
    harmonicRhythms: HR_STATIC,
  },
  synthwave: {
    groove: 'K x...x...x...x... oder x.......x......., S ....x.......x... mit großem Gated Reverb, H Achtel (im Intro gern ohne Hats), Tom-Fill in jeden Chorus. Arpeggio in 16teln aus Akkordtönen (expand_chords rhythm arp-up), Pads whole mit add9.',
    mix: 'Snare mit großem Hall, der hart abgeschnitten wird. Bass mono, Arp mit Ping-Pong-Delay breit, Pads mit Chorus, Lead vorne. master bright.',
    bass: [['Oktav-Achtel (octaves)', 3.5], ['Treibender Grundton in Achteln (eighths)', 2.5], ['16tel-Puls auf dem Grundton (syncopated)', 1]],
    harmonicRhythms: HR_LOOP,
  },
  dnb: {
    groove: 'Two-Step: K x.........x..... S ....x.......x... Ghosts ..o....o.o....o. etwa ein Drittel so laut, H Achtel oder 16tel, darunter ein Break-Layer mit Hochpass. Halftime-Teil: Snare nur auf Step 9.',
    mix: 'Sub mono unter 100 Hz, Reese oder Mid-Bass getrennt mit Hochpass 150 Hz, Sub per Sidechain an der Kick, Snare mit Körper bei 200 Hz und viel Präsenz. master loud.',
    bass: [['Sub auf den Grundtönen, lange Noten (root)', 3], ['Reese eine Oktave über dem Sub, nur in den Drops (octaves oder melodic)', 2.5], ['Rollende Synkopen zwischen den Kicks (syncopated)', 2]],
    harmonicRhythms: [['2 Takte pro Akkord', 3.5], ['1 Akkord pro Takt', 2]],
  },
  idm: {
    groove: 'Kein festes Backbeat-Raster: Polyrhythmen aus euclid E(5,16) gegen E(7,16), Kick und Snare dürfen wandern, einzelne Ratschen in 32steln als Noten. Taktart des Briefs beachten.',
    mix: 'Detailreich und breit: Percussion weit panoramiert, Kontrast zwischen trockenen Klicks und großen Hallräumen, Sub mono. master clean.',
    bass: [['Drone-Sub, der selten wechselt (pedal)', 2.5], ['Melodische Gegenlinie mit Umkehrungen (melodic)', 2.5], ['Synkopen gegen die Percussion versetzt (syncopated)', 2]],
  },
  ambient: {
    groove: 'Ohne Beat oder höchstens leise Puls-Elemente (Shaker, gedämpfte Kick alle 2 Takte). Bewegung entsteht durch lange Noten, Filter und Lautstärke-Bögen über 8 bis 32 Takte.',
    mix: 'Lange Hallfahnen und Delays auf Sends, wenig Tiefbass, jede Fläche in eigenem Register, nichts Lautes. master clean.',
    bass: [['Orgelpunkt oder Drone auf 1 oder 5 (pedal)', 4], ['Lange Grundtöne, ein Wechsel alle 4 bis 8 Takte (root)', 2]],
    harmonicRhythms: [['4 bis 8 Takte pro Akkord über einem Orgelpunkt', 4], ['2 Takte pro Akkord', 2]],
  },
  jazz: {
    groove: 'Swing: Ride auf allen Vierteln plus Achtel vor 2 und 4, als Noten mit apply_swing grid 8 auf 62 bis 66 (oder direkt auf Beat.3.16). Hi-Hat-Fuß auf 2 und 4, Kick ganz leise, Snare nur Comping-Akzente. Akkorde charleston oder sparsame Stabs, voicing rootless.',
    mix: 'Natürlich und dynamisch: Kontrabass hörbar bei 80 bis 250 Hz, Ride hell aber leise, kurzer Raum, kein Sidechain, wenig Kompression. master clean.',
    bass: [['Walking Bass in Vierteln mit chromatischer Annäherung (walking)', 4.5], ['Two-Feel: Halbe auf 1 und 3 im Head, Walking im Solo (root, dann walking)', 2]],
    harmonicRhythms: [['1 Akkord pro Takt, ii-V gern 2 Akkorde pro Takt', 3.5], ['2 Akkorde pro Takt in Turnarounds (iii VI ii V)', 2]],
  },
  bossa: {
    groove: 'Rimshot (Cross-Stick) x..x..x...x..x.., Shaker oder Hat gerade 16tel, Kick leise x.....x.x.....x. wie der Bass. Kein Swing. Akkorde rhythm bossa, voicing rootless oder open.',
    mix: 'Leise und intim: Nylongitarre oder Piano in der Mitte, Rimshot und Shaker leicht seitlich, Bass weich, kurzer Raum. master clean.',
    bass: [['Bossa-Bass: Grundton punktierte Viertel, dann Quinte (bossa)', 4], ['Two-Feel Grundton und Quinte auf 1 und 3 (root)', 1.5]],
  },
  cinematic: {
    groove: 'Keine Drum-Loops: Pauken-Wirbel und Crescendi, Taiko- oder Hit-Akzente auf Phrasenanfängen, ein Ostinato (Spiccato-Streicher in Achteln oder 16teln) trägt den Puls.',
    mix: 'Großer Hall auf Send (reverb "Halle" oder "Kathedrale"), Panorama nach Orchestersitz (Violinen links, Celli und Bässe rechts), große Dynamik lassen. felt-piano mit eq "Klavier warm" für intime Teile, Gruppenchor (crowd-choir-ah) als Fläche ab etwa 150 Hz, foley-kit als leise Percussion (heartbeat als Puls). master clean.',
    bass: [['Orgelpunkt in Kontrabass, Cello oder Tuba unter wechselnden Akkorden (pedal)', 3], ['Melodische Gegenlinie in Gegenbewegung (melodic)', 2.5], ['Lange Grundtöne (root)', 1.5]],
    harmonicRhythms: [['2 Takte pro Akkord', 3], ['1 Akkord pro Takt über einem Orgelpunkt', 2], ['Asymmetrisch 3+1 Takte', 1]],
  },
  neoclassical: {
    groove: 'Keine Drums. Der Puls kommt aus gebrochenen Akkorden (broken oder arp-up), Rubato über humanize mit 10 bis 20 ms Timing.',
    mix: 'Natürlicher Raum, Klavier breit, Streicher dahinter, kaum Kompression, leise Stellen wirklich leise. master clean.',
    bass: [['Cello-Linie in Gegenbewegung zur Melodie (melodic)', 3], ['Lange Grundtöne mit Umkehrungen (root)', 2], ['Orgelpunkt (pedal)', 1.5]],
  },
  folk: {
    groove: 'Bodhrán oder Rahmentrommel: in 6/8 Akzente auf 1 und 4 (x.....x..... in 12 Steps), in 4/4 Achtel mit Akzent auf 1 und 3. Gitarre oder Bouzouki schlägt durchgehende Achtel (pump8 oder waltz), Bordun auf Grundton und Quinte.',
    mix: 'Akustisch und trocken: Instrumente nebeneinander panoramiert, wenig Hall, Bordun leise darunter. master warm.',
    bass: [['Bordun auf dem Grundton, gern mit Quinte (pedal)', 3], ['Grundton und Quinte im Tanzmetrum (waltz oder root)', 2.5]],
    harmonicRhythms: [['1 Akkord pro Takt über Bordun', 3], ['2 Takte pro Akkord', 2]],
  },
  world: {
    groove: 'Hand-Percussion als Geflecht: tiefe Schläge (Doum) auf 1, hohe (Tek) auf Euklid-Positionen, E(3,8) gegen E(5,16); 7/8 als 2+2+3 gruppieren.',
    mix: 'Percussion breit verteilt, Drone leise in der Mitte, Blasinstrument vorne mit etwas Hall. master warm.',
    bass: [['Drone auf dem Grundton (pedal)', 3.5], ['Grundton auf den tiefen Trommelschlägen (root)', 1.5]],
    harmonicRhythms: [['Ein Akkord oder Drone über 4 bis 8 Takte, die Melodie trägt die Harmonik', 3.5], ['1 Akkord pro Takt', 1.5]],
  },
  reggae: {
    groove: 'One-Drop: Kick und Rimshot zusammen auf Schlag 3 (........x.......), Schlag 1 bleibt leer, Hats in Achteln als Noten mit apply_swing grid 8 (58 bis 62). Skank kurz auf 2 und 4 (expand_chords rhythm skank), Orgel als Bubble in Achteln. Steppers-Variante: Kick auf allen Vierteln.',
    mix: 'Der Bass trägt den Song: laut und tief. Drums trocken, Skank hell und kurz. Dub: Delay- und Hall-Throws auf Snare und Melodica per Send-Automation. master warm.',
    bass: [['Melodische Basslinie mit Pausen, Schlag 1 oft frei oder kurz (melodic)', 3], ['Grundton-Figur, die den Riddim trägt (syncopated)', 2]],
    harmonicRhythms: [['2 Takte pro Akkord (Zwei-Akkord-Vamp)', 3], ['1 Akkord pro Takt', 2.5]],
  },
  reggaeton: {
    groove: 'Dembow: K x...x...x...x..., Snare oder Rim ...x..x....x..x. (Steps 4, 7, 12, 15), H Achtel, Timbales oder Bongos als Fills. Akkorde whole oder Plucks im Tresillo x..x..x.',
    mix: 'Kick und 808 per Sidechain verbunden, Dembow-Snare hell, Gesang vorne, Plucks breit. master loud.',
    bass: [['Tresillo-Bass 3-3-2 (tresillo)', 3.5], ['Lange 808 auf den Kicks (808-glide)', 2]],
    harmonicRhythms: [['1 Akkord pro Takt (4-Akkord-Loop)', 3.5], ['2 Takte pro Akkord', 1.5]],
  },
  afrobeats: {
    groove: 'K x......x..x....., Clap auf 2 und 4 oder nur auf 3, Rim als Clave x.x...x.....x..., Shaker durchgehend 16tel mit Akzent auf den Offbeats, Conga als euclid, Swing 54 bis 58. Gitarren-Licks in den Lücken der Melodie.',
    mix: 'Bass warm und rund, Percussion breit, Gesang vorne, Sidechain sanft. master warm.',
    bass: [['Tresillo-Bass (tresillo)', 3], ['Log-Drum-artiger Bass mit Slides auf Synkopen (melodic)', 2], ['Synkopierte Pocket (syncopated)', 2]],
    harmonicRhythms: [['1 Akkord pro Takt (4-Akkord-Loop)', 3], ['2 Takte pro Akkord', 2]],
  },
  hardstyle: {
    groove: 'K x...x...x...x... (gestimmte Hardstyle-Kick spielt die Grundtöne), Clap ....x.......x..., OH ..x...x...x...x.; im Drop Reverse-Bass auf den Offbeats; Break mit Supersaw-Hymne ohne Kick, ein Beat Stille vor dem Drop.',
    mix: 'Die Kick ist der Bass: laut, verzerrt, einzige Sub-Quelle. Leads Hochpass 200 Hz und per Sidechain an der Kick, großer Hall im Break. master loud.',
    bass: [['Gestimmte Kick als Bass, Reverse-Bass auf den Offbeats (offbeat)', 4]],
    harmonicRhythms: HR_LOOP,
  },
  chiptune: {
    groove: 'Drei Tonkanäle plus Rauschen: Puls-Lead, Begleitung als schnelles Arpeggio statt Akkord (arp-up in 16teln), Bass in Oktaven; Noise-Hats in Achteln, Snare auf 2 und 4.',
    mix: 'Wenige klare Stimmen, keine großen Hallräume, Bass mono, kurze Echos statt Hall. master bright.',
    bass: [['Oktav-Achtel (octaves)', 3], ['Treibender Achtel-Grundton (eighths)', 2]],
  },
  eurodance: {
    groove: 'K x...x...x...x... Clap ....x.......x... OH ..x...x...x...x.; Piano- und Rave-Stabs im Chorus. Akkorde stabs oder pump8.',
    mix: 'Offbeat-Bass per Sidechain an der Kick, Supersaw breit, Lead vorne. master loud.',
    bass: [['Offbeat-Bass in Oktaven (offbeat oder octaves)', 4], ['Achtel-Grundton (eighths)', 1.5]],
  },
  breakbeat: {
    groove: 'K x.........x..... S ....x..o.o..x..o mit Ghosts, H Achtel; den Break im zweiten Drop neu zerschneiden (stutter, Steps umstellen).',
    mix: 'Break mit einem hochpassgefilterten Layer für Schärfe, Bass knarzig in den Lücken, Sub mono. master loud.',
    bass: [['Bass-Stabs in den Lücken des Breaks (syncopated, avoid_kick)', 3], ['Lange Reese-Linie (root)', 2]],
  },
};
for (const [g, st] of Object.entries(STYLE)) if (CARDS[g]) Object.assign(CARDS[g], st);

/** Grids for the meters beyond 4/4 (steps per bar as in the step sequencer). */
const METER_GROOVES: Record<string, string> = {
  '3/4': '3/4 (12 Steps): K x........... S ....x...x... leicht, H x.x.x.x.x.x.; Bass waltz, Akkorde waltz.',
  '6/8': '6/8 (12 Steps, zwei punktierte Viertel): K x........... S ......x..... H x.x.x.x.x.x.; Bass auf Step 1 und 7.',
  '5/4': '5/4 (20 Steps) als 3+2: K x...........x....... S ........x.......x... H Achtel; Akzente auf Schlag 1 und 4.',
  '7/8': '7/8 (14 Steps) als 2+2+3: K x.......x..... S ....x......... H x.x.x.x.x.x.x.; Akzente auf Step 1, 5, 9.',
};

export const BRIEF_GENRES = Object.keys(CARDS);
export const briefGenreName = (g: string) => CARDS[g]?.name ?? g;

export interface BriefGenreInfo {
  id: string;
  name: string;
  category: BriefGenreCategory;
  description: string;
  bpmRange: [number, number];
  beatGenre: GenreId | null;
}

export const BRIEF_GENRE_LIST: BriefGenreInfo[] = BRIEF_GENRES.map((id) => ({
  id,
  name: CARDS[id].name,
  category: CARDS[id].category,
  description: CARDS[id].description,
  bpmRange: CARDS[id].tempo,
  beatGenre: CARDS[id].beatGenre,
}));

/** Free text genre ("Trap", "drum and bass", "neo soul", "jazz", "filmscore") -> card id, or null. */
export function matchGenre(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.toLowerCase().replace(/[^a-z0-9&'äöüß -]/g, '');
  if (CARDS[t]) return t;
  const alias: [RegExp, string][] = [
    [/tech.?rap|tekk/, 'techno'], [/singer.?songwriter/, 'pop'],
    [/drum.?n.?bass|dnb|d&b|jungle|liquid/, 'dnb'], [/deep/, 'deep-house'], [/hard ?techno|industrial/, 'hardtechno'], [/techno/, 'techno'],
    [/house/, 'house'], [/drill|trap/, 'trap'], [/lo.?fi|chillhop|jazz.?hop/, 'lofi'], [/boom.?bap|hip.?hop|deutsch.?rap|\brap\b/, 'boom-bap'],
    [/synth.?wave|outrun|retro|80s/, 'synthwave'], [/r.?n.?b|r&b|neo.?soul/, 'rnb'],
    [/funk|disco|nu.?disco|boogie/, 'funk'], [/blues|soul|gospel/, 'blues'], [/metal|prog|djent/, 'metal'],
    [/jazz|swing|bebop|fusion/, 'jazz'], [/bossa|latin|samba|salsa|cuban/, 'bossa'],
    [/cinematic|film|score|epic|orchester|orchestra|soundtrack/, 'cinematic'],
    [/folk|celtic|irish|keltisch|mittelalter|medieval|country|bluegrass|acoustic/, 'folk'],
    [/world|weltmusik|oriental|arab|indian|indisch|asian|asiatisch|balkans?|andean/, 'world'],
    [/neo.?class|klassik|classical|kammer|piano solo|chamber/, 'neoclassical'],
    [/reggae|dub|ska|dancehall/, 'reggae'],
    [/idm|experimental|glitch|electronica|ambient ?techno/, 'idm'],
    [/ambient|drone|meditat/, 'ambient'],
    [/indie|(?<!uk )garage|post.?punk|new.?wave|strokes|arctic monkeys|libertines|interpol/, 'indie'], [/rock|punk|grunge/, 'rock'], [/pop/, 'pop'], [/break/, 'breakbeat'], [/reggaeton|dembow/, 'reggaeton'], [/afro|amapiano/, 'afrobeats'],
    [/hardstyle/, 'hardstyle'], [/chip|8.?bit/, 'chiptune'], [/euro|trance|rave/, 'eurodance'],
  ];
  for (const [re, id] of alias) if (re.test(t)) return id;
  return referenceStyle(t)?.genre ?? null;
}

/** Hard facts of a reference song, checked against locks. key is a pitch class name like "Eb". */
interface ReferenceFacts { tempo?: [number, number]; key?: string; mode?: BriefMode; modes?: BriefMode[] }
interface ReferenceSong extends ReferenceFacts { re: RegExp; label: string; progressions?: SongBrief['progressions'] }
type SectionProgs = { verse: W<string>; chorus: W<string>; bridge: W<string> };
interface ReferenceStyle extends ReferenceFacts {
  re: RegExp;
  genre: string;
  label?: string;
  fingerprint?: string;
  /** What each part plays per section and in which register. */
  parts?: string;
  /** Song-specific facts that override the artist's. */
  songs?: ReferenceSong[];
  // Everything below replaces the genre card's pool while the reference matches the brief's genre.
  /** Per mode family (major also covers mixolydian and lydian; minor covers dorian, phrygian, harmonic minor). */
  progressions?: { major?: SectionProgs; minor?: SectionProgs };
  forms?: W<string>;
  sketchForms?: W<string>;
  groove?: string;
  swing?: W<number>;
  instruments?: Partial<Record<Role, string[]>>;
  bass?: W<string>;
  signature?: string[];
  /** The reference's music has vocals: lyrics with melody by default. rap = rapped verses, sung or chanted hooks. */
  vocals?: 'sung' | 'rap';
  lyrics?: { topics: W<string>; settings: W<string>; tones: W<string> };
}
const REFERENCES: ReferenceStyle[] = [
  {
    re: /strokes|casablancas|adults are talking|last nite|reptilia/, genre: 'indie', label: 'The Strokes', tempo: [120, 170], modes: ['major', 'mixolydian', 'minor'],
    songs: [{ re: /adults are talking/, label: 'The Adults Are Talking', key: 'F', mode: 'major', tempo: [160, 170], progressions: { verse: 'I vi I vi I vi V V', chorus: 'ii V I IV', bridge: 'ii7 V7 I IV7 vii°' } }],
    vocals: 'sung',
    progressions: {
      major: {
        verse: [['I vi I vi I vi V V', 3], ['I IV V', 2], ['I iii IV IV', 1.5], ['vi IV I V', 1.5]],
        chorus: [['ii V I IV', 3], ['IV V I vi', 2], ['I bVII IV', 1.5]],
        bridge: [['ii7 V7 I IV7 vii°', 2.5], ['vi IV I V', 1.5], ['IV V iii vi', 1.5]],
      },
      minor: {
        verse: [['i bVI bIII bVII', 3], ['i iv bVII bIII', 1.5]],
        chorus: [['bVI bVII i i', 2.5], ['i bVII bVI V', 2]],
        bridge: [['iv bVII bIII bVI', 2], ['bVI bIII bVII V', 1.5]],
      },
    },
    forms: [
      ['Intro 8, Verse 16, Chorus 16, Verse 16, Chorus 16, Bridge 8, Solo 8, Chorus 16, Hook-Vamp 24', 3],
      ['Intro 4, Verse 16, Pre 8, Chorus 16, Verse 16, Pre 8, Chorus 16, Solo 16, Chorus 16, Outro 8', 2],
    ],
    groove: 'Gerade Motorik-Achtel, maschinell: Kick und Snare exakt auf dem Raster, kein Humanize auf den Drums. Strophe: K x...x...x...x... S ....x.......x... H x.x.x.x.x.x.x.x. mit X auf den Vierteln. Chorus: K x...x...x...x.x. S ....x.......x... H 16tel XxXxXxXxXxXxXxXx (Achtel laut, Zwischen-16tel leise). OH auf Step 15 nur in jedem vierten Takt, der geschlossene Hat-Schlag auf der nächsten 1 würgt sie ab. Garage-Variante (frühe Strokes): K x.......x.x..... S ....x.......x... H Achtel, Kit gedämpft. Fast keine Fills, nie Snare-Rolls, Crash nur auf Chorus- und Vamp-Anfang. Rhythmusgitarre: expand_chords voicing triad, octave 5 (max_voices 2 oder 3), rhythm "x.x.x.x.x.x.x.x." mit gate 0.6 bis 0.7, strum down, spread "4t" auf fp-eguitar-clean durch amp "Strokes Rhythmus" (offen angeschlagene Achtel mit Crunch, kein Palm Mute; gm-muted-guitar nur für einzelne gedämpfte Takte). Keine arp-Rhythmen, kein whole. Lead-Riff: write_notes Einzeltöne, synkopiert, z. B. x..x.xx..x.x.x.. über zwei Töne im Terzabstand mit Tonwiederholungen; jede Note klingt bis zur nächsten (Länge gleich Abstand), Velocity entlang der Phrase variieren; im Chorus hohe, schrittweise Linie.',
    instruments: {
      drums: ['drs-drums', 'gm-drums', 'unruly-drums'],
      bass: ['babyblue-bass', 'fp-electric-bass'],
      keys: ['fp-eguitar-clean', 'strat-chords-major', 'green-guitar', 'gm-muted-guitar'],
      lead: ['green-guitar', 'fp-eguitar-clean', 'gm-overdrive-guitar'],
    },
    lyrics: {
      topics: [['gelangweilt cool in einer Stadt voller Möglichkeiten', 1], ['eine Beziehung, die man mit Ironie auf Abstand hält', 1], ['Leute, die nur reden und nie etwas tun', 1], ['zu spät zu allem und trotzdem lässig', 1], ['jemand will erwachsen wirken und scheitert charmant', 0.8]],
      settings: [['Bar mit zu lauter Jukebox', 1], ['Hinterhof eines Clubs', 1], ['U-Bahn-Treppe', 1], ['Dachparty in der Innenstadt', 1], ['Plattenladen am Samstag', 0.8]],
      tones: [['cool und distanziert', 1.5], ['lakonisch', 1.2], ['ironisch, mit Augenzwinkern', 1]],
    },
    parts: 'Strophe: Lead synkopierte Achtel-Linie G3 bis Bb3 mit Tonwiederholungen und Terzpendeln, jede Note klingt bis zur nächsten, Rhythmus gedämpfte Abschlag-Achtel auf hohen Teilakkorden (ab C4), Bass Plektrum-Achtel G2 bis C3, Hats Achtel, Gesang tief. Chorus: Lead hohe glockige Linie (C5 bis F5) statt des Riffs, Rhythmus lauter und offener, Hats 16tel, Gesang Falsett. Bridge: Akkorde halbtaktig, Lead pausiert. Solo: komponierte Melodie wie eine zweite Gesangsstimme. Coda: Chorus-Loop, Lead variiert die Chorus-Linie, Schluss mit einem gemeinsamen Schlag auf der Eins.',
    fingerprint: 'Gerade Motorik-Achtel, 120 bis 170 BPM (The Adults Are Talking etwa 165 BPM, F-Dur: Strophe F Dm F Dm F Dm C C, Chorus Gm C F Bb, Bridge Gm7 C7 F Bb7 E°, lange Coda auf der Chorus-Folge). Drums wie eine Maschine: Kick auf allen Vierteln, Achtel-Hats, im Chorus 16tel-Hats, offene Hat alle vier Takte, fast keine Fills, trocken und kurz. Bass Grundton-Achtel an der Kick mit Durchgangstönen (F E D), Plektrum, Lage G2 bis C3 (babyblue-bass). Zwei Gitarren hart links und rechts, nie gedoppelt: Rhythmus knackige Abschlag-Achtel auf hohen Teilakkorden, Lead synkopiertes Riff um G3 bis Bb3, dessen Noten bis zur nächsten klingen, im Chorus hohe glockige Linie. Leichter Crunch, wenig Hall, Slapback auf dem Lead. Gesang Strophe tief (D3 bis Bb3), Chorus Falsett (D4 bis A4). Mix trocken, hell, mittig, wenig Tiefbass, laut.',
  },
  {
    re: /arctic monkeys|alex turner|fluorescent adolescent|brianstorm|mardy bum/, genre: 'indie', label: 'Arctic Monkeys', modes: ['major', 'mixolydian', 'minor'],
    songs: [{ re: /fluorescent adolescent/, label: 'Fluorescent Adolescent', mode: 'major', tempo: [108, 116] }],
    vocals: 'sung',
    progressions: {
      major: {
        verse: [['I IV I V', 2], ['I iii vi IV', 2], ['I bVII IV I', 1.5], ['vi IV I V', 1.5]],
        chorus: [['IV V I vi', 2.5], ['IV I V vi', 2], ['vi IV I V', 1.5]],
        bridge: [['ii IV V V', 2], ['vi V IV V', 1.5], ['iii vi IV V', 1.5]],
      },
      minor: {
        verse: [['i bVII bVI bVII', 2.5], ['i iv bVII bIII', 2]],
        chorus: [['bVI bVII i i', 2.5], ['bIII bVII iv bVI', 1.5]],
        bridge: [['iv iv bVI V', 2], ['bVI bIII bVII V', 1.5]],
      },
    },
    forms: [
      ['Intro 8, Verse 16, Chorus 16, Verse 16, Chorus 16, Bridge 8, Chorus 16, Outro 8', 3],
      ['Intro 4, Verse 16, Pre 8, Chorus 8, Verse 16, Pre 8, Chorus 8, Bridge 16, Chorus 16, Outro 4', 2],
    ],
    groove: 'Lebendiger als die Strokes, aber auf dem Raster: K x..x..x.x....... (synkopiert) S ....x.......x... H Achtel in der Strophe, im Chorus offene Hats auf den Offbeats (..x...x...x...x.) und Crash auf jedem Phrasenanfang, ein kurzer Fill am Ende jeder 8-Takt-Phrase. Rhythmusgitarre in der Strophe kurze gedämpfte Achtel oder nur Zählzeiten, im Chorus offen geschlagene, ausklingende Akkorde (strum down, gate 0.8). Lead: durchgehendes Einzelton-Riff in den Gesangslücken (write_notes, Achtel mit Pausen), im Chorus die Hook eine Oktave höher.',
    instruments: {
      drums: ['drs-drums', 'big-rusty-drums', 'unruly-drums', 'gm-drums'],
      bass: ['babyblue-bass', 'fp-electric-bass'],
      keys: ['strat-chords-major', 'fp-eguitar-clean', 'gm-muted-guitar', 'green-guitar'],
      lead: ['green-guitar', 'fp-eguitar-clean', 'gm-overdrive-guitar'],
    },
    lyrics: {
      topics: [['eine scharf beobachtete Szene in der Kleinstadt', 1], ['ein Flirt, der an der eigenen Unsicherheit scheitert', 1], ['Türsteher, Taxifahrer und andere Figuren eines Wochenendes', 1], ['eine verflossene Liebe als Kurzgeschichte mit Pointe', 1], ['jemand gibt an und wird vor allen entlarvt', 0.8]],
      settings: [['Taxischlange vor dem Club', 1], ['Pub in einer Kleinstadt', 1], ['Indie-Disco am Freitag', 1], ['Bahnhofsvorplatz am Samstag', 1], ['Hinterzimmer eines Billardcafés', 0.8]],
      tones: [['witzig und genau', 1.5], ['ironisch, mit Augenzwinkern', 1.2], ['nüchtern und genau', 1]],
    },
    parts: 'Strophe: Lead spielt ein durchgehendes, verzahntes Einzelton-Riff (E3 bis E4) in den Lücken des Gesangs, Rhythmusgitarre gedämpft und sparsamer (kurze Achtel oder nur Zählzeiten), Bass melodisch mit Durchgangstönen (A1 bis D3), geschlossene Hats; die Strophe ist hörbar dünner als der Chorus. Chorus: Rhythmusgitarre offen geschlagene, ausklingende Akkorde, Lead spielt die Hook eine Oktave höher (bis A4), offene Hats und Crash, Backing Vocals. Bridge: halbe Kraft, ein Instrument fällt weg. Outro: braucht ein Ende (Schlussakkord mit Crash und Stille oder Ausblenden).',
    fingerprint: 'Frühe Phase (2006/07): zügig und treibend, etwa 108 bis 170 BPM (Fluorescent Adolescent etwa 112), meist Dur. Zwei verzahnte Gitarren clean bis leicht angezerrt: klingelnde Akkorde in Achteln und melodische Einzelton-Linien als Hook; beweglicher, melodischer Bass mit Durchgangstönen; Drums lebendig mit mehr Fills, offenen Hats und Crashes als bei den Strokes. Gesang erzählend und britisch mit dichtem Text, Backing Vocals im Chorus. Mix heller und etwas räumiger als bei den Strokes. Spätere Phase (AM, 2013): langsamer, etwa 80 bis 100 BPM, schwerer Groove, Fuzz-Riffs, Falsett-Backings.',
  },
  {
    re: /\bberq\b|rote flaggen/, genre: 'pop', label: 'BERQ', tempo: [68, 104], modes: ['minor', 'dorian', 'harmonicMinor'],
    vocals: 'sung',
    progressions: {
      minor: {
        verse: [['i bVI bIII bVII', 3], ['i i bVI bVI', 2], ['i v bVI iv', 1.5]],
        chorus: [['bVI bVII i i', 3], ['iv bVI i bVII', 2], ['bVI bIII bVII i', 2]],
        bridge: [['iv iv bVI bVII', 2], ['bVI bVI bVII bVII', 1.5], ['iv i bVII bVI', 1.5]],
      },
      major: {
        verse: [['vi IV I V', 2], ['I iii vi IV', 1.5]],
        chorus: [['IV V vi vi', 2], ['IV I V vi', 1.5]],
        bridge: [['ii IV vi V', 1.5]],
      },
    },
    forms: [
      ['Intro 4, Verse 16, Chorus 8, Verse 16, Chorus 8, Bridge 8, Chorus 16, Outro 4', 3],
      ['Intro 4, Verse 8, Pre 4, Chorus 8, Verse 8, Pre 4, Chorus 8, Bridge 8, Chorus 16, Outro 4', 2],
    ],
    groove: 'Kein Pop-Backbeat. Strophe: kein Beat oder nur ein Herzschlag (foley-kit heartbeat oder kit-808 kickLong) auf Step 1 und 4 (x..x............), keine Hats. Refrain halftime: K x.........x..... oder Herzschlag x..x......x....., Snare oder Clap nur auf Schlag 3 (........x.......) mit Crash geschichtet, große Toms (big-rusty-drums tomLow, tomMid) als Fills in den letzten 2 Schlägen, orchestrale Schläge (timpani oder taiko nagado-don) auf den Teilanfängen. Foley (foley-kit paper, page, thud) statt Hi-Hats, sparsam. Klavier whole oder broken, Streicher gehalten und wachsend.',
    instruments: {
      drums: ['big-rusty-drums', 'kit-808', 'drs-drums'],
      bass: ['sub808'],
      keys: ['felt-piano', 'headroom-piano', 'salamander-piano'],
      pad: ['vsco-cellos', 'vsco-violins', 'crowd-choir-ah', 'crowd-choir-oh'],
      lead: ['vsco-violins', 'vsco-cellos', 'felt-piano'],
      fx: ['foley-kit', 'tape-hiss'],
    },
    bass: [['Strophe ohne Bass, im Refrain lange Sub-Noten auf den Grundtönen (root)', 3], ['Orgelpunkt auf dem Grundton unter dem Klavier, im Refrain Wechsel mit den Akkorden (pedal, dann root)', 1.5]],
    signature: [
      'Strophe fast nur Klavier und Stimme, letzter Refrain voll und laut',
      'Ein Takt Stille oder nur Hall vor dem letzten Refrain',
      'Streicher wachsen über den Refrain (Celli zuerst, Violinen im letzten Refrain)',
      'Outro zurück zu Klavier allein, der letzte Akkord klingt aus',
    ],
    lyrics: {
      topics: [['ein Geständnis, das man nie laut gesagt hat', 1.2], ['jemanden lieben, der einem nicht guttut, und die Warnzeichen übersehen', 1.2], ['Selbstzweifel, die sich als Stärke tarnen', 1], ['endlich um Hilfe bitten', 1], ['eine Freundschaft, die am Schweigen zerbricht', 1]],
      settings: [['Auto auf einem leeren Parkplatz', 1], ['Badezimmerspiegel vor einer Feier', 1], ['Bahnsteig nach dem letzten Treffen', 1], ['Kinderzimmer bei den Eltern', 1], ['Krankenhausflur', 0.7]],
      tones: [['verletzlich', 1.5], ['ehrlich, bis es weh tut', 1.2], ['zärtlich', 1]],
    },
    parts: 'Strophe: nur Klavier (C3 bis C5) und Stimme, Sub fast aus. Refrain: Streicher wachsen (Celli C2 bis C3, Violinen bis C6), Sub auf den Grundtönen, Crash auf der Snare, Chorfläche. Letzter Refrain voll und laut. Outro: zurück zu Klavier allein, der letzte Akkord klingt aus.',
    fingerprint: 'Deutscher Off-Pop (Werte ungefähr): emotionale Balladen bis Midtempo, etwa 68 bis 104 BPM, meist Moll, organisch und synthetisch verschwimmen. Intimes Klavier (felt-piano oder headroom-piano) trägt die Strophe, Orchesterstreicher (vsco-violins, vsco-cellos) wachsen zum Refrain, Chorflächen als Kleber (crowd-choir-ah, crowd-choir-oh). Drums sparsam: Kick wie ein Herzschlag (kit-808 kickLong oder foley-kit heartbeat), dröhnender Sub (sub808) auf den Grundtönen, im Refrain Crash auf die Snare geschichtet, Foley-Percussion (foley-kit paper, page, thud) statt Hi-Hats, Feldaufnahmen als Textur (tape-hiss oder vinyl-crackle leise). Extreme Dynamik vom Flüstern bis zum Schrei: Strophe fast nur Klavier und Stimme, letzter Refrain voll. Gesang nah und gehaucht, im Höhepunkt gepresst bis geschrien. Mix mit großem Hall (reverb "Gesang Platte" und "Halle" auf Sends), delay "Gesang Throw 1/4" auf Zeilenenden, Sub mono, viel Luft zwischen den Elementen.',
  },
  {
    re: /levin liam|mann vom fach/, genre: 'pop', label: 'Levin Liam', tempo: [78, 100], modes: ['major', 'minor', 'dorian'],
    vocals: 'sung',
    progressions: {
      major: {
        verse: [['I iii vi IV', 2.5], ['Imaj7 IVmaj7', 2], ['vi IV I V', 2], ['I V vi IV', 1.5]],
        chorus: [['IV V iii vi', 2.5], ['IV I V vi', 2], ['I V vi IV', 1.5]],
        bridge: [['ii IV vi V', 2], ['IVmaj7 V iii vi', 1.5]],
      },
      minor: {
        verse: [['i bVI bIII bVII', 2.5], ['i iv bVI bVII', 2]],
        chorus: [['bVI bVII i i', 2.5], ['bVI bIII bVII i', 2]],
        bridge: [['iv bVI bVII bVII', 2]],
      },
    },
    forms: [
      ['Intro 4, Verse 16, Chorus 8, Verse 16, Chorus 8, Bridge 8, Chorus 8, Outro 4', 3],
      ['Intro 4, Verse 8, Pre 4, Chorus 8, Verse 8, Pre 4, Chorus 8, Bridge 8, Chorus 8, Outro 4', 2],
    ],
    swing: [[52, 2], [54, 3], [56, 1]],
    groove: 'Organischer Indie-Pop-Beat, kein Jazz-Swing: K x.......x..x.... oder x......x..x....., Fingerschnipsen (body-percussion bodySnap) oder Rim auf 2 und 4 statt Clap, Shaker (vcsl-percussion shaker) in Achteln, leise Ghost-Snares, Swing 52 bis 56 nur auf Hats und Shaker. Strophe: Kick, Snaps, Gitarre. Refrain: volle Drums (drs-drums Snare auf 2 und 4), offene Hat auf der Und von 4. Gitarre: kleine Arpeggios oder Licks (expand_chords rhythm arp-up nur in der Strophe), Akustikgitarre im Refrain in Achteln geschlagen. Keine Lo-fi-Septakkord-Loops.',
    instruments: {
      drums: ['drs-drums', 'boom-bap-kit', 'body-percussion'],
      bass: ['fp-electric-bass', 'babyblue-bass', 'sub808'],
      keys: ['green-guitar', 'strum-guitar', 'felt-piano', 'fp-eguitar-clean'],
      pad: ['poly-pad', 'juno-pad'],
      lead: ['fp-eguitar-clean', 'green-guitar', 'felt-piano'],
      fx: ['tape-hiss', 'vinyl-crackle'],
    },
    bass: [['Runder E-Bass auf den Grundtönen mit Durchgangstönen, Strophe sparsam, Refrain Achtel (root, dann eighths)', 3], ['Melodische Linie mit Umkehrungen (melodic)', 2]],
    signature: [
      'Strophe sparsam mit Lücken für Ad-libs, Refrain öffnet mit Fläche und vollen Drums',
      'Clean-Gitarren-Lick als Antwort am Ende jeder Gesangszeile',
      'Outro: Gitarre allein mit dem letzten Akkord',
    ],
    lyrics: {
      topics: [['zwischen Erwachsenwerden und Nicht-Wollen', 1.2], ['eine Liebe, die man nicht richtig festhalten kann', 1.2], ['Selbstzweifel, nach außen gut versteckt', 1], ['alte Freunde, die andere Wege gehen', 1], ['sich verlieben, obwohl der Zeitpunkt nicht passt', 1]],
      settings: [['Fahrradtour über Feldwege', 1], ['Elbstrand am Sonntag', 1], ['Balkon im dritten Stock', 1], ['Kinderzimmer bei den Eltern', 1], ['Konzert in einem kleinen Club', 0.8]],
      tones: [['sanft melancholisch', 1.5], ['ehrlich', 1.2], ['zärtlich', 1]],
    },
    parts: 'Strophe: Clean-Gitarre und Klavier sparsam (C3 bis C5), Drums leise, halb gesungen oder Sprechgesang tief. Refrain: Fläche und volle Drums, Gesang hoch und weich. Outro: Gitarre allein mit dem letzten Akkord.',
    fingerprint: 'Hamburger Indie-Pop mit Rap-Einschlag, selbst produziert und organisch (Werte ungefähr): etwa 78 bis 100 BPM, nur leichter Swing (52 bis 56), Dur oder Moll mit Pop-Folgen, Septakkorde höchstens als Farbe, kein Jazz-Lo-fi. Clean E-Gitarre mit Chorus als Arpeggio oder kleine Licks (green-guitar mit amp "Fender clean" und chorus "Gitarre dezent"), Akustikgitarre geschlagen (strum-guitar, eine Note pro Schlag auf dem Grundton), weiches Klavier (felt-piano), organische Drums (drs-drums oder boom-bap-kit mit tape "Kassette"), Fingerschnipsen (body-percussion bodySnap) statt Clap, runder E-Bass (fp-electric-bass) oder Sub (sub808), warme Fläche (poly-pad), tape-hiss leise nur in Strophe und Outro. Songs wie "Mann vom Fach": Strophe halb gesungen oder gesprochen, Refrain gesungen mit hoher, weicher Stimme, Arrangement sparsam mit Lücken für Ad-libs. Mix warm, Höhen weich, Stimme nah und trocken mit etwas Platte. master warm.',
  },
  {
    re: /\bpa ?69\b/, genre: 'techno', label: 'PA69', tempo: [130, 150], modes: ['minor', 'phrygian'],
    vocals: 'rap',
    progressions: {
      minor: {
        verse: [['i', 3], ['i bII', 2], ['i iv', 1.5]],
        chorus: [['i bVI bVII i', 2.5], ['i iv bVI bVII', 2], ['i bII i bVII', 1.5]],
        bridge: [['bVI bVII', 2], ['iv', 1.5], ['i', 1]],
      },
    },
    forms: [
      ['Intro 8, Hook 16, Verse 16, Hook 16, Verse 16, Break 4, Hook 16, Outro 8', 3],
      ['Intro 4, Verse 16, Hook 16, Verse 16, Hook 16, Break 8, Hook 16, Outro 8', 2.5],
      ['Intro 8, Verse 16, Hook 8, Verse 16, Hook 8, Bridge 8, Verse 8, Hook 16, Outro 8', 1.5],
    ],
    sketchForms: [['Intro 4, Hook 8, Verse 16, Hook 8', 3]],
    swing: [[50, 4], [54, 1]],
    groove: 'K x...x...x...x... (lauteste Spur), Clap ....x.......x..., OH ..x...x...x...x., 16tel-Hats leise. Verse: Kick, Clap, Hats, Acid gefiltert, Platz für Rap (nichts Dichtes zwischen 1 und 4 kHz, keine Stabs). Hook: Rave-Stabs auf den Vierteln oder ..x...x...x...x., verzerrte 808 auf den Grundtönen nur im Hook, Gang-Rufe auf der 1. Break 4 bis 8 Takte ohne Kick, Riser endet genau auf der 1 des Hooks. Acid und 808 nie gleichzeitig im selben Register: im Hook liegt die Acid eine Oktave höher (C3 bis C4) oder pausiert.',
    instruments: {
      drums: ['kit-909', 'techno-kick'],
      bass: ['acid', 'sub808'],
      keys: ['rave', 'chord-stab'],
      lead: ['acid', 'rave', 'dub-siren'],
      pad: ['sub-drone', 'string-machine'],
      fx: ['crowd-shouts', 'techno-fx', 'vocal-chops'],
    },
    bass: [['Acid-Linie mit Akzenten und Slides in Verse und Intro (melodic), im Hook verzerrte 808 auf den Grundtönen und die Acid eine Oktave höher', 3], ['Rollender Bass zwischen den Kicks (offbeat, avoid_kick), im Hook 808 darunter', 2]],
    signature: [
      'Hook als Sprechchor mit Gang-Rufen, alle Stimmen gemeinsam',
      'Break nur 4 bis 8 Takte: ohne Kick, Riser und Sirene, dann sofort der Hook',
      'Drei Stimmen wechseln sich im Verse alle 4 oder 8 Takte ab',
      'Ein absurder Ad-lib oder Ruf als wiederkehrender Gag',
    ],
    lyrics: {
      topics: [['eine Party, die völlig aus dem Ruder läuft', 1.2], ['eine absurde Mutprobe unter Freunden', 1], ['Größenwahn auf der Tanzfläche, mit Augenzwinkern', 1.2], ['eine Hymne auf etwas völlig Banales', 1], ['Montag danach und die Lücken vom Wochenende', 1]],
      settings: [['Rave in einer alten Lagerhalle', 1], ['Dorfdisco mit Nebelmaschine', 1], ['Partybus auf dem Weg zum Festival', 1], ['Afterhour in einer Gartenlaube', 1], ['Schlange vor dem Club', 0.8]],
      tones: [['albern', 1.5], ['großspurig, mit Augenzwinkern', 1.5], ['euphorisch', 1]],
    },
    parts: 'Intro (4 bis 8 Takte): Kick und gefilterte Acid-Linie (C2 bis C3). Verse: Rap über Kick, Clap und Hats, Acid gefiltert, keine Stabs. Break (4 bis 8 Takte): ohne Kick, Riser und Sirene. Hook: alles mit Rave-Stabs (C4 bis C5), verzerrter 808 (Acid dann eine Oktave höher) und Rufen, Hook als Sprechchor. Outro: Kick und Hats dünnen aus, letzter Schlag mit Air Horn.',
    fingerprint: 'Berliner Tech-Rap-Trio, Rap über Techno und Rave (Werte ungefähr): etwa 130 bis 150 BPM, gerade, Moll oder Phrygisch, ein Akkord oder ein Riff. Four-on-the-floor Kick (kit-909 kick oder techno-kick) als lauteste Spur, Clap auf 2 und 4, offene Hats auf den Offbeats, 16tel-Hats. Acid-Linie (acid) mit Akzenten und Slides, Rave-Stabs oder Hoover-artige Akkorde (rave, chord-stab), Dub-Sirene (dub-siren) und Riser (techno-fx riser, fx riser) vor den Drops, verzerrte 808 (sub808 mit distortion "Crunch") als zweite Bassschicht im Drop. Gang-Rufe und Air Horn (crowd-shouts heyGroup, bigHey, airhorn) auf Drop-Anfängen und Hook-Zählzeiten, Vocal-Shots (vocal-chops hey, ha). Drei Stimmen wechseln sich ab, Hook als Sprechchor. Party-Energie: Breaks kurz (4 bis 8 Takte), der Drop kommt sofort. Mix: Bass per compressor "Sidechain Pumpen hart" an der Kick, Rap trocken und laut vorne, master loud.',
  },
  {
    re: /tove lo\b|stay high|\bhabits\b/, genre: 'pop', label: 'Tove Lo', tempo: [104, 116], modes: ['minor', 'dorian', 'phrygian'],
    songs: [{ re: /stay high|\bhabits\b/, label: 'Habits (Stay High)', key: 'D', mode: 'minor', tempo: [104, 116] }],
    vocals: 'sung',
    progressions: {
      minor: {
        verse: [['i bVI bIII bVII', 3], ['i i bVI bVII', 2]],
        chorus: [['bVI bIII bVII i', 3], ['bVI bVII i i', 2]],
        bridge: [['iv bVI bIII bVII', 2], ['bVI bVI bVII bVII', 1.5]],
      },
    },
    forms: [
      ['Intro 4, Verse 16, Pre 4, Chorus 16, Verse 16, Pre 4, Chorus 16, Bridge 8, Chorus 16, Outro 4', 3],
      ['Intro 4, Verse 16, Chorus 16, Post 8, Verse 16, Chorus 16, Bridge 8, Chorus 16, Outro 4', 2],
    ],
    groove: 'Strophe sparsamer Elektropop: K x.........x..... oder nur x..............., Snaps oder Clap auf 2 und 4 (kit-808 clap, body-percussion bodySnap), kaum Hats. Refrain Four-on-the-floor: K x...x...x...x..., Clap auf 2 und 4, OH ..x...x...x...x. leise, Sub-Drop (sub808 mit Slide nach unten) im Takt vor dem Refrain. Nicht K x.......x.x..... (Standard-Pop-Kick). Flächen gehalten (whole oder taktlange Akkorde) und per Sidechain an der Kick gepumpt, nie in Achteln neu angeschlagen. Bass im Refrain Achtel oder Offbeats zwischen den Kicks.',
    instruments: {
      drums: ['kit-808', 'kit-909', 'drum-machine'],
      bass: ['mono-boo-bass', 'poly-saw-bass', 'sub808'],
      keys: ['poly-pluck', 'pluck'],
      pad: ['poly-pad', 'juno-pad', 'vsco-violins'],
      lead: ['poly-pluck', 'vsco-violins', 'pluck'],
      fx: ['vocal-chops', 'crowd-choir-oh'],
    },
    bass: [['Strophe lange Sub-Noten auf den Grundtönen (root), Refrain Achtel oder Offbeats zwischen den Kicks (eighths oder offbeat, avoid_kick), per Sidechain gepumpt', 3], ['Synthbass auf den Grundtönen, Sub-Drop vor dem Refrain (root)', 2]],
    signature: [
      'Strophe dunkel und leer, Refrain viel breiter (Flächen, Streicher, Four-on-the-floor)',
      'Wiederholter "oh oh"-Hook im Refrain, gedoppelt',
      'Sub-Drop im Takt vor dem Refrain',
      'Flächen pumpen hörbar per Sidechain',
    ],
    lyrics: {
      topics: [['sich auf Partys betäuben, um jemanden zu vergessen', 1.2], ['Ablenkung um jeden Preis nach einer Trennung', 1.2], ['ein Absturz, der von außen wie Spaß aussieht', 1], ['nüchtern werden und die Leere spüren', 1]],
      settings: [['Club-Toilette mit beschlagenem Spiegel', 1], ['fremde Wohnung auf einer Afterhour', 1], ['Taxi im ersten Morgenlicht', 1], ['Hotelbar', 0.8]],
      tones: [['rau und ehrlich', 1.5], ['bittersüß', 1.2], ['trotzig', 1]],
    },
    parts: 'Strophe: Snaps, Sub-Bass mit langen Noten (D1 bis D2), Pad leise, Pluck sparsam um D4, sonst Platz für die Stimme. Refrain: Pad und Streicher breit (D3 bis A4), Bass in Achteln, Clap auf 2 und 4, "oh oh"-Hook auf D4 bis F4. Outro: Hook allein, ausblenden.',
    fingerprint: '"Habits (Stay High)" von Tove Lo: d-Moll, etwa 110 BPM, minimaler dunkler Elektropop. Programmierte Drums (kit-808 oder kit-909): Kick sparsam, Clap und Snaps auf 2 und 4, wenige Hats. Synthbass (mono-boo-bass oder poly-saw-bass) auf den Grundtönen, Flächen (poly-pad oder juno-pad), Plucks (poly-pluck), Streicher (vsco-violins, vsco-cellos) im Refrain, Sub-Drop (sub808) vor dem Refrain. Strophe dunkel und leer, fast nur Stimme, Bass und Snaps; Refrain breit und hymnisch mit dem wiederholten "oh oh"-Hook (vocal-chops oh, crowd-choir-oh oder eigener Gesang). Gesang nah und leicht rau, im Refrain gedoppelt. Starkes Pumpen per compressor "Sidechain Pumpen hart" auf Flächen und Bass, reverb "Großer Hall Pop" auf Send, der Refrain viel breiter als die Strophe. master loud.',
  },
  {
    re: /one direction|story of my life/, genre: 'pop', label: 'One Direction', tempo: [116, 124], modes: ['major'],
    songs: [{ re: /story of my life/, label: 'Story of My Life', key: 'Eb', mode: 'major', tempo: [116, 124] }],
    vocals: 'sung',
    progressions: {
      major: {
        verse: [['I V vi IV', 2.5], ['I iii IV I', 1.5], ['vi IV I V', 1.5]],
        chorus: [['IV I V vi', 2.5], ['vi IV I V', 2], ['IV V I I', 1.5]],
        bridge: [['ii IV I V', 2], ['vi V IV IV', 1.5]],
      },
    },
    forms: [
      ['Intro 8, Verse 16, Pre 8, Chorus 16, Verse 16, Pre 8, Chorus 16, Bridge 8, Chorus 16, Outro 4', 3],
      ['Intro 4, Verse 16, Chorus 16, Verse 16, Chorus 16, Bridge 8, Chorus 16, Outro 4', 2],
    ],
    groove: 'Strophe: Floor-Tom auf allen Vierteln (x...x...x...x...), Stomps und Claps (body-percussion bodyStomp, bodyClap) auf 2 und 4, keine Snare, keine Hats. Refrain: K x...x...x...x... oder x.......x......., Snare und Claps auf 2 und 4, H Achtel, Crash alle 4 Takte. strum-guitar durchgehend in Achteln (Ab- und Aufschläge über die Velocity), Klavier in Vierteln.',
    instruments: {
      drums: ['drs-drums', 'big-rusty-drums', 'body-percussion'],
      bass: ['fp-electric-bass', 'babyblue-bass'],
      keys: ['strum-guitar', 'salamander-piano'],
      pad: ['vsco-violins', 'vsco-cellos', 'crowd-choir-oh'],
      lead: ['salamander-piano', 'vsco-violins'],
      fx: ['crowd-choir-oh'],
    },
    bass: [['Strophe lange Grundtöne, Refrain Grundton-Achtel (root, dann eighths)', 3], ['Achtel-Grundton mit diatonischen Durchgangstönen vor Wechseln (eighths)', 2]],
    signature: [
      'Strophe nur Gitarre, Toms und Stomps, Refrain voller Beat mit Crash',
      'Gang-"Whoa" als Mitsing-Hook nach dem Refrain',
      'Streicher wachsen zur Bridge',
      'Schluss: Gitarre allein mit dem letzten Akkord',
    ],
    lyrics: {
      topics: [['die Geschichte einer Liebe von Anfang bis heute', 1.2], ['Erinnerungen an einen gemeinsamen Sommer', 1.2], ['Liebe trotz aller Fehler', 1], ['alte Fotos ansehen und wissen, dass es richtig war', 1]],
      settings: [['Wohnzimmer der Eltern, Fotoalben auf dem Tisch', 1], ['Abschlussball in der Aula', 1], ['Strand am letzten Ferientag', 1], ['Konzert in der ersten Reihe', 0.8]],
      tones: [['sehnsüchtig', 1.5], ['zärtlich', 1.2], ['hymnisch', 1]],
    },
    parts: 'Strophe: strum-guitar leise in Achteln, Toms und Stomps statt Snare, Klavier in Vierteln (Bb3 bis Bb4). Refrain: voller Beat mit Crash, Bass in Achteln (Eb2 bis Bb2), Whoa-Chor. Bridge: Streicher wachsen. Schluss: Gitarre allein mit dem letzten Akkord.',
    fingerprint: '"Story of My Life" von One Direction: Es-Dur, etwa 120 BPM (ungefähr), akustischer Folk-Pop. strum-guitar treibt in Achteln (eine Note pro Schlag auf dem Grundton, Ab- und Aufschläge über die Velocity), Klavier (salamander-piano) in Vierteln. Große, tom-lastige Drums (drs-drums oder big-rusty-drums): Strophe Toms und Stomps, Refrain voller Beat mit Crash; Stomps und Claps (body-percussion bodyStomp, bodyClap) auf 2 und 4. Bass (fp-electric-bass oder babyblue-bass) Grundton-Achtel im Refrain. Streicher (vsco-violins, vsco-cellos) wachsen zur Bridge. Gang-"Whoa" (crowd-choir-oh) als Mitsing-Hook. Mehrere Leadstimmen wechseln sich ab, Refrain mehrstimmig. Mix hell: eq "Akustikgitarre hell" auf der Gitarre, reverb "Drum Room" auf den Drums, Bus mit compressor "Bus Glue". master bright.',
  },
  {
    re: /\bcro\b|\braop\b|einmal um die welt/, genre: 'pop', label: 'Cro', tempo: [88, 124], modes: ['major', 'mixolydian', 'dorian', 'minor'],
    songs: [{ re: /\btraum\b/, label: 'Traum', key: 'C', mode: 'major', tempo: [116, 124], progressions: { verse: 'vi I V IV', chorus: 'vi I V IV', bridge: 'IV V vi vi' } }],
    vocals: 'rap',
    progressions: {
      major: {
        verse: [['I vi IV V', 2], ['vi I V IV', 2], ['I iii IV V', 1.5], ['Imaj7 IV7', 1.5]],
        chorus: [['IV V iii vi', 2], ['I V vi IV', 2], ['vi IV I V', 1.5]],
        bridge: [['ii V I I', 1.5], ['IV iv I I', 1.5]],
      },
      minor: {
        verse: [['i bVII bVI bVII', 2], ['i iv bVII bIII', 1.5]],
        chorus: [['bVI bVII i i', 2], ['bIII bVII iv i', 1.5]],
        bridge: [['iv bVII bIII bVI', 1.5]],
      },
    },
    forms: [
      ['Intro 4, Verse 16, Chorus 16, Verse 16, Chorus 16, Bridge 8, Chorus 16, Outro 4', 3],
      ['Intro 4, Chorus 8, Verse 16, Chorus 8, Verse 16, Chorus 8, Bridge 8, Chorus 16, Outro 4', 2],
    ],
    swing: [[54, 2], [56, 2], [58, 1]],
    groove: 'K x.....x...x..... oder x......x..x....., Snare oder Snap ....x.......x..., H Achtel als Noten mit apply_swing grid 8 auf 54 bis 58, Shaker (vcsl-percussion shaker) leise in 16teln. Strophe nur Kick, Snaps, Shaker und Gitarre oder Ukulele; Refrain volle Drums, Bläser antworten in den Lücken. Kein Trap-Halftime, keine 16tel-Hat-Rolls.',
    instruments: {
      drums: ['boom-bap-kit', 'drs-drums', 'body-percussion'],
      bass: ['fp-electric-bass', 'babyblue-bass'],
      keys: ['green-guitar', 'fp-ukulele', 'salamander-piano', 'jrhodes-epiano', 'vcsl-upright-piano'],
      pad: ['jrhodes-epiano', 'vsco-trombone'],
      lead: ['vsco-trumpet', 'green-guitar', 'fp-eguitar-clean'],
      fx: ['vinyl-crackle'],
    },
    bass: [['Melodischer E-Bass mit Durchgangstönen (melodic), Strophe sparsamer', 3], ['Grundton mit der Kick, Oktave am Phrasenende (root)', 2]],
    signature: [
      'Pfeif- oder Gitarren-Hook im Refrain, im Intro schon angedeutet',
      'Bläser antworten auf die Hook (Call and Response)',
      'Strophe locker gerappt, Refrain gesungen und eingängig',
      'Outro: Hook-Instrument allein, Schlussakkord',
    ],
    lyrics: {
      topics: [['ein unbeschwerter Sommer mit den Jungs', 1.2], ['verliebt und zu lässig, es zuzugeben', 1.2], ['sich selbst nicht so ernst nehmen', 1], ['Tagträume vom großen Leben, während man nichts tut', 1], ['eine Sommerliebe, die nicht halten muss', 1]],
      settings: [['Roadtrip im alten Kombi', 1], ['Badesee mit Steg', 1], ['Dachterrasse mit Freunden', 1], ['Festivalzelt am dritten Tag', 1], ['Hängematte im Park', 0.8]],
      tones: [['lässig', 1.5], ['selbstironisch', 1.2], ['verspielt', 1]],
    },
    parts: 'Strophe: Gitarre oder Ukulele und Snaps, Bass sparsam, Rap locker. Refrain: volle Drums, Bläser antworten (C4 bis C5), Pfeif- oder Gitarren-Hook um C5. Outro: Hook-Instrument allein, Schlussakkord.',
    fingerprint: 'Cro, "Raop" aus Rap und Pop (Werte ungefähr): etwa 88 bis 124 BPM, leichter Swing, sonnige Dur-Tonarten, Band- oder Sample-Gefühl. Gitarrenriff (green-guitar oder fp-eguitar-clean mit amp "Fender clean"), Ukulele (fp-ukulele), Klavier (salamander-piano oder vcsl-upright-piano), E-Piano (jrhodes-epiano), staubige Drums (boom-bap-kit oder drs-drums mit tape "Boom-Bap Drums"), vinyl-crackle leise darunter, melodischer Bass (fp-electric-bass), Bläser (vsco-trumpet, vsco-trombone) als Antwort, Shaker (vcsl-percussion shaker oder fp-world-percussion eggShaker) und Snaps (body-percussion bodySnap). Beispiel "Traum": C-Dur, etwa 120 BPM, vi I V IV (Am C G F). Strophe locker gerappt, Refrain gesungen und eingängig, Pfeif- oder Gitarren-Hook. Mix warm und luftig, Stimme vorne, tape "Lo-Fi Hip-Hop" auf den Keys. master warm oder bright.',
  },
  { re: /libertines|interpol|franz ferdinand|bloc party|yeah yeah yeahs|white stripes|kaiser chiefs|vampire weekend|the killers|phoenix|editors|the vaccines|parquet courts/, genre: 'indie', vocals: 'sung' },
  { re: /foo fighters|nirvana|pearl jam|ac ?dc|queens of the stone age|green day|oasis|the who|rolling stones/, genre: 'rock', vocals: 'sung' },
];

function referenceStyle(text: string | null | undefined): ReferenceStyle | null {
  if (!text) return null;
  const t = text.toLowerCase();
  return REFERENCES.find((r) => r.re.test(t)) ?? null;
}

/** Facts of a reference: the artist's, overridden by a named song's. */
function referenceFacts(text: string | null | undefined): (ReferenceFacts & { label: string; progressions?: SongBrief['progressions'] }) | null {
  const ref = referenceStyle(text);
  if (!ref) return null;
  const t = (text ?? '').toLowerCase();
  const song = ref.songs?.find((x) => x.re.test(t));
  const pick = <K extends keyof ReferenceFacts>(k: K) => song?.[k] ?? ref[k];
  return { tempo: pick('tempo'), key: pick('key'), mode: pick('mode'), modes: pick('modes'), label: song?.label ?? ref.label ?? text ?? '', progressions: song?.progressions };
}

/** Genre card a reference artist or song points to ("The Strokes" -> indie), or null. */
export const matchReference = (text: string | null | undefined): string | null => referenceStyle(text)?.genre ?? null;

// ---------- shared music-theory tables ----------

const HARMONIC_RHYTHMS: W<string> = [
  ['1 Akkord pro Takt (klassisch ausgewogen)', 4],
  ['2 Takte pro Akkord (weit und ruhig, Platz für Melodie)', 2.5],
  ['2 Akkorde pro Takt im Chorus, 1 pro Takt in der Strophe (Beschleunigung)', 2.5],
  ['Asymmetrisch 2+1+1 Takte (erster Akkord ruht, dann Bewegung)', 2],
  ['Antizipierter Wechsel: neuer Akkord kommt eine Achtel vor der 1 (Push)', 2],
  ['Orgelpunkt/Pedal im Bass unter wechselnden Oberstimmen-Akkorden', 1.5],
  ['Asymmetrisch 3+1 Takte (Spannung baut sich erst im 4. Takt auf)', 1],
];

const PHRASE_STRUCTURES: W<string> = [
  ['Period (4+4 Takte): Frage endet offen (auf 2 oder 5), Antwort löst auf 1 oder 3 auf', 3],
  ['Sentence (2+2+4 Takte): Kernmotiv, variierte Wiederholung, dann Verdichtung zur Kadenz', 3],
  ['Bar-Form (A-A-B): zweimal dieselbe Basisphrase, dann ausbrechende Antwort', 2],
  ['Call & Response: Lead ruft 1–2 Takte, zweites Instrument antwortet in der Pause', 2.5],
  ['Riff-basiert mit Endungs-Variation (Takt 4 und Takt 8 drehen ab)', 2],
  ['Durchkomponierter Bogen mit Höhepunkt bei etwa 2/3 der Phrase (Goldener Schnitt)', 1.5],
];

const HOOK_RHYTHMS: W<string> = [
  ['synkopiert: Akzente auf der Und von 2 und 4', 3],
  ['Auftakt (Anacrusis): beginnt 1 bis 3 Achtel vor dem Taktstrich', 3],
  ['3-3-2 Tresillo (x..x..x.)', 2.5],
  ['lang-kurz-kurz mit bewusster Atem-Pause danach', 2],
  ['Call and Response: 2 Takte Ruf, 2 Takte Antwort', 2.5],
  ['Tonrepetition mit einem einzigen ausdrucksstarken Sprung (Quarte/Sexte)', 1.5],
  ['Offbeat-Stabs mit kurzen Lücken', 1.5],
  ['Hemiolen-Akzent (3er-Gruppen über geradem Puls)', 1],
];

const HOOK_CONTOURS: W<string> = [
  ['Bogen (steigt schrittweise, ein klarer Gipfel, fällt sanft)', 3],
  ['fallend (hoher Einstieg, entspannt sich zur Tonika)', 2],
  ['steigend (baut Spannung bis zum Phrasenende auf)', 2],
  ['Welle (zwei Gipfel, der zweite höher als der erste)', 2.5],
  ['Sprung aufwärts, dann schrittweise Gegenbewegung abwärts (Gap-Fill)', 2],
  ['Plateau, dann Absturz zur Kadenz', 1],
];

const MELODIC_DEVICES: W<string> = [
  ['Gegenbewegung: wenn der Bass fällt, steigt die Melodie (und umgekehrt)', 3],
  ['Motiv-Sequenz: 3–5-Noten-Keim wird diatonisch eine Stufe höher/tiefer sequenziert', 3],
  ['Expressiver Vorhalt (Appoggiatura: 9 oder 4 auf schwerer Zeit, Schrittauflösung)', 2.5],
  ['Chromatische Umspielung (Enclosure) um den Ziel-Akkordton am Phrasenende', 2],
  ['Gegenmelodie in Terzen/Sexten oder im freien Raum der Hauptmelodie', 2],
  ['Rhythmische Verschiebung: Motiv kehrt eine Achtel oder Viertel versetzt wieder', 2],
  ['Blue-Note-Reibung (b3/b5) auf schwacher Zeit als Klangfarbe', 1.5],
];

const BASS_APPROACHES: W<string> = [
  ['Root-Locked mit chromatischer Annäherungsnote auf der letzten Achtel', 3],
  ['Synkopierte Pocket zwischen den Kicks (Grundton, Quinte, Oktave)', 3],
  ['Melodische Gegenlinie / Walking-Bewegung mit Akkord-Umkehrungen (Slash-Chords)', 2],
  ['Treibender Oktav-Puls in Achteln oder Sechzehnteln', 2],
  ['Orgelpunkt / Pedal-Drone im Intro/Verse, erst im Chorus volle Akkordwechsel', 1.5],
  ['Sparsamer Sub / 808-Glide nur auf den Hauptakzenten', 2],
  ['Tresillo / Bossa-Figur (punktierte Viertel + Quinte)', 1.5],
];

const TEXTURES: W<string> = [
  ['Kontrastreich: Strophe luftig (2–3 Spuren), Chorus voll und breit', 3],
  ['Call-and-Response zwischen zwei gleichwertigen Mittelstimmen', 2.5],
  ['Geschichtet / Lush: warme Pads + akzentuierte Plucks/Keys in getrennten Oktaven', 2.5],
  ['Intim & organisch: wenig Hall, direkte Dynamik, viel Luft zwischen den Noten', 2],
  ['Polyrhythmisch verzahnt: zwei unterschiedliche Takt- oder Euklid-Zyklen greifen ineinander', 1.5],
  ['Hypnotisch-minimal: wenige Elemente, Spannung über Filter, Automation und Mikro-Variationen', 1.5],
];

const COLOR_MOVES: W<string> = [
  ['geborgte bVI direkt vor dem Chorus (Modal Interchange)', 3],
  ['Zwischendominante (V7/x) vor dem Zielakkord (z. B. V7/vi oder V7/V)', 2.5],
  ['Orgelpunkt (Pedal) auf 1 oder 5 im Intro oder Build', 2],
  ['Chromatic Mediant (Terzverwandter Wechsel, z. B. I → bVI oder i → #III) beim Teilwechsel', 2],
  ['Backdoor-Kadenz (iv7 → bVII7 → I) am Phrasenende', 2],
  ['Trugschluss (V → vi oder V → bVI) vor der letzten Wiederholung', 2],
  ['sus4 oder sus2, das sich verzögert in die Terz auflöst', 2],
  ['maj7/add9-Farben in der Strophe, klare Power/Dreiklänge im Chorus', 2],
  ['Dur-IV in Moll (dorische Farbe)', 1.5],
  ['Tritonus-Substitution (bII7 vor I) als jazzige Kadenz', 1.5],
  ['geborgte iv in Dur (Moll-Subdominante für bittersüßen Lift)', 2],
  ['letzter Chorus einen Halbton oder Ganzton höher (Modulation)', 1],
  ['Picardy-Terz (Dur-Schlussakkord in einem Moll-Stück)', 1],
];

const GENERIC_SIGNATURES: string[] = [
  'Hook kommt einmal eine Achtel später versetzt zurück',
  '1 Takt nur Bass und Hook vor dem letzten Chorus',
  'Gegenmelodie erst im zweiten Durchgang (in den Pausen der Hauptmelodie)',
  'Akkord-Rhythmus wechselt im Chorus von gehalten zu synkopierten Stabs',
  'Ein Takt Stille (oder nur Hall) vor dem letzten Refrain',
  'Call and Response zwischen Lead und zweitem Instrument',
  'Halftime-Teil in der Bridge',
  'Filter öffnet sich über 16 Takte im Intro',
  'Delay-Throw auf der letzten Hook-Note jeder Phrase',
  'Akkord-Umkehrung mit schrittweise fallender Basslinie (Line Cliché: i → i/7 → i/b7 → i/6)',
];

const BIG_TRANSITIONS: W<string> = [
  ['build_up mit Snare-Roll, Riser und 1 Beat Stille', 3],
  ['Tom-Run über den letzten Takt', 2],
  ['Snare-Roll über 2 Beats und Crash auf der 1', 2],
  ['1 Takt Drum-Mute, dann voller Einsatz', 1.5],
  ['Auftakt-Noten der Melodie (Pickup) vor dem Taktstrich', 1.5],
  ['Halftime-Takt vor dem Einsatz', 1],
  ['Percussion-Break (perc-break) auf den letzten 2 Beats', 1.5],
];

const SMALL_TRANSITIONS: W<string> = [
  ['Reverse-Becken in den Downbeat', 2],
  ['Filter-Senke (Tiefpass) über 2 Takte', 2],
  ['Downlifter in den ruhigen Teil', 2],
  ['Bass 1 Takt stumm', 1.5],
  ['Delay-Throw auf der letzten Note', 2],
  ['kurzer Fill (drop-out oder ghost-build) auf der letzten Zählzeit', 2],
];

// ---------- lyric ideas ----------
// Concrete, unusual starting points across many themes. Stock images (kitchen, fridge, moving boxes, night, rain, neon)
// and the workplace nostalgia earlier pools drifted into (till, kiosk, shift, early bakery, counting) are left out on purpose.
const LYRIC_TOPICS: W<string> = [
  // love and relationships
  ['frisch verliebt und zu stolz, es zuerst zu sagen', 1], ['eine Beziehung, in der beide auf den anderen warten', 1],
  ['Schluss machen per Sprachnachricht und es sofort bereuen', 1], ['verliebt in jemanden, den man nur vom Sehen kennt', 1],
  ['die erste Liebe zufällig wiedersehen, beide sind andere geworden', 0.9], ['eine Fernbeziehung, die an Kleinigkeiten scheitert', 0.9],
  ['einer will mehr als eine Affäre, der andere nicht', 0.9], ['getrennt und trotzdem zusammen in den Urlaub', 0.7],
  // friendship and family
  ['eine Freundschaft, die nur noch aus Geburtstagsgrüßen besteht', 1], ['Eifersucht auf den neuen Freund der besten Freundin', 0.9],
  ['die alte Clique trifft sich wieder und keiner sagt, was los ist', 1], ['der Moment, in dem man die Eltern zum ersten Mal schwach sieht', 0.8],
  ['Stolz auf die kleine Schwester, die es besser macht', 0.9], ['ein Vater, der nur über Fußball reden kann', 0.8],
  ['jemand gibt nach Jahren etwas Geliehenes zurück', 0.8], ['Dankbarkeit für jemanden, der nie Danke hört', 0.8],
  // self-doubt and growing up
  ['Hochstapler-Gefühl beim ersten großen Erfolg', 1], ['sich mit allen vergleichen und dabei verschwinden', 1],
  ['jemand traut sich endlich, Nein zu sagen', 1], ['mit vierzig zum ersten Mal etwas Neues lernen', 0.6],
  // party and city
  ['eine WG-Party, auf der plötzlich der Ex steht', 1], ['das beste Wochenende seit Jahren, an das sich keiner erinnert', 1],
  ['tanzen, um jemanden zu vergessen', 0.9], ['Liebeserklärung an eine Stadt mit all ihren Fehlern', 0.9], ['Heimweh nach einer Stadt, die man nie mochte', 0.9],
  // ambition and conflict
  ['alles auf eine Karte setzen, obwohl alle abraten', 1], ['den ersten Traum aufgeben und einen besseren finden', 0.9],
  ['ein Streit, bei dem beide recht haben', 1], ['eine Lüge, die größer geworden ist als geplant', 1], ['Rache, die sich schlechter anfühlt als gedacht', 0.8],
  ['ein Geheimnis, das man für einen anderen trägt', 0.8],
  // humour
  ['eine verlorene Wette und ihre peinlichen Folgen', 0.9], ['ein Date, bei dem wirklich alles schiefgeht', 1],
  ['ein Liebeslied an etwas völlig Unwichtiges, etwa das eigene Sofa', 0.8], ['sich für viel cooler halten, als man ist', 0.9],
  // society
  ['zwischen zwei Kulturen aufwachsen und in keiner ganz daheim sein', 0.9], ['Leute, die immer zuschauen und nie helfen', 0.8],
  ['die Lieblingsgegend wird unbezahlbar', 0.7], ['Zukunftsangst und trotzdem Pläne für den Sommer', 0.8],
  // fantasy and metaphor
  ['eine Liebe, erzählt als Banküberfall', 0.7], ['ein Geist auf der eigenen Geburtstagsfeier', 0.7],
  ['zwei Menschen als verfeindete Königreiche', 0.6], ['Abschied von einem alten Hund', 0.5],
];
const LYRIC_TOPICS_BY: Partial<Record<BriefGenreCategory, W<string>>> = {
  'pop-rock': [['die Band vor dem ersten Auftritt', 1], ['Trotz gegen die Kleinstadt und ihre Regeln', 1.2], ['ein Mixtape für jemanden, der es nie hört', 1]],
  hiphop: [['woher man kommt und wer davon noch da ist', 1.4], ['die Crew lebt sich auseinander', 1.2], ['das erste eigene Geld und was es mit einem macht', 1.2], ['der Vater, der nie zu einem Auftritt kam', 1], ['Hunger nach mehr, obwohl alles da ist', 1]],
  electronic: [['tanzen, bis man sich selbst vergisst', 1.4], ['eine Begegnung auf der Tanzfläche ohne ein einziges Wort', 1.2], ['Freiheit am Morgen danach', 1], ['ein Körper, der schneller ist als der Kopf', 1]],
  'jazz-world-film': [['eine Reise, die anders endet als geplant', 1.2], ['ein Ort, den es nicht mehr gibt', 1.2], ['ein altes Foto und die Geschichte dahinter', 1.2]],
};
const LYRIC_SETTINGS: W<string> = [
  ['Freibad im September, schon fast leer', 1], ['Hochzeit eines Freundes, Tisch ganz hinten', 1], ['Schrebergarten der Großeltern', 0.8],
  ['Kreisliga-Sportplatz am Sonntag', 0.9], ['Zugabteil mit kaputter Klimaanlage', 0.9], ['Dachterrasse in der Mittagshitze', 0.9],
  ['Gepäckband am Flughafen', 0.8], ['Gondel einer Bergbahn', 0.7], ['Klassentreffen in der alten Turnhalle', 0.9],
  ['Strandbar außerhalb der Saison', 0.8], ['Probenraum im Keller', 0.8], ['Eisdiele im Frühling', 0.8],
  ['WG-Party, Schlange vor dem Bad', 1], ['Festivalzelt am dritten Tag', 1], ['Rummelplatz am Autoscooter', 1],
  ['Fahrradtour über Feldwege', 0.9], ['Konzert in der ersten Reihe', 0.9], ['Silvester auf einem fremden Balkon', 0.9],
  ['Hörsaal in der letzten Reihe', 0.8], ['Stadion beim Auswärtsspiel', 0.9], ['Badesee mit Steg', 0.9], ['Skatepark am Stadtrand', 0.8],
  ['Familienfeier mit zu vielen Fragen', 1], ['Roadtrip im alten Kombi', 1], ['Hotelzimmer auf Klassenfahrt', 0.8], ['Flohmarkt am Sonntag', 0.8],
  ['Bushaltestelle am Dorfrand', 0.8], ['Kletterhalle', 0.6], ['Hinterhof mit Wäscheleinen', 0.7], ['Karaokebar', 0.9],
  ['Wartezimmer beim Zahnarzt', 0.5], ['Fahrschulauto in der ersten Stunde', 0.6],
  ['eine Insel, die auf keiner Karte steht', 0.5], ['ein Raumschiff mit genau zwei Passagieren', 0.4],
];
const LYRIC_SETTINGS_BY: Partial<Record<BriefGenreCategory, W<string>>> = {
  hiphop: [['Treppenhaus im Block', 1.2], ['Basketballplatz hinter der Schule', 1.2], ['Parkbank vor dem Jugendzentrum', 1], ['Rückbank im Auto eines Freundes', 1]],
  electronic: [['Warteschlange vor dem Club im ersten Licht', 1.2], ['Balkon einer Afterhour in der Mittagssonne', 1.2], ['S-Bahn zurück am Sonntagmorgen', 1]],
  'jazz-world-film': [['Bahnhof einer fremden Stadt', 1.2], ['Markthalle am Vormittag', 1]],
};
const LYRIC_POV: W<string> = [
  ['Ich an Du (direkte Anrede)', 3], ['Ich erzähle von ihr oder ihm (dritte Person, wie eine Kurzgeschichte)', 1.4],
  ['Wir (Gruppe, zum Mitsingen)', 1.2], ['Du an dich selbst (Selbstgespräch)', 1], ['Rollenlied aus Sicht einer anderen Figur (z. B. Türsteherin, Nachbar, Hund)', 0.7],
  ['Sprachnachricht an jemanden, der Refrain ist die Antwort', 0.6], ['Dialog: die Strophen wechseln zwischen zwei Stimmen', 0.6],
  ['Ich erzähle aus meinem eigenen Leben (Ich-Erzähler ohne Gegenüber)', 1],
];
const LYRIC_POV_BY: Partial<Record<BriefGenreCategory, Record<string, number>>> = {
  hiphop: { 'Ich erzähle aus meinem eigenen Leben (Ich-Erzähler ohne Gegenüber)': 3, 'Wir (Gruppe, zum Mitsingen)': 1.5 },
  electronic: { 'Wir (Gruppe, zum Mitsingen)': 2.5 },
};
const LYRIC_TONES: W<string> = [
  ['zärtlich', 1], ['trotzig', 1], ['ironisch, mit Augenzwinkern', 1], ['euphorisch', 1], ['nüchtern und genau', 1],
  ['wütend', 0.7], ['bittersüß', 1], ['albern', 0.6], ['staunend', 0.7], ['selbstironisch', 0.9], ['verletzlich', 0.8],
  ['großspurig', 0.6], ['verspielt', 0.8],
];

const ROLE_RE: Record<Exclude<Role, 'drums' | 'fx'>, RegExp> = {
  bass: /bass|808|reese|sub|cello|kontrabass|tuba|marimbula/i,
  keys: /piano|klavier|e-piano|rhodes|wurlitzer|cp80|orgel|organ|clav|stab|guitar|gitarre|vibra|marimba|harp|harfe|celesta|santoor|guzheng|bouzouki|charango|concertina|accordion/i,
  pad: /pad|string|streich|chor|choir|vox|machine|cello|violin|ondes|harmonium|mellotron|granular|drone|hurdy/i,
  lead: /lead|saw|pluck|flöte|flute|trompete|trumpet|cornet|sax|violin|glocke|bell|kalimba|vibra|synth|duduk|ney|bansuri|whistle|oboe|clarinet|sarod|pipa|nyckelharpa|dobro|melodica/i,
};
const RECORDED_RE = /aufgenommen|sampled|recorded|samples?\b|vsco|vcsl|salamander|sfz/i;
const ACOUSTIC_RE = /piano|violin|viola|cello|kontrabass|contrabass|flute|flöte|clarinet|oboe|bassoon|horn|trumpet|trombone|tuba|harp|guitar|marimba|vibra|timpani|string-ensemble|sax/i;
const VINTAGE_RE = /wurlitzer|cp80|mellotron|moog|juno|prophet|dx-epiano|epiano|tonewheel|clavinet|string-machine|acid|vocoder|homecomputer/i;
const WORLD_RE = /duduk|ney|guzheng|pipa|sarod|santoor|mbira|marimbula|berimbau|bansuri|suona|udu|nyckelharpa|hurdy|charango|bouzouki|dobro|tin-whistle|irish-flute|fujara|erhu|kora|koto|oud|sitar|shakuhachi|kalimba|handpan|gamelan|tabla|djembe|bodhran/i;

// ---------- rolling ----------

export interface SongBrief {
  version: 1;
  seed: number;
  /** Rerolls per dimension; a salt changes only that dimension's stream. */
  salts?: Partial<Record<Dimension, number>>;
  locked: Dimension[];
  surprise: Surprise;
  genre: string;
  genreName: string;
  beatGenre: GenreId | null;
  mood: string | null;
  reference: string | null;
  soundPalette: SoundPalette;
  length: SongLength;
  key: { root: number; name: string };
  mode: BriefMode;
  timeSig: { num: number; den: number };
  tempo: number;
  /** MPC swing percent: 50 straight, 54 loose, 58 natural, 62 lazy, 66 triplet shuffle. */
  swing: number;
  progressions: { verse: string; chorus: string; bridge: string };
  harmonicRhythm: string;
  colorMoves: string[];
  form: { name: string; sections: { name: string; bars: number; energy: number; progression: 'verse' | 'chorus' | 'bridge' }[] };
  phraseStructure: string;
  hook: { rhythm: string; contour: string };
  melodicDevice: string;
  bassApproach: string;
  texture: string;
  drums: { variant: number; density: number };
  instruments: { role: string; id: string; name: string }[];
  humanize: { velocity: number; timingMs: number };
  transitions: { into: string; atBar: number; type: string }[];
  signatureMoves: string[];
  /** Lyric direction rolled from the seed, so songs do not converge on the same story. */
  lyricIdea?: { topic: string; setting: string; pov: string; tone: string };
  /** Values taken from the named reference (key, mode, tempo) because nothing was locked. */
  fromReference?: string[];
  /** Locks or genre that contradict the named reference. */
  conflicts?: string[];
  /** Sub-seeds for the generative tools (generate_beat uses drums). */
  seeds: { drums: number; bass: number; chords: number; melody: number; humanize: number; fills: number };
}

export interface BriefLocks {
  key?: string | number | null;
  mode?: BriefMode | null;
  timeSig?: TimeSigLabel | string | null;
  tempo?: number | null;
  swing?: number | null;
  progression?: string | null;
  form?: string | null;
  soundPalette?: SoundPalette | null;
  length?: SongLength | null;
}

export interface RollOptions {
  genre?: string | null;
  mood?: string | null;
  reference?: string | null;
  locks?: BriefLocks | null;
  surprise?: Surprise;
  salts?: Partial<Record<Dimension, number>>;
  catalog?: CatalogEntry[] | null;
}

const SURPRISE_EXP: Record<Surprise, number> = { low: 1.6, medium: 1, high: 0.35 };
/** Chance that an instrument idea comes from the open catalogue instead of the genre's curated list. */
const EXTRA_SHARE: Record<Surprise, number> = { low: 0.1, medium: 0.18, high: 0.25 };

function streamFor(seed: number, dim: Dimension, salt = 0): Rng {
  return mulberry32(deriveSeed(seed, salt ? `${dim}#${salt}` : dim));
}

function pickW<T>(r: Rng, list: W<T>, surprise: Surprise): T {
  const k = SURPRISE_EXP[surprise];
  const ws = list.map(([, w]) => Math.pow(Math.max(0.0001, w), k));
  let x = r() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { x -= ws[i]; if (x < 0) return list[i][0]; }
  return list[list.length - 1][0];
}

function pickSome<T>(r: Rng, list: W<T>, n: number, surprise: Surprise): T[] {
  const pool = [...list];
  const out: T[] = [];
  while (out.length < n && pool.length) {
    const v = pickW(r, pool, surprise);
    out.push(v);
    pool.splice(pool.findIndex(([x]) => x === v), 1);
  }
  return out;
}

const MOODS: [RegExp, Partial<Record<BriefMode, number>>, number][] = [
  [/dark|düster|duster|aggress|sad|traurig|melanch|böse|hart|angry|wütend/i, { minor: 2, phrygian: 2, phrygianDominant: 1.6, harmonicMinor: 1.6, major: 0.3, lydian: 0.3, mixolydian: 0.5 }, 0],
  [/happy|fröhlich|froh|bright|hell|sommer|summer|euphor|uplift|sonnig|positiv/i, { major: 2.5, lydian: 1.6, mixolydian: 1.6, minor: 0.5, phrygian: 0.2, harmonicMinor: 0.3 }, 0.12],
  [/chill|entspann|relax|dream|träum|traum|ruhig|calm|lofi|soft|sanft|intim/i, { dorian: 1.8, lydian: 1.6, major: 1.2, phrygian: 0.4 }, -0.3],
  [/energ|treib|hype|wild|schnell|fast|party|club|peak|kraft/i, {}, 0.3],
  [/epic|episch|cinematic|filmisch|hymn|dramat/i, { minor: 1.5, harmonicMinor: 1.4, lydian: 1.4, dorian: 1.2 }, 0],
  [/sehnsucht|nostalg|wistful|bittersüß|bittersweet/i, { dorian: 1.6, mixolydian: 1.3, minor: 1.2, melodicMinor: 1.2 }, -0.1],
  [/groov|funky|tanz|dance|bounce|sexy|warm/i, { dorian: 2, mixolydian: 1.8, blues: 1.4 }, 0.05],
  [/myst|exot|orient|geheim|magic|hypnot/i, { phrygianDominant: 2.2, phrygian: 2, lydian: 1.5, harmonicMinor: 1.6 }, -0.05],
];

const DEFAULT_KEY_W: Record<number, number> = { 0: 1.3, 2: 1.3, 4: 1.3, 5: 1.2, 7: 1.3, 9: 1.3, 11: 0.9, 1: 0.9, 3: 1.1, 6: 1.1, 8: 1.0, 10: 1.1 };

function energyFor(name: string, index: number, total: number, seen: number): number {
  const n = name.toLowerCase();
  const late = index >= total - 3;
  if (/intro|enter|drone|whisper|prelude/.test(n)) return 3;
  if (/outro|leave|fade|coda|echo|postlude/.test(n)) return 2;
  if (/pre|rise/.test(n)) return 6 + Math.min(1, seen);
  if (/build/.test(n)) return 6 + Math.min(1, seen);
  if (/chorus|hook|drop|peak|climax|finale/.test(n)) return Math.min(10, 8 + seen + (late ? 1 : 0));
  if (/break|bridge|calm|dub|fracture|deconstruct/.test(n)) return 4 + (seen ? 1 : 0);
  if (/solo|post|evolve|riff|shift|variation/.test(n)) return 7;
  if (/verse|groove|theme|head|pulse|^a\d*$|^b\d*$/.test(n)) return 4 + Math.min(2, seen);
  return 5;
}

const progRole = (name: string): 'verse' | 'chorus' | 'bridge' =>
  /chorus|hook|drop|peak|post|solo|climax|finale/i.test(name) ? 'chorus' : /bridge|break|calm|dub|fracture|coda/i.test(name) ? 'bridge' : 'verse';

export function parseForm(text: string): { name: string; bars: number }[] {
  const parts = text.split(/[,;·]+/).map((x) => x.trim()).filter(Boolean);
  const out = parts.map((p) => {
    const m = /^(.*?)\s*(\d+)$/.exec(p);
    if (!m || !m[1]) throw new Error(`Formteil "${p}" nicht lesbar, erwartet z. B. "Verse 16"`);
    return { name: m[1].trim(), bars: Math.max(1, Math.min(64, Number(m[2]))) };
  });
  if (!out.length) throw new Error('Leere Form');
  return out;
}

export function parseTimeSig(text: string): { num: number; den: number } {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(text);
  if (!m) throw new Error(`Taktart "${text}" nicht lesbar, z. B. 4/4, 3/4, 6/8, 5/4, 7/8`);
  const num = Math.max(1, Math.min(16, Number(m[1])));
  const den = [2, 4, 8, 16].includes(Number(m[2])) ? Number(m[2]) : 4;
  return { num, den };
}

const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

function keyFromLock(v: string | number): number {
  if (typeof v === 'number') return ((Math.round(v) % 12) + 12) % 12;
  const m = /^\s*([A-Ha-h])([#b]?)/.exec(v);
  if (!m) throw new Error(`Tonart "${v}" nicht lesbar, z. B. F#, Bb, A`);
  const base: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };
  return (base[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

/** Chord names of a Roman progression in a key, e.g. "Am F C G". Unparsable numerals stay as they are. */
export function romanToNames(prog: string, root: number, mode: BriefMode): string {
  return prog.split(/\s+/).filter(Boolean).map((rn) => { try { return parseRoman(rn, root, mode).name; } catch { return rn; } }).join(' ');
}

function paletteWeight(entry: CatalogEntry, palette: SoundPalette): number {
  const text = `${entry.id} ${entry.name} ${entry.category ?? ''} ${entry.description ?? ''}`;
  const isRec = RECORDED_RE.test(text);
  switch (palette) {
    case 'recorded': return isRec ? 3.0 : 0.15;
    case 'synthetic': return isRec ? 0.15 : 2.2;
    case 'acoustic': return ACOUSTIC_RE.test(text) ? (isRec ? 2.6 : 2.0) : 0.25;
    case 'vintage': return VINTAGE_RE.test(text) ? 2.8 : 0.3;
    case 'world': return WORLD_RE.test(text) ? 3.2 : 0.25;
    case 'hybrid': return isRec ? 1.2 : 0.7;
  }
}

/** Rolls a song brief. Same seed and options give the same brief; each dimension has its own stream. */
export function rollBrief(seed: number, opts: RollOptions = {}): SongBrief {
  const s = seed >>> 0;
  const surprise = opts.surprise ?? 'medium';
  const salts = opts.salts ?? {};
  const locks = opts.locks ?? {};
  const R = (d: Dimension) => streamFor(s, d, salts[d] ?? 0);
  const locked: Dimension[] = [];

  let genre = matchGenre(opts.genre ?? null);
  if (opts.genre && !genre) throw new Error(`Genre "${opts.genre}" kenne ich nicht. Möglich: ${BRIEF_GENRES.join(', ')}`);
  // A named reference beats a missing or broader genre ("Rock wie The Strokes" -> indie).
  const ref = referenceStyle(opts.reference);
  const broad = genre === 'rock' || genre === 'pop' || /\brap\b|hip.?hop|deutsch.?rap/i.test(opts.genre ?? '');
  if (ref && (!genre || (genre !== ref.genre && broad))) genre = ref.genre;
  const facts = ref && ref.genre === genre ? referenceFacts(opts.reference) : null;
  // The reference's own pools replace the card's only when it decides the genre.
  const own = facts ? ref : null;
  const fromReference: string[] = [];
  const conflicts: string[] = [];
  if (ref && genre && genre !== ref.genre) conflicts.push(`Genre ${CARDS[genre]?.name ?? genre} statt ${CARDS[ref.genre].name}`);
  if (genre) locked.push('genre');
  else genre = pickW(R('genre'), BRIEF_GENRES.map((g) => [g, 1] as [string, number]), 'medium');
  const card = CARDS[genre];
  const mood = opts.mood?.trim() || null;
  const moodRules = mood ? MOODS.filter(([re]) => re.test(mood)) : [];
  const soundPalette: SoundPalette = locks.soundPalette ?? 'hybrid';
  const length: SongLength = locks.length ?? 'standard';

  // mode
  let mode: BriefMode;
  if (locks.mode) {
    mode = locks.mode;
    locked.push('mode');
    if (facts?.mode && facts.mode !== mode) conflicts.push(`${MODE_NAMES[mode]} statt ${MODE_NAMES[facts.mode]}`);
    else if (!facts?.mode && facts?.modes && !facts.modes.includes(mode)) conflicts.push(`${MODE_NAMES[mode]}, die Referenz ist ${facts.modes.map((m) => MODE_NAMES[m]).join(' oder ')}`);
  } else if (facts?.mode) { mode = facts.mode; fromReference.push('mode'); } else if (facts?.modes) {
    const ws: W<BriefMode> = facts.modes.map((m, i) => [m, moodRules.reduce((x, [, mul]) => x * (mul[m] ?? 1), (card.modes.find(([x]) => x === m)?.[1] ?? 1) * (i === 0 ? 2 : 1))]);
    mode = pickW(R('mode'), ws, surprise);
  } else {
    const ws: W<BriefMode> = card.modes.map(([m, w]) => [m, moodRules.reduce((x, [, mul]) => x * (mul[m] ?? 1), w)]);
    mode = pickW(R('mode'), ws, surprise);
  }
  // key
  let root: number;
  if (locks.key !== undefined && locks.key !== null && locks.key !== '') {
    root = keyFromLock(locks.key);
    locked.push('key');
    if (facts?.key && keyFromLock(facts.key) !== root) conflicts.push(`Grundton ${KEY_NAMES[root]} statt ${facts.key}`);
  } else if (facts?.key) { root = keyFromLock(facts.key); fromReference.push('key'); } else {
    const kw = card.keys ?? DEFAULT_KEY_W;
    root = pickW(R('key'), KEY_NAMES.map((_, i) => [i, kw[i] ?? 0.7] as [number, number]), surprise);
  }
  // time signature
  let timeSig: { num: number; den: number };
  if (locks.timeSig) {
    timeSig = parseTimeSig(locks.timeSig);
    locked.push('timeSig');
  } else {
    const tsPool: W<TimeSigLabel> = card.timeSigs ?? [['4/4', 9]];
    timeSig = parseTimeSig(pickW(R('timeSig'), tsPool, surprise));
  }
  // tempo: triangular around the middle, flatter with more surprise, pushed by the mood
  let tempo: number;
  if (locks.tempo) {
    tempo = Math.max(20, Math.min(400, Math.round(locks.tempo)));
    locked.push('tempo');
    if (facts?.tempo && (tempo < facts.tempo[0] - 3 || tempo > facts.tempo[1] + 3)) conflicts.push(`${tempo} BPM statt ${facts.tempo[0]} bis ${facts.tempo[1]} BPM`);
  } else {
    const r = R('tempo');
    const n = surprise === 'low' ? 3 : surprise === 'medium' ? 2 : 1;
    let u = 0;
    for (let i = 0; i < n; i++) u += r();
    u /= n;
    const bias = moodRules.reduce((b, [, , t]) => b + t, 0);
    u = Math.max(0, Math.min(1, u + bias * 0.5));
    const range = facts?.tempo ?? card.tempo;
    if (facts?.tempo) fromReference.push('tempo');
    tempo = Math.round(range[0] + u * (range[1] - range[0]));
  }
  // swing
  let swing: number;
  if (locks.swing) { swing = Math.max(50, Math.min(75, Math.round(locks.swing))); locked.push('swing'); } else swing = pickW(R('swing'), own?.swing ?? card.swing, surprise);
  // progressions
  // Blues mode sits over dominant chords too (I7 IV7 V7), so it draws from both pools.
  const pool = mode === 'blues' ? [...card.major, ...card.minor] : isMinorMode(mode) ? card.minor : card.major;
  const refProgs = mode === 'blues' ? undefined : own?.progressions?.[isMinorMode(mode) ? 'minor' : 'major'];
  const pr = R('progression');
  let progressions: SongBrief['progressions'];
  // A numeral string from a pool other than the excluded ones, else the fallback.
  const pickFrom = (list: W<string>, not: string[], fallback: string) => {
    const rest = list.filter(([p]) => !not.includes(p));
    return rest.length ? pickW(pr, rest, surprise) : fallback;
  };
  const lockParts = locks.progression?.split(';').map((x) => x.trim()).filter(Boolean) ?? [];
  if (lockParts.length) {
    // A single locked progression is the verse; chorus and bridge still get their own, so sections contrast.
    const chorus = lockParts[1] ?? pickFrom(refProgs?.chorus ?? pool, [lockParts[0]], lockParts[0]);
    const bridge = lockParts[2] ?? pickFrom(refProgs?.bridge ?? pool, [lockParts[0], chorus], chorus);
    progressions = { verse: lockParts[0], chorus, bridge };
    locked.push('progression');
  } else if (facts?.progressions && (!facts.mode || mode === facts.mode)) {
    progressions = { ...facts.progressions };
    fromReference.push('progression');
  } else if (refProgs) {
    const verse = pickW(pr, refProgs.verse, surprise);
    const chorus = pickFrom(refProgs.chorus, [verse], verse);
    const bridge = pickFrom(refProgs.bridge, [verse, chorus], chorus);
    progressions = { verse, chorus, bridge };
    fromReference.push('progression');
  } else {
    const verse = pickW(pr, pool, surprise);
    const rest = pool.filter(([p]) => p !== verse);
    const chorus = rest.length ? pickW(pr, rest, surprise) : verse;
    const rest2 = rest.filter(([p]) => p !== chorus);
    const bridge = rest2.length ? pickW(pr, rest2, surprise) : chorus;
    progressions = { verse, chorus, bridge };
  }
  // harmonic rhythm
  const harmonicRhythm = pickW(R('harmonicRhythm'), card.harmonicRhythms ?? HARMONIC_RHYTHMS, surprise);
  // colour moves: 0 to 2, more with more surprise
  const cr = R('colorChords');
  const nColor = pickW(cr, surprise === 'high' ? [[1, 1], [2, 2.5]] : surprise === 'low' ? [[0, 2], [1, 2]] : [[0, 1], [1, 3], [2, 2]], 'medium');
  const colorMoves = genre === 'techno' || genre === 'hardtechno' ? [] : pickSome(cr, COLOR_MOVES.filter(([m]) => (isMinorMode(mode) ? !/in Dur\b/.test(m) : !/in Moll|Moll-Stück/.test(m))), nColor, surprise);
  // form (respects length: sketch / standard / epic)
  let formText: string;
  if (locks.form) {
    formText = [...(own?.forms ?? []), ...card.forms].find(([f]) => f.toLowerCase().startsWith(locks.form!.toLowerCase()))?.[0] ?? locks.form;
    locked.push('form');
  } else {
    // A 12-bar progression needs 12-bar sections and an 8-bar one needs sections without 12, else the chart breaks off.
    const twelve = Object.values(progressions).some((pg) => pg.trim().split(/\s+/).length === 12);
    const fits = ([f]: [string, number]) => parseForm(f)
      .filter((pt) => !/intro|outro/i.test(pt.name))
      .every((pt) => (pt.bars % 12 === 0) === twelve);
    const all = length === 'sketch' ? own?.sketchForms ?? card.sketchForms ?? SONG_SKETCH : own?.forms ?? card.forms;
    if (own?.forms) fromReference.push('form');
    const fitting = all.filter(fits);
    formText = pickW(R('form'), fitting.length ? fitting : all, surprise);
  }
  const rawParts = parseForm(formText);
  const parts = length === 'epic'
    ? rawParts.map((p, idx) => (idx > 0 && idx < rawParts.length - 1 && p.bars <= 8 ? { ...p, bars: Math.min(32, p.bars * 2) } : p))
    : rawParts;
  const seen: Record<string, number> = {};
  const sections = parts.map((p, i) => {
    const k = progRole(p.name) + p.name.toLowerCase();
    const energy = energyFor(p.name, i, parts.length, seen[k] ?? 0);
    seen[k] = (seen[k] ?? 0) + 1;
    return { name: p.name, bars: p.bars, energy, progression: progRole(p.name) };
  });
  // phrase structure, hook, melodic device, bass approach, texture
  const phraseStructure = pickW(R('phraseStructure'), PHRASE_STRUCTURES, surprise);
  const hr = R('hookArchetype');
  const hook = { rhythm: pickW(hr, HOOK_RHYTHMS, surprise), contour: pickW(hr, HOOK_CONTOURS, surprise) };
  const melodicDevice = pickW(R('melodicDevice'), MELODIC_DEVICES, surprise);
  const bassApproach = pickW(R('bassApproach'), own?.bass ?? card.bass ?? BASS_APPROACHES, surprise);
  const texture = pickW(R('texture'), TEXTURES, surprise);
  // drums
  const dr = R('drumVariant');
  const drums = { variant: Math.floor(dr() * 4), density: Math.round((0.3 + dr() * 0.5) * 100) / 100 };
  // instruments (palette-aware)
  const ir = R('instruments');
  const catalog = opts.catalog ?? null;
  const instruments: SongBrief['instruments'] = [];
  const entryOf = (id: string) => catalog?.find((c) => c.id === id);
  const have = (id: string) => !catalog || !!entryOf(id);
  const nameOf = (id: string) => entryOf(id)?.name ?? id;
  // fx comes last so adding it never shifts the picks of the other roles.
  const pools = own?.instruments ?? card.instruments;
  if (own?.instruments) fromReference.push('instruments');
  for (const role of ['drums', 'bass', 'keys', 'pad', 'lead', 'fx'] as Role[]) {
    const pref = (pools[role] ?? []).filter(have);
    const cand: W<string> = pref.map((id, i) => {
      const e = entryOf(id);
      const baseW = Math.max(0.5, 3 - i * 0.35);
      return [id, e ? baseW * paletteWeight(e, soundPalette) : baseW];
    });
    // Extras from the whole catalogue are a small side door: a reference fingerprint names its own sounds.
    const extras: W<string> = [];
    if (catalog && role !== 'drums' && role !== 'fx' && !(card.strictInstruments && pref.length) && !ref?.fingerprint) {
      const re = ROLE_RE[role as keyof typeof ROLE_RE];
      for (const c of catalog) {
        if (cand.some(([id]) => id === c.id) || c.pads?.length || c.pitched === false) continue;
        const text = `${c.id} ${c.name} ${c.category ?? ''} ${c.description ?? ''}`;
        if (re.test(text)) extras.push([c.id, paletteWeight(c, soundPalette)]);
      }
    }
    if (!cand.length && !extras.length) continue;
    const useExtra = extras.length > 0 && (!cand.length || ir() < EXTRA_SHARE[surprise]);
    const id = pickW(ir, useExtra ? extras : cand, surprise);
    instruments.push({ role, id, name: nameOf(id) });
  }
  // humanize
  const [hv, ht] = pickW(R('humanize'), card.humanize, surprise);
  // transitions at every section boundary
  const tr = R('transitions');
  const transitions: SongBrief['transitions'] = [];
  let bar = 1;
  sections.forEach((sec, i) => {
    if (i > 0) {
      const up = sec.energy > sections[i - 1].energy;
      transitions.push({ into: sec.name, atBar: bar, type: pickW(tr, up ? card.transitions?.big ?? BIG_TRANSITIONS : card.transitions?.small ?? SMALL_TRANSITIONS, surprise) });
    }
    bar += sec.bars;
  });
  // signature moves: 2 or 3 from the genre list and the generic list
  const sr = R('signatureMoves');
  const sigPool: W<string> = [...(own?.signature ?? card.signature).map((x) => [x, own?.signature ? 5 : 2] as [string, number]), ...GENERIC_SIGNATURES.map((x) => [x, 1] as [string, number])];
  const signatureMoves = pickSome(sr, sigPool, surprise === 'high' ? 3 : sr() < 0.5 ? 2 : 3, surprise);

  const lr = R('lyrics');
  const cat = card.category;
  // A named artist's themes win about two times in three; the broad pools keep it from repeating itself.
  const refLyrics = ref?.lyrics;
  const mix = (base: W<string>, mine?: W<string>): W<string> => {
    if (!mine) return base;
    const sum = (l: W<string>) => l.reduce((a, [, w]) => a + w, 0);
    const k = sum(mine) / sum(base) / 2;
    return [...base.map(([v, w]) => [v, w * k] as [string, number]), ...mine];
  };
  const lyricIdea = {
    topic: pickW(lr, mix([...LYRIC_TOPICS, ...(LYRIC_TOPICS_BY[cat] ?? [])], refLyrics?.topics), surprise),
    setting: pickW(lr, mix([...LYRIC_SETTINGS, ...(LYRIC_SETTINGS_BY[cat] ?? [])], refLyrics?.settings), surprise),
    pov: pickW(lr, LYRIC_POV.map(([v, w]) => [v, w * (LYRIC_POV_BY[cat]?.[v] ?? 1)] as [string, number]), surprise),
    tone: pickW(lr, mix(LYRIC_TONES, refLyrics?.tones), surprise),
  };

  const sub = (label: string) => deriveSeed(s, label);
  return {
    version: 1, seed: s, ...(Object.keys(salts).length ? { salts } : {}), locked, surprise,
    genre, genreName: card.name, beatGenre: card.beatGenre, mood, reference: opts.reference?.trim() || null,
    soundPalette, length,
    key: { root, name: KEY_NAMES[root] }, mode, timeSig, tempo, swing, progressions, harmonicRhythm, colorMoves,
    form: { name: sections.map((sec) => `${sec.name} ${sec.bars}`).join(', '), sections },
    phraseStructure, hook, melodicDevice, bassApproach, texture, drums, instruments,
    humanize: { velocity: hv, timingMs: ht }, transitions, signatureMoves, lyricIdea,
    ...(fromReference.length ? { fromReference } : {}), ...(conflicts.length ? { conflicts } : {}),
    seeds: { drums: sub('drums'), bass: sub('bass'), chords: sub('chords'), melody: sub('melody'), humanize: sub('humanize'), fills: sub('fills') },
  };
}

/** New random 31-bit seed (for the dice and the "random" mode). */
export const randomSeed = () => Math.floor(Math.random() * 0x7fffffff) + 1;

const swingWord = (p: number) => (p <= 50 ? 'gerade' : p <= 54 ? 'leicht gelockert' : p <= 58 ? 'locker' : p <= 62 ? 'lässig' : 'Triolen-Shuffle');

/** The brief as text for Claude (German, with chord names and bar numbers). */
export function formatBrief(b: SongBrief): string {
  const ref = referenceStyle(b.reference);
  const own = ref && ref.genre === b.genre ? ref : null;
  const groove = own?.groove ? { label: own.label ?? b.reference, text: own.groove } : CARDS[b.genre]?.groove ? { label: b.genreName, text: CARDS[b.genre].groove } : null;
  const keyName = `${pcName(b.key.root, [5, 10, 3, 8, 1].includes(b.key.root))} ${MODE_NAMES[b.mode]}`;
  const prog = (p: string) => `${p} (${romanToNames(p, b.key.root, b.mode)})`;
  let bar = 1;
  const form = b.form.sections.map((s) => { const t = `Takt ${bar}: ${s.name} ${s.bars} T., Energie ${s.energy}, ${s.progression === 'verse' ? 'Strophen' : s.progression === 'chorus' ? 'Chorus' : 'Bridge'}-Folge`; bar += s.bars; return t; });
  const lines = [
    `Song-Brief (Seed ${b.seed}${b.salts && Object.keys(b.salts).length ? `, neu gewürfelt: ${Object.keys(b.salts).join(', ')}` : ''}, Überraschung ${b.surprise}${b.locked.length ? `, fest: ${b.locked.join(', ')}` : ''})`,
    `Genre: ${b.genreName}${b.beatGenre ? ` (generate_beat: ${b.beatGenre})` : ''}${b.mood ? `, Stimmung: ${b.mood}` : ''}${b.reference ? `, Referenz: ${b.reference}` : ''} | Klangwelt: ${PALETTE_NAMES[b.soundPalette]} | Umfang: ${b.length}`,
    `Tonart: ${keyName}. Taktart: ${b.timeSig.num}/${b.timeSig.den}. Tempo: ${b.tempo} BPM. Swing: ${b.swing} % (${swingWord(b.swing)}, Projekt-Swing ${Math.round(Math.max(0, (b.swing - 50) / 25) * 100) / 100})`,
    `Akkordfolgen: Strophe ${prog(b.progressions.verse)}; Chorus ${prog(b.progressions.chorus)}; Bridge/Break ${prog(b.progressions.bridge)}`,
    `Harmonischer Rhythmus: ${b.harmonicRhythm}`,
    `Farbe: ${b.colorMoves.length ? b.colorMoves.join('; ') : 'keine (bewusst schlicht, Spannung über Rhythmus und Klang)'}`,
    `Form (${b.form.sections.reduce((n, s) => n + s.bars, 0)} Takte):`, ...form.map((f) => `  ${f}`),
    `Phrasenbau: ${b.phraseStructure}`,
    `Hook: Rhythmus ${b.hook.rhythm}; Kontur ${b.hook.contour}`,
    `Melodie-Technik: ${b.melodicDevice}`,
    `Bass-Konzept: ${b.bassApproach}`,
    `Textur: ${b.texture}`,
    `Drums: Variante ${b.drums.variant}, Dichte ${b.drums.density}. Humanize: Velocity ±${b.humanize.velocity}, Timing ${b.humanize.timingMs} ms (Kick und Snare auf dem Raster)`,
    `Instrumente: ${b.instruments.map((i) => `${i.role} ${i.id}${i.name !== i.id ? ` (${i.name})` : ''}`).join(', ') || 'frei wählen'}`,
    `Übergänge: ${b.transitions.map((t) => `Takt ${t.atBar} in ${t.into}: ${t.type}`).join('; ') || 'keine'}`,
    `Signature Moves: ${b.signatureMoves.join('; ')}`,
    ...(b.form.sections.length > 1 ? [`Schluss: ${b.form.sections[b.form.sections.length - 1].name} endet bewusst, mit einem Schlussakkord und Crash auf der Eins und danach Stille oder mit Ausblenden, nicht mitten im Loop.`] : []),
    ...(b.reference ? [ref?.vocals === 'rap'
      ? `Gesang (Referenz ${b.reference}): Der Song bekommt Text mit Gesangsmelodie, außer der Nutzer will ausdrücklich ein Instrumental. Strophen gerappt (write_lyrics style "Gesang + Rap", delivery je Teil, Melodie nahe der Sprechstimme), Hook gesungen oder als Sprechchor. write_lyrics mit melody_track true, lange Texte in Etappen (mode "replace" für die ersten Teile, dann "update_section"), danach review_lyrics und setup_vocals.`
      : `Gesang (Referenz ${b.reference}): Der Song bekommt Text mit Gesangsmelodie, außer der Nutzer will ausdrücklich ein Instrumental. write_lyrics mit melody_track true, lange Texte in Etappen (mode "replace" für die ersten Teile, dann "update_section"), danach review_lyrics und setup_vocals.`] : []),
    ...(b.lyricIdea ? [`Text-Idee (wenn der Nutzer kein Thema nennt): Thema „${b.lyricIdea.topic}“; Ort „${b.lyricIdea.setting}“; Perspektive ${b.lyricIdea.pov}; Haltung ${b.lyricIdea.tone}. Keine Standardbilder wie Küche, Kühlschrank, Kartons, Nacht, Regen, Neonlicht, Kasse, Kiosk, Schicht, Zählen, Uhrzeiten wie sechs Uhr oder nach Haus, außer der Nutzer will sie; Details aus genau diesem Ort.`] : []),
    ...(groove ? [`Groove ${groove.label}: ${groove.text}`] : []),
    ...(b.timeSig.num !== 4 || b.timeSig.den !== 4
      ? [`Taktart-Raster: ${METER_GROOVES[`${b.timeSig.num}/${b.timeSig.den}`] ?? `${b.timeSig.num}/${b.timeSig.den} in klare 2er- und 3er-Gruppen teilen, Akzent auf jeden Gruppenanfang`} Die 4/4-Raster der Groove-Zeile sinngemäß darauf übertragen.`]
      : []),
    ...(CARDS[b.genre]?.mix ? [`Mix ${b.genreName}: ${CARDS[b.genre].mix}`] : []),
    ...(b.reference ? [`Referenz ${b.reference}: ${ref?.fingerprint ?? 'Schreib vor dem ersten Ton ihren Fingerabdruck auf (Tempo, Groove-Raster, Bass-Rhythmus, jede Gitarren- oder Keys-Stimme, Klänge, Effekte, Gesang, Mix).'} Wo der Brief der Referenz widerspricht, gewinnt die Referenz.`] : []),
    ...(b.reference && ref?.parts ? [`Stimmen je Teil (${b.reference}): ${ref.parts}`] : []),
    ...(b.fromReference?.length ? [`Aus der Referenz übernommen: ${b.fromReference.map((d) => ({ key: 'Grundton', mode: 'Modus', tempo: 'Tempobereich', progression: 'Akkordfolgen', form: 'Form', instruments: 'Instrumente' }[d] ?? d)).join(', ')}.`] : []),
    ...(b.conflicts?.length ? [`Konflikt mit Referenz ${b.reference}: ${b.conflicts.join('; ')}. Die festgehaltenen Werte widersprechen der Referenz. Nimm die Werte der Referenz (plan_song ohne diese locks), außer der Nutzer hat es ausdrücklich so verlangt.`] : []),
    `Sub-Seeds: drums ${b.seeds.drums}, bass ${b.seeds.bass}, chords ${b.seeds.chords}, melody ${b.seeds.melody}, humanize ${b.seeds.humanize}, fills ${b.seeds.fills}`,
  ];
  return lines.join('\n');
}

/** One line for the studio context. */
export function briefLine(b: SongBrief): string {
  return `Song-Brief: Seed ${b.seed}, ${b.genreName}, ${KEY_NAMES[b.key.root]} ${MODE_NAMES[b.mode]}, ${b.timeSig.num}/${b.timeSig.den}, ${b.tempo} BPM, Swing ${b.swing} %, Strophe ${b.progressions.verse}, Chorus ${b.progressions.chorus}, Form ${b.form.sections.map((s) => `${s.name} ${s.bars}`).join(' ')}. Signature: ${b.signatureMoves.join('; ')}`;
}

/** Validates a stored brief (project files): returns it when it looks sound, else null. */
export function parseSongBrief(v: unknown): SongBrief | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const b = v as Record<string, unknown>;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  const key = b.key as Record<string, unknown> | undefined;
  const prog = b.progressions as Record<string, unknown> | undefined;
  const form = b.form as Record<string, unknown> | undefined;
  if (!num(b.seed) || typeof b.genre !== 'string' || !key || !num(key.root) || !(BRIEF_MODES as readonly unknown[]).includes(b.mode)
    || !num(b.tempo) || !num(b.swing) || !prog || typeof prog.verse !== 'string' || !form || !Array.isArray(form.sections)) return null;
  const strs = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
  const seeds = (b.seeds ?? {}) as Record<string, unknown>;
  const seedOf = (k: string) => (num(seeds[k]) ? (seeds[k] as number) : deriveSeed(b.seed as number, k));
  const root = (((Math.round(key.root as number)) % 12) + 12) % 12;
  const ts = b.timeSig as Record<string, unknown> | undefined;
  const timeSig = ts && num(ts.num) && num(ts.den) ? { num: Math.max(1, Math.min(16, Math.round(ts.num as number))), den: [2, 4, 8, 16].includes(ts.den as number) ? (ts.den as number) : 4 } : { num: 4, den: 4 };
  const soundPalette: SoundPalette = (SOUND_PALETTES as readonly unknown[]).includes(b.soundPalette) ? (b.soundPalette as SoundPalette) : 'hybrid';
  const length: SongLength = (SONG_LENGTHS as readonly unknown[]).includes(b.length) ? (b.length as SongLength) : 'standard';
  const lyric = b.lyricIdea && typeof b.lyricIdea === 'object' ? (b.lyricIdea as Record<string, unknown>) : null;
  return {
    version: 1,
    seed: (b.seed as number) >>> 0,
    ...(b.salts && typeof b.salts === 'object' ? { salts: b.salts as SongBrief['salts'] } : {}),
    locked: strs(b.locked).filter((d): d is Dimension => (DIMENSIONS as readonly string[]).includes(d)),
    surprise: b.surprise === 'low' || b.surprise === 'high' ? b.surprise : 'medium',
    genre: b.genre,
    genreName: typeof b.genreName === 'string' ? b.genreName : briefGenreName(b.genre),
    beatGenre: typeof b.beatGenre === 'string' && b.beatGenre in GENRE_PROFILES ? (b.beatGenre as GenreId) : null,
    mood: typeof b.mood === 'string' ? b.mood : null,
    reference: typeof b.reference === 'string' ? b.reference : null,
    soundPalette,
    length,
    key: { root, name: KEY_NAMES[root] },
    mode: b.mode as BriefMode,
    timeSig,
    tempo: Math.max(20, Math.min(400, b.tempo as number)),
    swing: Math.max(50, Math.min(75, b.swing as number)),
    progressions: { verse: prog.verse as string, chorus: typeof prog.chorus === 'string' ? prog.chorus : (prog.verse as string), bridge: typeof prog.bridge === 'string' ? prog.bridge : (prog.verse as string) },
    harmonicRhythm: typeof b.harmonicRhythm === 'string' ? b.harmonicRhythm : '1 Akkord pro Takt',
    colorMoves: strs(b.colorMoves),
    form: {
      name: typeof form.name === 'string' ? form.name : '',
      sections: (form.sections as unknown[]).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').map((x) => ({
        name: typeof x.name === 'string' ? x.name : 'Teil', bars: num(x.bars) ? Math.max(1, Math.min(64, Math.round(x.bars as number))) : 8,
        energy: num(x.energy) ? Math.max(1, Math.min(10, x.energy as number)) : 5,
        progression: x.progression === 'chorus' || x.progression === 'bridge' ? x.progression : 'verse',
      })),
    },
    phraseStructure: typeof b.phraseStructure === 'string' ? b.phraseStructure : 'Period (Frage-Antwort)',
    hook: { rhythm: typeof (b.hook as Record<string, unknown>)?.rhythm === 'string' ? (b.hook as Record<string, string>).rhythm : '', contour: typeof (b.hook as Record<string, unknown>)?.contour === 'string' ? (b.hook as Record<string, string>).contour : '' },
    melodicDevice: typeof b.melodicDevice === 'string' ? b.melodicDevice : 'Motiv-Sequenz',
    bassApproach: typeof b.bassApproach === 'string' ? b.bassApproach : 'Root-Locked',
    texture: typeof b.texture === 'string' ? b.texture : 'Kontrastreich',
    drums: { variant: num((b.drums as Record<string, unknown>)?.variant) ? (b.drums as Record<string, number>).variant : 0, density: num((b.drums as Record<string, unknown>)?.density) ? (b.drums as Record<string, number>).density : 0.5 },
    instruments: Array.isArray(b.instruments) ? (b.instruments as unknown[]).filter((x): x is { role: string; id: string; name: string } => !!x && typeof (x as Record<string, unknown>).id === 'string').map((x) => ({ role: String(x.role ?? ''), id: x.id, name: String(x.name ?? x.id) })) : [],
    humanize: { velocity: num((b.humanize as Record<string, unknown>)?.velocity) ? (b.humanize as Record<string, number>).velocity : 0.08, timingMs: num((b.humanize as Record<string, unknown>)?.timingMs) ? (b.humanize as Record<string, number>).timingMs : 0 },
    transitions: Array.isArray(b.transitions) ? (b.transitions as unknown[]).filter((x): x is { into: string; atBar: number; type: string } => !!x && typeof (x as Record<string, unknown>).type === 'string').map((x) => ({ into: String(x.into ?? ''), atBar: Number(x.atBar) || 1, type: x.type })) : [],
    signatureMoves: strs(b.signatureMoves),
    ...(lyric && typeof lyric.topic === 'string' && typeof lyric.setting === 'string' ? { lyricIdea: { topic: lyric.topic, setting: lyric.setting, pov: String(lyric.pov ?? ''), tone: String(lyric.tone ?? '') } } : {}),
    ...(strs(b.fromReference).length ? { fromReference: strs(b.fromReference) } : {}),
    ...(strs(b.conflicts).length ? { conflicts: strs(b.conflicts) } : {}),
    seeds: { drums: seedOf('drums'), bass: seedOf('bass'), chords: seedOf('chords'), melody: seedOf('melody'), humanize: seedOf('humanize'), fills: seedOf('fills') },
  };
}
