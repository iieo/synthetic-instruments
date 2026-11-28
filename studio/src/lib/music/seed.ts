// Creative seed: one song seed, one independent random stream per dimension, weighted rolls from genre
// tables. Locking or rerolling one dimension leaves every other dimension unchanged. Pure, runs in Node.
import { GENRE_PROFILES } from '../beatgen/genres';
import { deriveSeed, mulberry32, type Rng } from '../beatgen/rng';
import type { GenreId } from '../beatgen/types';
import { parseRoman, pcName } from './harmony';

export const DIMENSIONS = [
  'genre', 'key', 'mode', 'tempo', 'swing', 'progression', 'colorChords', 'form', 'hookArchetype',
  'drumVariant', 'instruments', 'humanize', 'transitions', 'signatureMoves',
] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export type Surprise = 'low' | 'medium' | 'high';
export const BRIEF_MODES = ['major', 'minor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'harmonicMinor'] as const;
export type BriefMode = (typeof BRIEF_MODES)[number];

const MODE_NAMES: Record<BriefMode, string> = {
  major: 'Dur (Ionisch)', minor: 'Moll (Äolisch)', dorian: 'Dorisch', phrygian: 'Phrygisch', lydian: 'Lydisch', mixolydian: 'Mixolydisch', harmonicMinor: 'Harmonisch Moll',
};
const MINORISH: BriefMode[] = ['minor', 'dorian', 'phrygian', 'harmonicMinor'];
export const isMinorMode = (m: BriefMode) => MINORISH.includes(m);

type W<T> = [T, number][];

export interface CatalogEntry { id: string; name: string; category?: string; description?: string; pitched?: boolean; pads?: string[] }

interface GenreCard {
  name: string;
  beatGenre: GenreId | null;
  tempo: [number, number];
  swing: W<number>;
  modes: W<BriefMode>;
  /** Pitch class weights; missing = flat with the usual producer keys a bit more likely. */
  keys?: Partial<Record<number, number>>;
  major: W<string>;
  minor: W<string>;
  forms: W<string>;
  signature: string[];
  instruments: Partial<Record<Role, string[]>>;
  humanize: W<[number, number]>;
}

type Role = 'drums' | 'bass' | 'keys' | 'pad' | 'lead' | 'fx';

const EDM_FORMS: W<string> = [
  ['Intro 16, Build 8, Drop 16, Breakdown 16, Build 8, Drop 16, Outro 16', 3],
  ['Intro 16, Break 16, Build 8, Drop 16, Break 16, Build 8, Drop 32, Outro 16', 2],
  ['Intro 32, Drop 32, Breakdown 16, Build 8, Drop 32, Outro 32', 1],
];
const SONG_FORMS: W<string> = [
  ['Intro 8, Verse 16, Chorus 8, Verse 16, Chorus 8, Bridge 8, Chorus 16, Outro 8', 3],
  ['Intro 4, Verse 8, Pre 4, Chorus 8, Verse 8, Pre 4, Chorus 8, Bridge 8, Chorus 16, Outro 4', 2],
  ['Chorus 8, Verse 16, Chorus 8, Verse 8, Bridge 8, Chorus 16, Outro 4', 1],
];
const POP_MAJOR: W<string> = [['I V vi IV', 4], ['vi IV I V', 3], ['I vi IV V', 2], ['IV V vi I', 2], ['I IV vi V', 1], ['I iii IV V', 1]];
const POP_MINOR: W<string> = [['i VI III VII', 3], ['i iv VI V', 2], ['i VI VII i', 1], ['VI VII i i', 1], ['i VII VI VII', 1]];
const SW_STRAIGHT: W<number> = [[50, 5], [54, 2]];
const HUM_TIGHT: W<[number, number]> = [[[0.05, 0], 3], [[0.08, 2], 2], [[0.1, 3], 1]];
const HUM_LOOSE: W<[number, number]> = [[[0.1, 4], 2], [[0.14, 6], 2], [[0.12, 8], 1]];

/** Progressions of the beat generator's profile, weight 1 each. */
const fromProfile = (g: GenreId, kind: 'major' | 'minor'): W<string> => GENRE_PROFILES[g].progressions[kind].map((p) => [p.join(' '), 1]);
const tempoOf = (g: GenreId): [number, number] => [...GENRE_PROFILES[g].bpmRange] as [number, number];

const CARDS: Record<string, GenreCard> = {
  pop: {
    name: 'Pop', beatGenre: 'pop', tempo: [100, 128], swing: SW_STRAIGHT,
    modes: [['major', 4], ['minor', 3], ['mixolydian', 1], ['dorian', 1], ['lydian', 0.5]],
    major: POP_MAJOR, minor: POP_MINOR, forms: SONG_FORMS,
    signature: ['Post-Chorus mit kurzem Synth- oder Vocal-Chop-Hook', 'Letzter Chorus mit Lift (Gegenmelodie oder Rückung)', 'Pre-Chorus auf einem Orgelpunkt (Pedal) über IV'],
    instruments: { drums: ['drums', 'drum-machine'], bass: ['bass', 'sub808', 'fm-synth'], keys: ['piano', 'epiano', 'chord-stab'], lead: ['pluck', 'supersaw', 'vox'], pad: ['string-machine', 'supersaw'] },
    humanize: HUM_TIGHT,
  },
  rock: {
    name: 'Rock', beatGenre: 'pop', tempo: [100, 150], swing: [[50, 6], [54, 1]],
    modes: [['major', 3], ['mixolydian', 3], ['minor', 3]],
    major: [['I bVII IV', 3], ['I IV V', 3], ['I V IV', 1], ['I7 bVII IV I7', 1], ['I bIII IV', 1]],
    minor: [['i VII VI', 3], ['i VI VII', 2], ['i iv VII i', 1]],
    forms: [['Intro 8, Verse 16, Chorus 8, Verse 16, Chorus 8, Solo 16, Chorus 16, Outro 4', 3], ['Intro 4, Verse 16, Pre 8, Chorus 16, Verse 16, Chorus 16, Bridge 8, Chorus 16', 2]],
    signature: ['Powerchords (Grundton und Quinte) im Chorus, offene Akkorde in der Strophe', 'Tom-Fill in jeden Chorus', 'Riff in der Strophe, das im Solo-Teil rhythmisch versetzt wiederkommt'],
    instruments: { drums: ['drums', 'virtuosity-drums'], bass: ['bass'], keys: ['electric-guitar', 'tonewheel-organ', 'piano'], lead: ['electric-guitar', 'green-guitar'], pad: ['tonewheel-organ', 'string-ensemble'] },
    humanize: HUM_LOOSE,
  },
  trap: {
    name: 'Trap', beatGenre: 'trap', tempo: [130, 150], swing: [[50, 6]],
    modes: [['minor', 4], ['phrygian', 2], ['harmonicMinor', 2]],
    keys: { 1: 2, 5: 2, 7: 2, 9: 2, 2: 1.5, 4: 1.5, 6: 1.5 },
    major: [['vi IV I V', 1]], minor: [['i VI', 3], ['i iv VI V', 2], ['i VI III VII', 2], ['i', 1], ['i bII', 1], ['i iv', 2], ['i VII VI V', 1]],
    forms: [['Intro 8, Hook 16, Verse 16, Hook 16, Verse 16, Hook 16, Outro 8', 3], ['Intro 4, Verse 16, Hook 8, Verse 16, Hook 8, Bridge 8, Hook 16', 1]],
    signature: ['1 bis 2 Takte nur 808 und Hook vor dem Hook-Einsatz', 'Hi-Hat-Muster wechselt pro Teil (Achtel, Triolen-Rolls, 3-3-2)', '808 gleitet am Phrasenende eine Quarte nach oben', 'Drill-Hats 3-3-2 nur im zweiten Verse'],
    instruments: { drums: ['drums', 'drum-machine'], bass: ['sub808'], keys: ['piano', 'bells', 'music-box'], lead: ['bells', 'pluck', 'flute', 'vsco-flute'], pad: ['string-ensemble', 'vox', 'vsco-cellos'] },
    humanize: HUM_TIGHT,
  },
  house: {
    name: 'House', beatGenre: 'house', tempo: [120, 128], swing: [[54, 3], [56, 3], [58, 1], [50, 1]],
    modes: [['minor', 3], ['dorian', 3], ['major', 1]],
    major: [['ii7 V7 Imaj7', 2], ['Imaj7 vi7 ii7 V7', 1], ['IVmaj7 V7 iii7 vi7', 1]],
    minor: [['i7 iv7', 4], ['i7 VImaj7 VII', 2], ['i9 iv9', 2], ['i7 III VII iv7', 1]],
    forms: [['Intro 16, Break 16, Build 8, Drop 16, Break 16, Build 8, Drop 32, Outro 16', 3], ['Intro 32, Drop 32, Break 16, Build 8, Drop 32, Outro 32', 1]],
    signature: ['Akkord-Stabs auf den Offbeats mit Filter-Automation über 16 Takte', 'Vocal-Chop als Hook', 'Ride kommt erst ab Takt 17 dazu', 'Bass synkopiert zwischen den Kicks (Grundton, Quinte, Oktave)'],
    instruments: { drums: ['drums', 'drum-machine'], bass: ['rolling-bass', 'bass', 'fm-synth'], keys: ['chord-stab', 'epiano', 'tonewheel-organ'], lead: ['pluck', 'vox', 'rave'], pad: ['string-machine', 'supersaw'] },
    humanize: HUM_TIGHT,
  },
  'deep-house': {
    name: 'Deep House', beatGenre: 'deep-house', tempo: [118, 124], swing: [[54, 2], [56, 3], [58, 2]],
    modes: [['minor', 2], ['dorian', 4]],
    major: [['ii9 V9 Imaj9', 2], ['IVmaj7 iii7', 1]], minor: [['i9 iv9', 4], ['i7 VImaj7', 2], ['i9 VII III iv7', 1]],
    forms: [['Intro 16, Break 16, Build 8, Drop 16, Break 16, Build 8, Drop 32, Outro 16', 2], ['Intro 32, Groove 32, Break 16, Groove 32, Outro 32', 2]],
    signature: ['Gehaltene m9-Akkorde, deren Tiefpass langsam aufgeht', 'Rim-Muster als Euklid-Rhythmus E(5,16)', 'Bass mit langen Noten und einem Slide pro Phrase'],
    instruments: { drums: ['drums', 'drum-machine'], bass: ['bass', 'rolling-bass', 'fm-synth'], keys: ['epiano', 'chord-stab', 'tonewheel-organ'], lead: ['vox', 'pluck', 'weresax'], pad: ['string-machine', 'vox'] },
    humanize: HUM_TIGHT,
  },
  techno: {
    name: 'Techno', beatGenre: 'techno', tempo: [125, 135], swing: [[50, 3], [54, 2], [58, 1], [62, 0.5]],
    modes: [['minor', 3], ['phrygian', 3], ['dorian', 1]],
    major: [['I', 1]], minor: [['i', 4], ['i bII', 2], ['i VII', 2], ['i iv', 1]],
    forms: [['Intro 32, Groove 32, Break 16, Peak 32, Outro 32', 3], ['Intro 16, Groove 32, Groove 32, Break 16, Peak 32, Outro 16', 1]],
    signature: ['Ein Synth-Riff, dessen Cutoff und Resonanz sich über 32 Takte entwickeln', 'Percussion auf Euklid-Rhythmen E(3,8), E(5,16), E(7,16), gegeneinander rotiert', 'Zwei Hi-Hat-Schichten mit unterschiedlichem Swing'],
    instruments: { drums: ['techno-kick', 'drum-machine', 'metal'], bass: ['acid', 'rolling-bass', 'reese'], keys: ['chord-stab', 'rave'], lead: ['acid', 'west-coast', 'rave'], pad: ['string-machine'] },
    humanize: HUM_TIGHT,
  },
  hardtechno: {
    name: 'Hardtechno', beatGenre: 'hardtechno', tempo: tempoOf('hardtechno'), swing: SW_STRAIGHT,
    modes: [['phrygian', 3], ['minor', 3]], major: fromProfile('hardtechno', 'major'), minor: [...fromProfile('hardtechno', 'minor'), ['i bII', 2]],
    forms: [['Intro 16, Groove 32, Break 16, Build 8, Peak 32, Outro 16', 3]],
    signature: ['Rumble-Kick mit verzerrtem Nachhall statt Bass', 'Metallische Percussion auf E(5,16)', 'Ein Takt komplett ohne Kick vor dem Peak'],
    instruments: { drums: ['techno-kick', 'drum-machine', 'metal'], bass: ['techno-kick', 'reese'], keys: ['rave'], lead: ['rave', 'acid'], pad: ['string-machine'] },
    humanize: HUM_TIGHT,
  },
  lofi: {
    name: 'Lo-fi Hip-Hop', beatGenre: 'lofi', tempo: [72, 88], swing: [[56, 2], [58, 3], [62, 2]],
    modes: [['major', 2], ['dorian', 3], ['minor', 2]],
    major: [['ii7 V7 Imaj7', 3], ['Imaj7 vi7 ii7 V7', 3], ['IVmaj7 iii7 vi7', 2], ['Imaj7 IVmaj7', 2]],
    minor: [['i7 iv7', 2], ['iiø7 V7 i7', 2], ['i9 VImaj7', 2]],
    forms: [['Intro 4, A 8, B 8, A 8, B 8, Outro 4', 3], ['Intro 8, A 16, B 8, A 16, Outro 8', 2]],
    signature: ['Oberste Akkordstimme bleibt fast liegen (9 und 13 oben)', 'Tiefpass auf Intro und Outro', 'Ghost-Snares und eine leicht späte Snare', 'Vinyl-artiges Rauschen oder Tape-Wackeln als Ear Candy'],
    instruments: { drums: ['breakbeat', 'drums'], bass: ['bass', 'meatbass', 'contrabass'], keys: ['epiano', 'piano', 'upright-piano-kw', 'vcsl-vibraphone'], lead: ['vsco-flute', 'weresax', 'guitar', 'vibraphone'], pad: ['string-machine', 'vsco-cellos'] },
    humanize: HUM_LOOSE,
  },
  'boom-bap': {
    name: 'Boom Bap', beatGenre: 'boom-bap', tempo: [80, 95], swing: [[56, 2], [58, 3], [62, 2]],
    modes: [['minor', 3], ['dorian', 3]], major: fromProfile('boom-bap', 'major'), minor: fromProfile('boom-bap', 'minor'),
    forms: [['Intro 4, Verse 16, Hook 8, Verse 16, Hook 8, Outro 4', 3]],
    signature: ['Sample-artiger Akkord-Loop mit einem Akkord, der im Hook ausgetauscht wird', 'Kick-Muster x.....x...x..... mit einer verschobenen Kick im zweiten Takt', 'Scratch- oder Stab-Akzent am Phrasenende'],
    instruments: { drums: ['breakbeat', 'drums'], bass: ['bass', 'meatbass'], keys: ['piano', 'epiano', 'honky-tonk'], lead: ['weresax', 'vsco-trumpet', 'vibraphone'], pad: ['string-ensemble', 'vsco-violins'] },
    humanize: HUM_LOOSE,
  },
  synthwave: {
    name: 'Synthwave', beatGenre: 'synthwave', tempo: [80, 118], swing: [[50, 6]],
    modes: [['minor', 5], ['major', 1], ['phrygian', 0.5]],
    keys: { 9: 3, 4: 3, 6: 3, 0: 3, 2: 1.5, 7: 1.5, 5: 1.5 },
    major: [['I V vi IV', 2], ['bVI bVII I', 1]], minor: [['i VI III VII', 4], ['i VI VII', 2], ['i bII', 1], ['i iv VI V', 1]],
    forms: [['Intro 8, Verse 16, Pre 8, Chorus 16, Verse 16, Chorus 16, Break 8, Solo 16, Chorus 16, Outro 8', 3]],
    signature: ['Arpeggio in Sechzehnteln mit Ping-Pong-Delay', 'Gated-Reverb-Snare, Tom-Fill in jeden Chorus', 'Schluss-Lift bVI bVII I in Dur', 'Bass in Oktav-Achteln'],
    instruments: { drums: ['drums', 'delta-drums'], bass: ['fm-synth', 'reese', 'bass'], keys: ['supersaw', 'string-machine'], lead: ['supersaw', 'homecomputer-synth'], pad: ['string-machine', 'supersaw'] },
    humanize: HUM_TIGHT,
  },
  rnb: {
    name: 'R&B / Neo-Soul', beatGenre: null, tempo: [65, 95], swing: [[54, 2], [56, 3], [60, 2]],
    modes: [['major', 3], ['dorian', 3], ['minor', 1]],
    major: [['ii9 V13 Imaj9 vi9', 3], ['Imaj7 IVmaj7', 3], ['IVmaj9 iv9 iii7 vi9', 2], ['iv9 bVII13 Imaj9', 1], ['ii9 bII9 Imaj9', 1]],
    minor: [['i9 iv9', 2], ['i7 VImaj7 VII', 1]],
    forms: [['Intro 4, Verse 16, Pre 4, Chorus 8, Verse 16, Pre 4, Chorus 8, Bridge 8, Chorus 8, Outro 8', 3]],
    signature: ['Gemeinsamer Ton oben über alle Akkorde gehalten', 'Chromatische Slides im Bass vor Akkordwechseln', 'Geborgte iv9 vor der Tonika (Backdoor)'],
    instruments: { drums: ['drums', 'drum-machine'], bass: ['bass', 'sub808'], keys: ['epiano', 'tonewheel-organ', 'piano'], lead: ['vox', 'weresax', 'pluck'], pad: ['string-ensemble', 'vox'] },
    humanize: HUM_LOOSE,
  },
  dnb: {
    name: "Drum'n'Bass", beatGenre: 'dnb', tempo: [170, 176], swing: [[50, 3], [54, 3]],
    modes: [['minor', 4], ['dorian', 1]],
    major: fromProfile('dnb', 'major'), minor: [['i7 VImaj7 iv7 v7', 3], ['i VI', 2], ['i iv', 1], ['i VII VI VII', 1]],
    forms: [['Intro 32, Drop 32, Breakdown 16, Build 8, Drop 32, Outro 32', 3], ['Intro 16, Drop 32, Break 16, Drop 32, Outro 16', 1]],
    signature: ['Zweite Kick pro Takt wandert um einen Step (Roller)', 'Halftime-Teil mit Snare nur auf 3', 'Reese eine Oktave über dem Sub, nur in den Drops'],
    instruments: { drums: ['breakbeat', 'drums'], bass: ['reese', 'sub808', 'wobble-bass'], keys: ['epiano', 'piano'], lead: ['vox', 'pluck', 'supersaw'], pad: ['string-machine', 'vsco-violins'] },
    humanize: HUM_TIGHT,
  },
  ambient: {
    name: 'Ambient', beatGenre: null, tempo: [60, 90], swing: [[50, 1]],
    modes: [['lydian', 3], ['major', 2], ['dorian', 1], ['minor', 1]],
    major: [['Imaj7 II', 2], ['Iadd9 IVmaj7', 2], ['Imaj7 vi7', 1], ['I', 2]], minor: [['i9 VImaj7', 2], ['i III', 1]],
    forms: [['Enter 16, Evolve 32, Peak 16, Leave 16', 3], ['Drone 16, A 32, B 32, A 16, Fade 16', 1]],
    signature: ['Orgelpunkt auf 1 unter langsam wechselnden Akkorden', 'Alle 30 Sekunden eine kleine Änderung (Filter, Verstimmung, ein Ton wandert einen Halbton)', 'Drei-Ton-Motiv mit langen Pausen'],
    instruments: { drums: [], bass: ['vsco-cellos', 'cello', 'sub808'], keys: ['piano', 'celesta', 'glass-harmonica'], lead: ['glass-harmonica', 'music-box', 'handpan', 'shakuhachi'], pad: ['string-ensemble', 'vsco-cellos', 'ondes', 'vox'] },
    humanize: HUM_LOOSE,
  },
};

for (const g of ['breakbeat', 'reggaeton', 'afrobeats', 'hardstyle', 'chiptune', 'eurodance'] as GenreId[]) {
  const p = GENRE_PROFILES[g];
  CARDS[g] = {
    name: p.name, beatGenre: g, tempo: tempoOf(g), swing: [[Math.round(50 + p.swing[0] * 25), 2], [Math.round(50 + p.swing[1] * 25), 1]],
    modes: [[p.defaultScale === 'major' ? 'major' : 'minor', 3], [p.defaultScale === 'major' ? 'minor' : 'major', 1], ['dorian', 1]],
    major: fromProfile(g, 'major'), minor: fromProfile(g, 'minor'),
    forms: ['breakbeat', 'hardstyle', 'eurodance'].includes(g) ? EDM_FORMS : g === 'chiptune' ? [['Intro 4, A 16, B 16, A 16, Bridge 8, A 16, Outro 4', 1]] : SONG_FORMS,
    signature: {
      breakbeat: ['Gechoppter Break, der im zweiten Drop neu angeordnet wird', 'Bass-Stabs auf den Lücken des Breaks'],
      reggaeton: ['Dembow-Snare auf 1.1.4, 1.2.3, 1.3.4, 1.4.3', 'Ein Takt nur Dembow und Vocal vor dem Chorus'],
      afrobeats: ['Log-Drum-artiger Bass mit Slides', 'Conga- und Shaker-Schichten auf Euklid-Rhythmen', 'Gitarren-Licks in den Lücken der Melodie'],
      hardstyle: ['Reverse-Bass-Kick im Drop', 'Melodischer Break mit Supersaw-Hymne', 'Ein Beat Stille vor dem Drop'],
      chiptune: ['Arpeggio statt Akkordblöcke', 'Pulsbreite wechselt pro Teil', 'Noise-Snare-Roll vor jedem Teil'],
      eurodance: ['Offbeat-Bass in Oktaven', 'Piano-Stabs im Chorus', 'Rave-Stab-Hook'],
    }[g as string] ?? [],
    instruments: {
      breakbeat: { drums: ['breakbeat', 'drums'], bass: ['reese', 'acid', 'bass'], keys: ['rave', 'chord-stab'], lead: ['rave', 'vox'], pad: ['string-machine'] },
      reggaeton: { drums: ['drums', 'drum-machine', 'bongos'], bass: ['sub808', 'bass'], keys: ['piano', 'pluck', 'marimba'], lead: ['pluck', 'vox', 'guitar'], pad: ['string-machine'] },
      afrobeats: { drums: ['drums', 'congas', 'vcsl-percussion'], bass: ['bass', 'sub808'], keys: ['epiano', 'marimba', 'kalimba'], lead: ['guitar', 'pluck', 'kalimba'], pad: ['string-machine'] },
      hardstyle: { drums: ['hardstyle-kick', 'drum-machine'], bass: ['hardstyle-kick', 'reese'], keys: ['supersaw'], lead: ['supersaw'], pad: ['supersaw'] },
      chiptune: { drums: ['delta-drums', 'chiptune'], bass: ['chiptune', 'square-chip'], keys: ['chiptune', 'wavetable-chip'], lead: ['square-chip', 'chiptune'], pad: ['wavetable-chip'] },
      eurodance: { drums: ['drums', 'drum-machine'], bass: ['bass', 'fm-synth'], keys: ['rave', 'piano', 'chord-stab'], lead: ['supersaw', 'rave'], pad: ['string-machine'] },
    }[g as string] ?? {},
    humanize: HUM_TIGHT,
  };
}

export const BRIEF_GENRES = Object.keys(CARDS);
export const briefGenreName = (g: string) => CARDS[g]?.name ?? g;

/** Free text genre ("Trap", "drum and bass", "neo soul") -> card id, or null. */
export function matchGenre(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.toLowerCase().replace(/[^a-z0-9&' -]/g, '');
  if (CARDS[t]) return t;
  const alias: [RegExp, string][] = [
    [/drum.?n.?bass|dnb|d&b|jungle|liquid/, 'dnb'], [/deep/, 'deep-house'], [/hard ?techno|industrial/, 'hardtechno'], [/techno/, 'techno'],
    [/house/, 'house'], [/drill|trap/, 'trap'], [/lo.?fi|chillhop|jazz.?hop/, 'lofi'], [/boom.?bap|hip.?hop/, 'boom-bap'],
    [/synth.?wave|outrun|retro|80s/, 'synthwave'], [/r.?n.?b|r&b|neo.?soul|soul/, 'rnb'], [/ambient|drone|cinematic/, 'ambient'],
    [/rock|punk|indie|grunge/, 'rock'], [/pop/, 'pop'], [/break/, 'breakbeat'], [/reggaeton|dembow/, 'reggaeton'], [/afro|amapiano/, 'afrobeats'],
    [/hardstyle/, 'hardstyle'], [/chip|8.?bit/, 'chiptune'], [/euro|trance|rave/, 'eurodance'],
  ];
  for (const [re, id] of alias) if (re.test(t)) return id;
  return null;
}

// ---------- shared tables ----------

const HOOK_RHYTHMS: W<string> = [
  ['synkopiert: Akzente auf der Und von 2 und 4', 3], ['Auftakt: beginnt 1 bis 3 Achtel vor dem Taktstrich', 3], ['3-3-2 (x..x..x.)', 2],
  ['lang-kurz-kurz', 2], ['Call and Response: 2 Takte Ruf, 2 Takte Antwort', 2], ['Tonrepetition mit einem einzigen Sprung', 1], ['Offbeat-Stabs', 1],
];
const HOOK_CONTOURS: W<string> = [['Bogen (steigt, Gipfel, fällt)', 3], ['fallend', 2], ['steigend', 2], ['Welle', 2], ['Plateau, dann Absturz', 1]];
const COLOR_MOVES: W<string> = [
  ['geborgte bVI direkt vor dem Chorus', 3], ['Zwischendominante (V/x) vor dem Chorus-Akkord', 2], ['Orgelpunkt (Pedal) im Intro oder Build', 2],
  ['letzter Chorus einen Halbton höher', 1], ['sus4, das sich in die Terz auflöst', 2], ['maj7/add9-Farben nur in der Strophe', 2],
  ['Dur-IV in Moll (dorische Farbe)', 1], ['chromatischer Annäherungsakkord bII vor I', 1], ['geborgte iv in Dur (Moll-Subdominante)', 2],
];
const GENERIC_SIGNATURES: string[] = [
  'Hook kommt einmal eine Achtel später versetzt zurück', '1 Takt nur Bass und Hook vor dem letzten Chorus', 'Gegenmelodie erst im zweiten Durchgang',
  'Akkord-Rhythmus wechselt im Chorus von gehalten zu Stabs', 'Ein Takt Stille (oder nur Hall) vor dem letzten Refrain', 'Call and Response zwischen Lead und zweitem Instrument',
  'Halftime-Teil in der Bridge', 'Filter öffnet sich über 16 Takte im Intro', 'Delay-Throw auf der letzten Hook-Note jeder Phrase',
];
const BIG_TRANSITIONS: W<string> = [['build_up mit Snare-Roll, Riser und 1 Beat Stille', 3], ['Tom-Run über den letzten Takt', 2], ['Snare-Roll über 2 Beats und Crash auf der 1', 2], ['1 Takt Drum-Mute, dann voller Einsatz', 1], ['Auftakt-Noten der Melodie vor dem Taktstrich', 1], ['Halftime-Takt vor dem Einsatz', 1]];
const SMALL_TRANSITIONS: W<string> = [['Reverse-Becken in den Downbeat', 2], ['Filter-Senke (Tiefpass) über 2 Takte', 2], ['Downlifter in den ruhigen Teil', 2], ['Bass 1 Takt stumm', 1], ['Delay-Throw auf der letzten Note', 2], ['kurzer Fill (drop-out) auf der letzten Zählzeit', 2]];

const ROLE_RE: Record<Exclude<Role, 'drums' | 'fx'>, RegExp> = {
  bass: /bass|808|reese|sub|cello|kontrabass/i,
  keys: /piano|klavier|e-piano|rhodes|orgel|organ|clav|stab|guitar|gitarre|vibra|marimba/i,
  pad: /pad|string|streich|chor|choir|vox|machine|cello|violin|ondes|harmonium/i,
  lead: /lead|saw|pluck|flöte|flute|trompete|trumpet|sax|violin|glocke|bell|kalimba|vibra|lead|synth/i,
};
const RECORDED_RE = /aufgenommen|sampled|recorded|samples?\b|vsco|vcsl|salamander|sfz/i;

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
  key: { root: number; name: string };
  mode: BriefMode;
  tempo: number;
  /** MPC swing percent: 50 straight, 54 loose, 58 natural, 62 lazy, 66 triplet shuffle. */
  swing: number;
  progressions: { verse: string; chorus: string; bridge: string };
  colorMoves: string[];
  form: { name: string; sections: { name: string; bars: number; energy: number; progression: 'verse' | 'chorus' | 'bridge' }[] };
  hook: { rhythm: string; contour: string };
  drums: { variant: number; density: number };
  instruments: { role: string; id: string; name: string }[];
  humanize: { velocity: number; timingMs: number };
  transitions: { into: string; atBar: number; type: string }[];
  signatureMoves: string[];
  /** Sub-seeds for the generative tools (generate_beat uses drums). */
  seeds: { drums: number; bass: number; chords: number; melody: number; humanize: number; fills: number };
}

export interface BriefLocks {
  key?: string | number | null;
  mode?: BriefMode | null;
  tempo?: number | null;
  swing?: number | null;
  progression?: string | null;
  form?: string | null;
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
  [/dark|düster|duster|aggress|sad|traurig|melanch|böse|hart|angry|wütend/i, { minor: 2, phrygian: 2, harmonicMinor: 1.5, major: 0.3, lydian: 0.3, mixolydian: 0.5 }, 0],
  [/happy|fröhlich|froh|bright|hell|sommer|summer|euphor|uplift|sonnig|positiv/i, { major: 2.5, lydian: 1.5, mixolydian: 1.5, minor: 0.5, phrygian: 0.2, harmonicMinor: 0.3 }, 0.1],
  [/chill|entspann|relax|dream|träum|traum|ruhig|calm|lofi|soft|sanft/i, { dorian: 1.8, lydian: 1.5, major: 1.2, phrygian: 0.4 }, -0.3],
  [/energ|treib|hype|wild|schnell|fast|party|club|peak/i, {}, 0.3],
  [/epic|episch|cinematic|filmisch|hymn/i, { minor: 1.5, harmonicMinor: 1.3, lydian: 1.2 }, 0],
  [/sehnsucht|nostalg|wistful|bittersüß|bittersweet/i, { dorian: 1.6, mixolydian: 1.3, minor: 1.2 }, -0.1],
];

const DEFAULT_KEY_W: Record<number, number> = { 0: 1.5, 2: 1.3, 4: 1.3, 5: 1.2, 7: 1.3, 9: 1.5, 11: 0.8, 1: 0.8, 3: 1, 6: 1, 8: 1, 10: 1 };

function energyFor(name: string, index: number, total: number, seen: number): number {
  const n = name.toLowerCase();
  const late = index >= total - 3;
  if (/intro|enter|drone/.test(n)) return 3;
  if (/outro|leave|fade/.test(n)) return 2;
  if (/pre/.test(n)) return 6 + Math.min(1, seen);
  if (/build/.test(n)) return 6 + Math.min(1, seen);
  if (/chorus|hook|drop|peak/.test(n)) return Math.min(10, 8 + seen + (late ? 1 : 0));
  if (/break|bridge/.test(n)) return 4 + (seen ? 1 : 0);
  if (/solo|post|evolve/.test(n)) return 7;
  if (/verse|groove|^a$|^b$/.test(n)) return 4 + Math.min(2, seen);
  return 5;
}

const progRole = (name: string): 'verse' | 'chorus' | 'bridge' =>
  /chorus|hook|drop|peak|post|solo/i.test(name) ? 'chorus' : /bridge|break/i.test(name) ? 'bridge' : 'verse';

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
  if (genre) locked.push('genre');
  else genre = pickW(R('genre'), BRIEF_GENRES.map((g) => [g, 1] as [string, number]), 'medium');
  const card = CARDS[genre];
  const mood = opts.mood?.trim() || null;
  const moodRules = mood ? MOODS.filter(([re]) => re.test(mood)) : [];

  // mode
  let mode: BriefMode;
  if (locks.mode) { mode = locks.mode; locked.push('mode'); } else {
    const ws: W<BriefMode> = card.modes.map(([m, w]) => [m, moodRules.reduce((x, [, mul]) => x * (mul[m] ?? 1), w)]);
    mode = pickW(R('mode'), ws, surprise);
  }
  // key
  let root: number;
  if (locks.key !== undefined && locks.key !== null && locks.key !== '') { root = keyFromLock(locks.key); locked.push('key'); } else {
    const kw = card.keys ?? DEFAULT_KEY_W;
    root = pickW(R('key'), KEY_NAMES.map((_, i) => [i, kw[i] ?? 0.6] as [number, number]), surprise);
  }
  // tempo: triangular around the middle, flatter with more surprise, pushed by the mood
  let tempo: number;
  if (locks.tempo) { tempo = Math.max(20, Math.min(400, Math.round(locks.tempo))); locked.push('tempo'); } else {
    const r = R('tempo');
    const n = surprise === 'low' ? 3 : surprise === 'medium' ? 2 : 1;
    let u = 0;
    for (let i = 0; i < n; i++) u += r();
    u /= n;
    const bias = moodRules.reduce((b, [, , t]) => b + t, 0);
    u = Math.max(0, Math.min(1, u + bias * 0.5));
    tempo = Math.round(card.tempo[0] + u * (card.tempo[1] - card.tempo[0]));
  }
  // swing
  let swing: number;
  if (locks.swing) { swing = Math.max(50, Math.min(75, Math.round(locks.swing))); locked.push('swing'); } else swing = pickW(R('swing'), card.swing, surprise);
  // progressions
  const pool = isMinorMode(mode) ? card.minor : card.major;
  const pr = R('progression');
  let progressions: SongBrief['progressions'];
  if (locks.progression) {
    const parts = locks.progression.split(';').map((x) => x.trim()).filter(Boolean);
    progressions = { verse: parts[0], chorus: parts[1] ?? parts[0], bridge: parts[2] ?? parts[1] ?? parts[0] };
    locked.push('progression');
  } else {
    const verse = pickW(pr, pool, surprise);
    const rest = pool.filter(([p]) => p !== verse);
    const chorus = rest.length ? pickW(pr, rest, surprise) : verse;
    const rest2 = rest.filter(([p]) => p !== chorus);
    const bridge = rest2.length ? pickW(pr, rest2, surprise) : chorus;
    progressions = { verse, chorus, bridge };
  }
  // colour moves: 0 to 2, more with more surprise
  const cr = R('colorChords');
  const nColor = pickW(cr, surprise === 'high' ? [[1, 1], [2, 2]] : surprise === 'low' ? [[0, 2], [1, 2]] : [[0, 1], [1, 3], [2, 2]], 'medium');
  const colorMoves = genre === 'techno' || genre === 'hardtechno' ? [] : pickSome(cr, COLOR_MOVES, nColor, surprise);
  // form
  let formText: string;
  if (locks.form) { formText = card.forms.find(([f]) => f.toLowerCase().startsWith(locks.form!.toLowerCase()))?.[0] ?? locks.form; locked.push('form'); } else formText = pickW(R('form'), card.forms, surprise);
  const parts = parseForm(formText);
  const seen: Record<string, number> = {};
  const sections = parts.map((p, i) => {
    const k = progRole(p.name) + p.name.toLowerCase();
    const energy = energyFor(p.name, i, parts.length, seen[k] ?? 0);
    seen[k] = (seen[k] ?? 0) + 1;
    return { name: p.name, bars: p.bars, energy, progression: progRole(p.name) };
  });
  // hook
  const hr = R('hookArchetype');
  const hook = { rhythm: pickW(hr, HOOK_RHYTHMS, surprise), contour: pickW(hr, HOOK_CONTOURS, surprise) };
  // drums
  const dr = R('drumVariant');
  const drums = { variant: Math.floor(dr() * 4), density: Math.round((0.3 + dr() * 0.5) * 100) / 100 };
  // instruments
  const ir = R('instruments');
  const catalog = opts.catalog ?? null;
  const instruments: SongBrief['instruments'] = [];
  const have = (id: string) => !catalog || catalog.some((c) => c.id === id);
  const nameOf = (id: string) => catalog?.find((c) => c.id === id)?.name ?? id;
  for (const role of ['drums', 'bass', 'keys', 'pad', 'lead'] as Role[]) {
    const pref = (card.instruments[role] ?? []).filter(have);
    const cand: W<string> = pref.map((id, i) => [id, 3 - i * 0.5]);
    if (catalog && role !== 'drums') {
      const re = ROLE_RE[role as keyof typeof ROLE_RE];
      for (const c of catalog) {
        if (cand.some(([id]) => id === c.id) || c.pads?.length || c.pitched === false) continue;
        const text = `${c.id} ${c.name} ${c.category ?? ''} ${c.description ?? ''}`;
        if (re.test(text)) cand.push([c.id, RECORDED_RE.test(text) ? 1.2 : 0.4]);
      }
    }
    if (!cand.length) continue;
    const id = pickW(ir, cand, surprise);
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
      transitions.push({ into: sec.name, atBar: bar, type: pickW(tr, up ? BIG_TRANSITIONS : SMALL_TRANSITIONS, surprise) });
    }
    bar += sec.bars;
  });
  // signature moves: 2 or 3 from the genre list and the generic list
  const sr = R('signatureMoves');
  const sigPool: W<string> = [...card.signature.map((x) => [x, 2] as [string, number]), ...GENERIC_SIGNATURES.map((x) => [x, 1] as [string, number])];
  const signatureMoves = pickSome(sr, sigPool, surprise === 'high' ? 3 : sr() < 0.5 ? 2 : 3, surprise);

  const sub = (label: string) => deriveSeed(s, label);
  return {
    version: 1, seed: s, ...(Object.keys(salts).length ? { salts } : {}), locked, surprise,
    genre, genreName: card.name, beatGenre: card.beatGenre, mood, reference: opts.reference?.trim() || null,
    key: { root, name: KEY_NAMES[root] }, mode, tempo, swing, progressions, colorMoves,
    form: { name: formText, sections }, hook, drums, instruments,
    humanize: { velocity: hv, timingMs: ht }, transitions, signatureMoves,
    seeds: { drums: sub('drums'), bass: sub('bass'), chords: sub('chords'), melody: sub('melody'), humanize: sub('humanize'), fills: sub('fills') },
  };
}

/** New random 31-bit seed (for the dice and the "random" mode). */
export const randomSeed = () => Math.floor(Math.random() * 0x7fffffff) + 1;

const swingWord = (p: number) => (p <= 50 ? 'gerade' : p <= 54 ? 'leicht gelockert' : p <= 58 ? 'locker' : p <= 62 ? 'lässig' : 'Triolen-Shuffle');

/** The brief as text for Claude (German, with chord names and bar numbers). */
export function formatBrief(b: SongBrief): string {
  const keyName = `${pcName(b.key.root, [5, 10, 3, 8, 1].includes(b.key.root))} ${MODE_NAMES[b.mode]}`;
  const prog = (p: string) => `${p} (${romanToNames(p, b.key.root, b.mode)})`;
  let bar = 1;
  const form = b.form.sections.map((s) => { const t = `Takt ${bar}: ${s.name} ${s.bars} T., Energie ${s.energy}, ${s.progression === 'verse' ? 'Strophen' : s.progression === 'chorus' ? 'Chorus' : 'Bridge'}-Folge`; bar += s.bars; return t; });
  const lines = [
    `Song-Brief (Seed ${b.seed}${b.salts && Object.keys(b.salts).length ? `, neu gewürfelt: ${Object.keys(b.salts).join(', ')}` : ''}, Überraschung ${b.surprise}${b.locked.length ? `, fest: ${b.locked.join(', ')}` : ''})`,
    `Genre: ${b.genreName}${b.beatGenre ? ` (generate_beat: ${b.beatGenre})` : ''}${b.mood ? `, Stimmung: ${b.mood}` : ''}${b.reference ? `, Referenz: ${b.reference}` : ''}`,
    `Tonart: ${keyName}. Tempo: ${b.tempo} BPM. Swing: ${b.swing} % (${swingWord(b.swing)}, Projekt-Swing ${Math.round(Math.max(0, (b.swing - 50) / 25) * 100) / 100})`,
    `Akkordfolgen: Strophe ${prog(b.progressions.verse)}; Chorus ${prog(b.progressions.chorus)}; Bridge/Break ${prog(b.progressions.bridge)}`,
    `Farbe: ${b.colorMoves.length ? b.colorMoves.join('; ') : 'keine (bewusst schlicht, Spannung über Rhythmus und Klang)'}`,
    `Form (${b.form.sections.reduce((n, s) => n + s.bars, 0)} Takte):`, ...form.map((f) => `  ${f}`),
    `Hook: Rhythmus ${b.hook.rhythm}; Kontur ${b.hook.contour}`,
    `Drums: Variante ${b.drums.variant}, Dichte ${b.drums.density}. Humanize: Velocity ±${b.humanize.velocity}, Timing ${b.humanize.timingMs} ms (Kick und Snare auf dem Raster)`,
    `Instrumente: ${b.instruments.map((i) => `${i.role} ${i.id}${i.name !== i.id ? ` (${i.name})` : ''}`).join(', ') || 'frei wählen'}`,
    `Übergänge: ${b.transitions.map((t) => `Takt ${t.atBar} in ${t.into}: ${t.type}`).join('; ') || 'keine'}`,
    `Signature Moves: ${b.signatureMoves.join('; ')}`,
    `Sub-Seeds: drums ${b.seeds.drums}, bass ${b.seeds.bass}, chords ${b.seeds.chords}, melody ${b.seeds.melody}, humanize ${b.seeds.humanize}, fills ${b.seeds.fills}`,
  ];
  return lines.join('\n');
}

/** One line for the studio context. */
export function briefLine(b: SongBrief): string {
  return `Song-Brief: Seed ${b.seed}, ${b.genreName}, ${KEY_NAMES[b.key.root]} ${MODE_NAMES[b.mode]}, ${b.tempo} BPM, Swing ${b.swing} %, Strophe ${b.progressions.verse}, Chorus ${b.progressions.chorus}, Form ${b.form.sections.map((s) => `${s.name} ${s.bars}`).join(' ')}. Signature: ${b.signatureMoves.join('; ')}`;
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
    key: { root, name: KEY_NAMES[root] },
    mode: b.mode as BriefMode,
    tempo: Math.max(20, Math.min(400, b.tempo as number)),
    swing: Math.max(50, Math.min(75, b.swing as number)),
    progressions: { verse: prog.verse as string, chorus: typeof prog.chorus === 'string' ? prog.chorus : (prog.verse as string), bridge: typeof prog.bridge === 'string' ? prog.bridge : (prog.verse as string) },
    colorMoves: strs(b.colorMoves),
    form: {
      name: typeof form.name === 'string' ? form.name : '',
      sections: (form.sections as unknown[]).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').map((x) => ({
        name: typeof x.name === 'string' ? x.name : 'Teil', bars: num(x.bars) ? Math.max(1, Math.min(64, Math.round(x.bars as number))) : 8,
        energy: num(x.energy) ? Math.max(1, Math.min(10, x.energy as number)) : 5,
        progression: x.progression === 'chorus' || x.progression === 'bridge' ? x.progression : 'verse',
      })),
    },
    hook: { rhythm: typeof (b.hook as Record<string, unknown>)?.rhythm === 'string' ? (b.hook as Record<string, string>).rhythm : '', contour: typeof (b.hook as Record<string, unknown>)?.contour === 'string' ? (b.hook as Record<string, string>).contour : '' },
    drums: { variant: num((b.drums as Record<string, unknown>)?.variant) ? (b.drums as Record<string, number>).variant : 0, density: num((b.drums as Record<string, unknown>)?.density) ? (b.drums as Record<string, number>).density : 0.5 },
    instruments: Array.isArray(b.instruments) ? (b.instruments as unknown[]).filter((x): x is { role: string; id: string; name: string } => !!x && typeof (x as Record<string, unknown>).id === 'string').map((x) => ({ role: String(x.role ?? ''), id: x.id, name: String(x.name ?? x.id) })) : [],
    humanize: { velocity: num((b.humanize as Record<string, unknown>)?.velocity) ? (b.humanize as Record<string, number>).velocity : 0.08, timingMs: num((b.humanize as Record<string, unknown>)?.timingMs) ? (b.humanize as Record<string, number>).timingMs : 0 },
    transitions: Array.isArray(b.transitions) ? (b.transitions as unknown[]).filter((x): x is { into: string; atBar: number; type: string } => !!x && typeof (x as Record<string, unknown>).type === 'string').map((x) => ({ into: String(x.into ?? ''), atBar: Number(x.atBar) || 1, type: x.type })) : [],
    signatureMoves: strs(b.signatureMoves),
    seeds: { drums: seedOf('drums'), bass: seedOf('bass'), chords: seedOf('chords'), melody: seedOf('melody'), humanize: seedOf('humanize'), fills: seedOf('fills') },
  };
}
