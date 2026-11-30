import { MELODY_NAME } from '../../audio/melody';
import { getInstrument, getManifest, isPadInstrument, rangeFor } from '../../engine/manifest';
import { patternLengthTicks, ticksPerBar, ticksPerBeat } from '../../model/time';
import { MAX_PATTERN_STEPS, TICKS_PER_STEP, type Channel, type Pattern, type Project, type Step } from '../../model/types';
import { flattenSong, formatSongAnalysis, measureSong, type ChannelInfo } from '../../music/analyze';
import { bassRootFloor, defaultBassRegister, expandChords, foldIntoRange, identifyChord, makeBassline, parsePitchClass, parseProgression, pcName, voiceMovement, type BassChord, type BassRegister, type BassStyle, type ChordSpec } from '../../music/harmony';
import { transformMotif, type MotifOp } from '../../music/motif';
import { groupChords, strum, type NoteLike } from '../../music/ops';
import {
  applyFill, bjorklund, drumRole, genreDrumRows, humanizeNotes, humanizeSteps, msToTicks, rhythmString, stepsFromString,
  swingNotes, swingPercentToProject, type FillRow, type FillStyle,
} from '../../music/rhythm';
import {
  BRIEF_GENRES, BRIEF_MODES, DIMENSIONS, formatBrief, matchGenre, rollBrief, SONG_LENGTHS, SOUND_PALETTES,
  type BriefLocks, type BriefMode, type CatalogEntry, type Dimension, type SongBrief, type SongLength, type SoundPalette,
} from '../../music/seed';
import { emptyStep, isUntouchedDemo } from '../../model/defaults';
import { getProject, useStudio } from '../../store';
import type { NoteInput } from '../../store/slices/patterns';
import { useSession } from '../../store/session';
import { resolveSeed, useCreativeSettings } from '../creative';
import { channelName, findChannel, findPattern, formatPos, MAX_CHANNEL_NOTES, MAX_NOTE_BARS, MAX_NOTES_PER_CALL, noteName, parseLength, patternName, round } from '../notation';
import { arr, bool, int, nullable, num, obj, oneOf, str, type Schema } from '../schema';
import { CHORD_SAMPLES, chordSampleRoot, strokeVelocity, type ChordSampleSpec } from '../playHints';
import { GENRE_IDS } from './more';
import { defineTool } from './types';

// ---------- shared helpers ----------

const KEY_MODES: Record<string, string> = {
  major: 'major', dur: 'major', maj: 'major', minor: 'minor', moll: 'minor', min: 'minor', m: 'minor',
  dorian: 'dorian', dorisch: 'dorian', phrygian: 'phrygian', phrygisch: 'phrygian',
  phrygiandominant: 'phrygianDominant', 'phrygian-dominant': 'phrygianDominant', hijaz: 'phrygianDominant',
  lydian: 'lydian', lydisch: 'lydian', mixolydian: 'mixolydian', mixolydisch: 'mixolydian',
  harmonicminor: 'harmonicMinor', 'harmonic-minor': 'harmonicMinor',
  melodicminor: 'melodicMinor', 'melodic-minor': 'melodicMinor',
  blues: 'blues',
};

/** "A", "Am", "A minor", "F# dorian" -> tonic and scale; falls back to the project key, then the song brief. */
function resolveKey(text: string | null, p: Project): { tonic: number; scale: string } | null {
  if (text) {
    const m = /^\s*([A-Ha-h][#b]?)(m(?![a-z]))?\s*([A-Za-z -]+)?\s*$/.exec(text);
    const tonic = m ? parsePitchClass(m[1]) : null;
    if (tonic === null) throw new Error(`Tonart "${text}" nicht lesbar, z. B. A minor, F# dorian, Eb`);
    const word = m![3]?.trim().toLowerCase().replace(/\s+/g, '');
    const scale = word ? KEY_MODES[word] : m![2] ? 'minor' : (p.key?.scale ?? p.songBrief?.mode ?? 'major');
    if (!scale) throw new Error(`Modus "${m![3]}" unbekannt: major, minor, dorian, phrygian, lydian, mixolydian, harmonicMinor`);
    return { tonic, scale };
  }
  if (p.key) return { tonic: p.key.root, scale: p.key.scale };
  if (p.songBrief) return { tonic: p.songBrief.key.root, scale: p.songBrief.mode };
  return null;
}

const keyLabel = (k: { tonic: number; scale: string } | null) => (k ? `${pcName(k.tonic, [5, 10, 3, 8, 1].includes(k.tonic))} ${k.scale}` : 'ohne Tonart');

function pitchedChannel(p: Project, ref: string) {
  const ch = findChannel(p, ref);
  const inst = getInstrument(ch.instrumentId);
  if (!inst || !inst.available) throw new Error(`Instrument "${ch.instrumentId}" von ${ch.name} ist nicht verfügbar`);
  if (!inst.pitched || isPadInstrument(inst)) throw new Error(`${ch.name} ist kein tonales Instrument`);
  const [lo, hi] = rangeFor(inst, ch.options);
  return { ch, lo, hi };
}

const notesOf = (pat: Pattern, ch: Channel): NoteLike[] => (pat.data[ch.id]?.notes ?? []).map(({ id: _id, ...n }) => n);

const toInput = (n: NoteLike): NoteInput => { const { id: _id, ...rest } = n; return rest as NoteInput; };

/** Writes notes like write_notes does, with the same limits. Throwing rolls the batch back. */
function writeChannelNotes(p: Project, pat: Pattern, ch: Channel, notes: NoteLike[], mode: 'replace' | 'append'): number {
  if (notes.length > MAX_NOTES_PER_CALL) throw new Error(`Das wären ${notes.length} Noten, höchstens ${MAX_NOTES_PER_CALL} pro Aufruf`);
  const maxEnd = MAX_NOTE_BARS * ticksPerBar(p.timeSig);
  if (notes.some((n) => n.start < 0 || n.start + n.length > maxEnd)) throw new Error(`Noten müssen in den ersten ${MAX_NOTE_BARS} Takten des Patterns liegen`);
  const existing = mode === 'append' ? (pat.data[ch.id]?.notes.length ?? 0) : 0;
  if (existing + notes.length > MAX_CHANNEL_NOTES) throw new Error(`Höchstens ${MAX_CHANNEL_NOTES} Noten pro Channel und Pattern (vorhanden ${existing}, neu ${notes.length})`);
  const a = useStudio.getState();
  const input = notes.map(toInput);
  if (mode === 'replace') a.setNotes(pat.id, ch.id, input);
  else a.addNotes(pat.id, ch.id, input);
  return getProject().patterns.find((x) => x.id === pat.id)!.data[ch.id]?.notes.length ?? 0;
}

const endOf = (notes: NoteLike[]) => notes.reduce((m, n) => Math.max(m, n.start + n.length), 0);

/** Kick onsets in a pattern: steps and notes of channels whose pad or name says kick. */
function kickTicks(p: Project, pat: Pattern): number[] {
  const out: number[] = [];
  for (const c of p.channels) {
    const d = pat.data[c.id];
    if (!d || drumRole(c.pad, c.name) !== 'kick') continue;
    d.steps.forEach((s, i) => { if (s.on) out.push(i * TICKS_PER_STEP); });
    for (const n of d.notes) if (!n.mute) out.push(n.start);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

function padSteps(steps: Step[], len: number): Step[] {
  const out = steps.map((s) => ({ ...s }));
  while (out.length < len) out.push(emptyStep());
  return out;
}

const stepCountFor = (p: Project, bars: number) => Math.round((bars * ticksPerBar(p.timeSig)) / TICKS_PER_STEP);

function catalog(): CatalogEntry[] {
  return (getManifest()?.instruments ?? []).filter((i) => i.available).map((i) => ({
    id: i.id, name: i.name, category: i.category, description: i.description, pitched: i.pitched, pads: i.pads?.map((x) => x.id),
  }));
}

// ---------- plan_song ----------

const SEED_SCHEMA: Schema = { anyOf: [{ type: 'string', enum: ['random'] }, { type: 'integer' }, { type: 'null' }], description: '"random" neuer Seed, eine Zahl für einen bestimmten Seed, null: wie in den Einstellungen (Zufällig, Fester Seed oder Aus)' };

type PlanIn = {
  genre: string | null; mood: string | null; reference: string | null; seed: 'random' | number | null;
  locks: {
    key: string | null; mode: BriefMode | null; timeSig: string | null; tempo: number | null; swing: number | null;
    progression: string | null; form: string | null; soundPalette: SoundPalette | null; length: SongLength | null;
  } | null;
  reroll: Dimension[] | null; apply: boolean;
};

const planSong = defineTool<PlanIn>({
  name: 'plan_song',
  description: 'Würfelt aus dem Kreativ-Seed einen Song-Brief und speichert ihn im Projekt: Tonart, Modus, Taktart, Tempo, Swing, Akkordfolgen für Strophe, Chorus und Bridge, harmonischer Rhythmus, Form mit Taktzahlen und Energie, Phrasenbau, Hook-Archetyp, Melodie-Technik, Bass-Konzept, Textur, Drum-Variante, Instrumentvorschläge aus dem Katalog, Übergänge und Signature Moves. Rufe es vor einem neuen Song auf und baue danach auf dem Brief auf. Gleicher Seed ergibt denselben Brief. locks halten einzelne Werte fest (inkl. timeSig, soundPalette, length), reroll würfelt nur die genannten Dimensionen des aktuellen Briefs neu. apply true setzt Tempo, Taktart, Swing und Tonart im Projekt und räumt ein unverändertes Startprojekt ab (Demo-Channels Kick, Clap, Hi-Hat, Snare und ihr Clip; das leere Pattern 1 übernimmt create_pattern), leg danach die Channels des Songs mit add_channel neu an. Nennt der Nutzer einen Künstler oder Song, gib ihn immer als reference mit und halte dessen Fingerabdruck über locks fest. Der Brief zeigt dann "Aus der Referenz übernommen: …" und bei Widersprüchen "Konflikt mit Referenz: …"; steht ein Konflikt da, ruf plan_song erneut ohne die widersprechenden locks auf, außer der Nutzer hat genau diese Abweichung verlangt.',
  mutating: true,
  schema: obj({
    genre: nullable(str(`Genre (${BRIEF_GENRES.join(', ')}); freie Beschreibungen werden zugeordnet; null: aus dem Seed`)),
    mood: nullable(str('Stimmung in Worten, z. B. "melancholisch, nachts"')),
    reference: nullable(str('Referenz-Künstler oder Song, den der Nutzer nennt (z. B. "The Strokes", "Arctic Monkeys: Fluorescent Adolescent"). Bekannte Referenzen wählen das Genre (auch statt eines allgemeinen rock oder pop) und den Tempobereich; der Brief druckt dann ihren Fingerabdruck. Setz passend zur Referenz auch locks (tempo, mode, key, progression, form), denn wo der Brief der Referenz widerspricht, gewinnt die Referenz')),
    seed: SEED_SCHEMA,
    locks: nullable(obj({
      key: nullable(str('Grundton wie A, F#, Bb')),
      mode: nullable(oneOf(BRIEF_MODES)),
      timeSig: nullable(str('Taktart, z. B. "4/4", "3/4", "6/8", "5/4", "7/8"')),
      tempo: nullable(num('BPM')),
      swing: nullable(num('MPC-Swing in Prozent, 50 gerade bis 66 Triolen')),
      progression: nullable(str('Akkordfolge als Stufen, z. B. "i VI III VII". Mit Semikolon getrennt für Strophe; Chorus; Bridge ("I vi I V; ii V I IV; vi IV I V"). Nur eine Folge legt die Strophe fest, Chorus und Bridge würfelt der Brief passend dazu')),
      form: nullable(str('Form wie "Intro 8, Verse 16, Chorus 8, Verse 16, Chorus 8, Outro 8"')),
      soundPalette: nullable(oneOf(SOUND_PALETTES, 'Klangwelt: hybrid, synthetic, recorded, acoustic, vintage, world')),
      length: nullable(oneOf(SONG_LENGTHS, 'Umfang: sketch (kurz), standard, epic (lang)')),
    }, 'Festgehaltene Werte; null: nichts festhalten')),
    reroll: nullable(arr(oneOf(DIMENSIONS), 'Nur diese Dimensionen des gespeicherten Briefs neu würfeln')),
    apply: bool('Tempo, Taktart, Swing und Tonart des Briefs ins Projekt übernehmen'),
  }),
  describe: (i) => [
    `Song-Brief planen${i.genre ? `: ${i.genre}` : ''}${i.mood ? `, ${i.mood}` : ''}`,
    [i.seed !== null && `Seed ${i.seed}`, i.reroll?.length && `neu würfeln: ${i.reroll.join(', ')}`, i.apply && 'Tempo, Taktart, Swing und Tonart übernehmen'].filter(Boolean).join(', '),
  ].filter((x): x is string => !!x),
  run: (i) => {
    const p = getProject();
    const prev = p.songBrief ?? null;
    let seed: number | null;
    let salts: SongBrief['salts'] | undefined;
    if (i.reroll?.length) {
      if (!prev) throw new Error('Es gibt noch keinen Song-Brief zum Neuwürfeln. Erst plan_song ohne reroll aufrufen');
      seed = prev.seed;
      salts = { ...(prev.salts ?? {}) };
      for (const d of i.reroll) salts[d] = (salts[d] ?? 0) + 1;
    } else {
      seed = resolveSeed(i.seed);
    }
    if (seed === null) {
      return 'Der Kreativ-Seed ist in den Einstellungen ausgeschaltet. Es wurde kein Brief gewürfelt: Plane den Song selbst nach der Anweisung des Nutzers, mit derselben Arbeitsmethode (Optionen abwägen, Teile schreiben, analysieren, überarbeiten).';
    }
    if (i.locks?.tempo != null && (i.locks.tempo < 20 || i.locks.tempo > 400)) throw new Error('Tempo liegt zwischen 20 und 400 BPM');
    if (i.locks?.swing != null && (i.locks.swing < 50 || i.locks.swing > 75)) throw new Error('Swing liegt zwischen 50 und 75 Prozent');
    const genre = i.genre ? (matchGenre(i.genre) ?? i.genre) : (i.reroll?.length ? prev!.genre : null);
    const locks: BriefLocks | null = i.locks ? Object.fromEntries(Object.entries(i.locks).filter(([, v]) => v !== null)) as BriefLocks : null;
    const brief = rollBrief(seed, {
      genre, mood: i.mood ?? (i.reroll?.length ? prev!.mood : null), reference: i.reference ?? (i.reroll?.length ? prev!.reference : null),
      locks, surprise: useCreativeSettings.getState().surprise, salts, catalog: catalog(),
    });
    const a = useStudio.getState();
    const demo = i.apply && isUntouchedDemo(getProject());
    if (demo) {
      const d = getProject();
      for (const c of d.playlist.clips) a.removeClip(c.id);
      for (const ch of d.channels) a.removeChannel(ch.id);
    }
    a.setSongBrief(brief);
    if (i.apply) {
      a.setBpm(brief.tempo);
      a.setTimeSig(brief.timeSig.num, brief.timeSig.den);
      a.setSwing(swingPercentToProject(brief.swing));
      a.setProjectKey({ root: brief.key.root, scale: brief.mode });
    }
    return `${formatBrief(brief)}${i.apply ? '\nIm Projekt gesetzt: Tempo, Taktart, Swing und Tonart.' : ''}${demo ? '\nStartprojekt abgeräumt: Demo-Channels Kick, Clap, Hi-Hat, Snare und ihr Clip sind entfernt, "Pattern 1" ist leer und wird vom ersten create_pattern übernommen. Leg die Channels des Songs mit add_channel an.' : ''}`;
  },
  summary: () => {
    const b = getProject().songBrief;
    return b ? `Song-Brief: ${b.genreName}, ${b.key.name} ${b.mode}, ${b.timeSig.num}/${b.timeSig.den}, ${b.tempo} BPM (Seed ${b.seed})` : 'Kein Song-Brief (Seed aus)';
  },
});

// ---------- expand_chords ----------

const CHORD_RHYTHMS = ['whole', 'half', 'quarter', 'stabs', 'pump8', 'syncopated', 'bossa', 'waltz', 'broken', 'arp-up', 'arp-down', 'arp-updown', 'skank', 'charleston'] as const;
const VOICINGS = ['close', 'open', 'spread', 'quartal', 'rootless', 'power', 'triad'] as const;
const STRUM_DIRECTIONS = ['down', 'up', 'alternate'] as const;
// Guitar terms: a downstroke hits the low string first. ops.strum calls that 'up' (ascending pitch).
const STRUM_TO_OPS = { down: 'up', up: 'down', alternate: 'alternate' } as const;

type StrumIn = { direction: (typeof STRUM_DIRECTIONS)[number]; spread: string; velocity_falloff: number | null };

type ChordsIn = {
  pattern: string | null; channel: string; progression: string; key: string | null; bars_per_chord: number | null;
  start_bar: number | null; rhythm: string; voicing: (typeof VOICINGS)[number]; octave: number | null; voice_leading: boolean;
  velocity: number | null; mode: 'replace' | 'append';
  gate: number | null; max_voices: number | null; strum: StrumIn | null;
};

const expandChordsTool = defineTool<ChordsIn>({
  name: 'expand_chords',
  description: `Schreibt eine Akkordfolge als Noten mit Stimmführung (jeder Akkord wird so umgekehrt, dass die Stimmen sich möglichst wenig bewegen). progression: Akkordsymbole ("Am7 Fmaj7 C G/B") oder Stufen ("i VI III VII", "ii7 V7 Imaj7", auch bVII, V/V). Stufen brauchen eine Tonart (key, sonst die des Projekts oder Song-Briefs). rhythm: ${CHORD_RHYTHMS.join(', ')} oder ein Step-Raster je Sechzehntel ("X..x..x.", - hält, . Pause). voicing: close, open (Drop 2), spread (Bass plus offene Lage), quartal (Quartvoicing, modern/schwebend), rootless (ohne Grundton für Jazz/Neo-Soul über eigenem Bass), power (1-5-8 für Rock/Metal), triad (nur Grundton, Terz, Quinte eng ohne Optionstöne und ohne verdoppelten Grundton; mit octave 5 die hohen engen Gitarren-Dreiklänge aus Indie und Garage Rock). max_voices begrenzt die Stimmen (2 bis 6, Standard 4). gate kürzt jeden Anschlag auf einen Anteil seiner Länge (0.1 bis 1): pump8 mit gate 0.5 klingt abgehackt und tight. Gitarren, Ukulele und Klavier nicht unter gate 0.6, kürzere Anschläge klingen wie Klicks. strum versetzt die Akkordtöne wie eine Gitarre: direction down = Abschlag (tiefste Saite zuerst), up = Aufschlag (höchster Ton zuerst), alternate = abwechselnd Ab- und Aufschlag, beginnend mit Abschlag; spread ist der Abstand zwischen zwei Saiten (z. B. "4t" bis "8t" Ticks, ein Step hat 24t); velocity_falloff 0 bis 0.3 macht die letzten Saiten leiser. skank: kurze Chops auf 2 und 4 (Reggae One-Drop), charleston: Jazz-Comping auf 1 und der Und von 2. Ein Akkord dauert bars_per_chord Takte (Standard 1). Akkord-Sample-Instrumente (strum-guitar, strat-chords-major, strat-chords-minor, power-chords-di) spielen pro Note einen ganzen Akkord: dort schreibt expand_chords pro Schlag nur den Grundton und wählt die Schlagart über die Velocity (strum alternate: Ab- und Aufschläge; gate bis 0.5: kurzer Schlag bzw. Palm Mute); strat-chords-major bekommt nur Dur-, strat-chords-minor nur Moll-Akkorde.`,
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    channel: str('Channel-ID oder Name eines tonalen Instruments'),
    progression: str('z. B. "i VI III VII" oder "Am F C G"'),
    key: nullable(str('z. B. "A minor", "F# dorian"; null: Tonart des Projekts oder Briefs')),
    bars_per_chord: nullable(num('Takte pro Akkord, z. B. 0.5, 1, 2; Standard 1')),
    start_bar: nullable(int('Starttakt im Pattern, 1-basiert; Standard 1')),
    rhythm: str(`${CHORD_RHYTHMS.join(', ')} oder Step-Raster`),
    voicing: oneOf(VOICINGS),
    octave: nullable(int('Oktave der Akkordmitte, 4 = um C4; Standard 4')),
    voice_leading: bool('true: minimale Bewegung zwischen den Akkorden'),
    velocity: nullable(num('0 bis 1, Standard 0.75')),
    mode: oneOf(['replace', 'append']),
    gate: nullable(num('Anteil der Anschlaglänge, der klingt, 0.1 bis 1; null: 1 (volle Länge)')),
    max_voices: nullable(int('Höchstens so viele Stimmen, 2 bis 6; null: 4')),
    strum: nullable(obj({
      direction: oneOf(STRUM_DIRECTIONS, 'down: Abschlag, tiefste Saite zuerst; up: Aufschlag, höchster Ton zuerst; alternate: abwechselnd, beginnt mit Abschlag'),
      spread: str('Abstand zwischen zwei Saiten, z. B. "6t" (Ticks)'),
      velocity_falloff: nullable(num('0 bis 0.3, Lautstärkeabfall bis zur letzten Saite; null: 0.1')),
    }, 'Gitarren-Anschlag; null: alle Akkordtöne gleichzeitig')),
  }),
  describe: (i) => [
    `Akkorde: ${i.progression} auf ${i.channel}`,
    `${i.rhythm}, ${i.voicing}${i.voice_leading ? ', Stimmführung' : ''}${i.key ? `, ${i.key}` : ''}${i.bars_per_chord ? `, ${i.bars_per_chord} Takt(e) pro Akkord` : ''}`,
    [i.gate !== null && `Gate ${i.gate}`, i.max_voices !== null && `höchstens ${i.max_voices} Stimmen`, i.strum && `Strum ${i.strum.direction} ${i.strum.spread}`].filter(Boolean).join(', '),
  ].filter((x): x is string => !!x),
  run: (i) => {
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const { ch, lo, hi } = pitchedChannel(p, i.channel);
    const key = resolveKey(i.key, p);
    const chords = parseProgression(i.progression, key?.tonic ?? null, key?.scale ?? 'major');
    const bpc = i.bars_per_chord ?? 1;
    if (!(bpc > 0 && bpc <= 16)) throw new Error('bars_per_chord liegt zwischen 0.25 und 16');
    if (i.velocity !== null && (i.velocity < 0 || i.velocity > 1)) throw new Error('Velocity liegt zwischen 0 und 1');
    const bar = ticksPerBar(p.timeSig);
    const chordTicks = Math.round(bpc * bar);
    if (chordTicks % TICKS_PER_STEP) throw new Error('bars_per_chord muss ganze Sechzehntel ergeben');
    const start = ((i.start_bar ?? 1) - 1) * bar;
    if (start < 0) throw new Error('start_bar beginnt bei 1');
    if (i.gate !== null && (i.gate < 0.1 || i.gate > 1)) throw new Error('gate liegt zwischen 0.1 und 1');
    if (i.max_voices !== null && (!Number.isInteger(i.max_voices) || i.max_voices < 2 || i.max_voices > 6)) throw new Error('max_voices liegt zwischen 2 und 6');
    const spread = i.strum ? parseLength(i.strum.spread, p.timeSig) : 0;
    if (i.strum && spread > 48) throw new Error('strum.spread ist zu groß, höchstens 48t (zwei Steps); üblich sind 4t bis 10t');
    const falloff = i.strum?.velocity_falloff ?? 0.1;
    if (falloff < 0 || falloff > 1) throw new Error('strum.velocity_falloff liegt zwischen 0 und 1, üblich bis 0.3');
    const expanded = expandChords(chords, {
      chordTicks, start, rhythm: i.rhythm, voicing: i.voicing, octave: i.octave ?? 4, voiceLeading: i.voice_leading,
      velocity: i.velocity ?? 0.75, lo, hi, gate: i.gate ?? 1, maxVoices: i.max_voices ?? 4,
    });
    const sampleSpec = CHORD_SAMPLES[ch.instrumentId];
    if (sampleSpec) return writeChordSampleHits(p, pat, ch, sampleSpec, chords, expanded.notes, { start, chordTicks, lo, hi, gate: i.gate, strum: i.strum?.direction ?? null, mode: i.mode, key });
    const { voicings } = expanded;
    // Note ends stay put (strings are muted together) unless the strum would eat more than half of a short hit.
    const maxShift = spread * (Math.max(...voicings.map((v) => v.length)) - 1);
    const keepEnds = maxShift <= Math.min(...expanded.notes.map((n) => n.length)) / 2;
    const notes = i.strum ? strum(expanded.notes, { spread, direction: STRUM_TO_OPS[i.strum.direction], velocityFalloff: falloff, keepEnds }) : expanded.notes;
    const total = writeChannelNotes(p, pat, ch, notes, i.mode);
    const moves = voicings.slice(1).map((v, k) => voiceMovement(voicings[k], v));
    const avg = moves.length ? round(moves.reduce((s, x) => s + x, 0) / moves.length, 1) : 0;
    const barSteps = ticksPerBar(p.timeSig) / TICKS_PER_STEP;
    const steps = Math.ceil(endOf(notes) / TICKS_PER_STEP);
    if (steps > pat.stepCount) useStudio.getState().setPatternStepCount(pat.id, Math.min(stepCountFor(p, MAX_NOTE_BARS), Math.ceil(steps / barSteps) * barSteps));
    return [
      `${notes.length} Noten für ${chords.length} Akkorde in ${pat.id} "${pat.name}" auf ${ch.name} (${keyLabel(key)}), jetzt ${total} Noten, Ende ${formatPos(endOf(notes), p.timeSig)}.`,
      `Voicings: ${chords.map((c, k) => `${c.name} [${voicings[k].map(noteName).join(' ')}]`).join(', ')}`,
      `Mittlere Bewegung pro Akkordwechsel: ${avg} Halbtöne.`,
    ].join('\n');
  },
  summary: (i) => `Akkorde ${i.progression} in ${channelName(i.channel)} geschrieben`,
});

// Chord-sample instruments play a whole chord per note, so each hit collapses to its root with a stroke velocity.
function writeChordSampleHits(
  p: Project, pat: Pattern, ch: Channel, spec: ChordSampleSpec, chords: ChordSpec[], hits: NoteLike[],
  o: { start: number; chordTicks: number; lo: number; hi: number; gate: number | null; strum: (typeof STRUM_DIRECTIONS)[number] | null; mode: 'replace' | 'append'; key: { tonic: number; scale: string } | null },
): string {
  const isMinor = (c: ChordSpec) => c.intervals.includes(3) && !c.intervals.includes(4);
  const fits = (c: ChordSpec) => spec.quality === 'any' || (spec.quality === 'minor') === isMinor(c);
  const groups = new Map<number, NoteLike[]>();
  for (const n of hits) groups.set(n.start, [...(groups.get(n.start) ?? []), n]);
  const starts = [...groups.keys()].sort((a, b) => a - b);
  const steps = starts.map((t) => Math.round(t / TICKS_PER_STEP));
  const eighths = steps.every((s) => s % 2 === 0);
  const notes: NoteLike[] = [];
  const skipped = new Set<string>();
  starts.forEach((t, k) => {
    const g = groups.get(t)!;
    const ci = Math.min(chords.length - 1, Math.max(0, Math.floor((t - o.start) / o.chordTicks)));
    const c = chords[ci];
    if (!fits(c)) { skipped.add(c.name); return; }
    const midi = chordSampleRoot(c.root, spec, o.lo, o.hi);
    if (midi === null) return;
    const offbeat = eighths ? (steps[k] / 2) % 2 === 1 : steps[k] % 2 === 1;
    const up = o.strum === 'up' || (o.strum === 'alternate' && offbeat);
    const vel = strokeVelocity(spec.kind, Math.max(...g.map((n) => n.velocity)), o.gate !== null && o.gate <= 0.5, up);
    // Without an explicit gate a strum rings until the next one (at most to the end of its chord).
    const ring = Math.min(starts[k + 1] ?? Infinity, o.start + (ci + 1) * o.chordTicks) - t;
    const length = o.gate === null ? Math.max(ring, ...g.map((n) => n.length)) : Math.max(...g.map((n) => n.length));
    notes.push({ start: t, length, midi, velocity: vel, pan: 0 });
  });
  const other = ch.instrumentId === 'strat-chords-major' ? 'strat-chords-minor' : 'strat-chords-major';
  if (!notes.length) throw new Error(`${ch.name} spielt nur ${spec.quality === 'minor' ? 'Moll' : 'Dur'}-Akkorde, in der Folge passt keiner. Nimm einen ${other}-Channel.`);
  const total = writeChannelNotes(p, pat, ch, notes, o.mode);
  const barSteps = ticksPerBar(p.timeSig) / TICKS_PER_STEP;
  const end = Math.ceil(endOf(notes) / TICKS_PER_STEP);
  if (end > pat.stepCount) useStudio.getState().setPatternStepCount(pat.id, Math.min(stepCountFor(p, MAX_NOTE_BARS), Math.ceil(end / barSteps) * barSteps));
  const strokes = { strum: 'Velocity 0.8 kräftiger Abschlag, 0.45 leiser Abschlag, 0.2 Aufschlag', strat: 'Velocity 0.45 schneller Anschlag, 0.18 gemächlich, 0.8 kurzer abgestoppter Schlag (gate bis 0.5)', power: 'Velocity 0.8 offen, 0.3 Palm Mute (gate bis 0.5 oder leise Steps)' }[spec.kind];
  const used = [...new Set(notes.map((n) => noteName(n.midi)))].join(' ');
  return [
    `${notes.length} Akkordschläge in ${pat.id} "${pat.name}" auf ${ch.name} (${keyLabel(o.key)}), jetzt ${total} Noten, Ende ${formatPos(endOf(notes), p.timeSig)}.`,
    `Akkord-Samples: eine Note pro Schlag auf dem Grundton (${used}), das Instrument spielt den ganzen Akkord; voicing, octave und max_voices gelten hier nicht. ${strokes}.`,
    ...(skipped.size ? [`Ausgelassen, weil ${ch.name} sie nicht spielt: ${[...skipped].join(', ')}. Dieselbe progression auf einem ${other}-Channel (gleiche Mixer-Spur) ergänzt die Lücken.`] : []),
    ...(spec.kind !== 'strum' ? ['DI-Aufnahme: add_effect amp auf die Mixer-Spur, falls noch keiner da ist.'] : []),
  ].join('\n');
}

// ---------- make_bassline ----------

const BASS_STYLES = ['root', 'octaves', 'walking', 'syncopated', '808-glide', 'offbeat', 'pedal', 'bossa', 'funk', 'melodic', 'waltz', 'eighths', 'tresillo'] as const satisfies readonly BassStyle[];

type BassIn = {
  pattern: string | null; channel: string; progression: string | null; from_chords_channel: string | null; key: string | null;
  bars_per_chord: number | null; style: BassStyle; avoid_kick: boolean; velocity: number | null; mode: 'replace' | 'append';
  approach: 'diatonic' | 'chromatic' | null; register: BassRegister | null;
};

function chordsFromChannel(pat: Pattern, ch: Channel, patternEnd: number): BassChord[] {
  const groups = groupChords(notesOf(pat, ch).filter((n) => !n.mute), 6);
  const out: BassChord[] = [];
  for (const g of groups) {
    const chord = identifyChord(g.map((n) => n.midi));
    if (!chord) continue;
    const start = g[0].start;
    const last = out[out.length - 1];
    if (last && last.chord.name === chord.name && start < last.start + last.length + TICKS_PER_STEP * 4) { last.length = Math.max(last.length, start + Math.max(...g.map((n) => n.length)) - last.start); continue; }
    out.push({ chord, start, length: Math.max(...g.map((n) => n.length)) });
  }
  // Each chord lasts until the next one (stabs and arps would leave gaps otherwise).
  out.forEach((c, k) => { c.length = (out[k + 1]?.start ?? Math.max(patternEnd, c.start + c.length)) - c.start; });
  return out;
}

const makeBasslineTool = defineTool<BassIn>({
  name: 'make_bassline',
  description: 'Schreibt eine Basslinie zu einer Akkordfolge (progression wie bei expand_chords) oder zu den Akkorden, die schon in einem Channel liegen (from_chords_channel). style: root (Grundtöne), octaves (Oktavsprünge), walking (Viertel mit Durchgangstönen), syncopated (Synkopen), 808-glide (lange 808-Noten auf der Kick mit Slide), offbeat (House-Offbeat), pedal (Orgelpunkt auf erstem Grundton), bossa (punktierte Viertel + Quinte), funk (16tel-Ghost/Slap-Groove), melodic (Gegenbewegung/Arpeggio), waltz (3/4 Grundton-Quinte), eighths (Rock-Achtelpuls auf dem Grundton), tresillo (3-3-2: Reggaeton, Afrobeats, Dancehall). avoid_kick true lässt Platz, wo die Kick spielt. approach wählt die Annäherungstöne vor einem Akkordwechsel: diatonic (Skalentöne, Standard) oder chromatic (Halbton von unten oder oben, Standard bei walking, funk und bossa; passt zu Jazz, Funk, Soul, R&B). register legt die Lage der Grundtöne fest (low, mid, high); null wählt sie aus Style, Instrument und Genre: 808 und Sub tief, ein gespielter E-Bass in Pop, Rock und Indie um A1 bis D3. Töne außerhalb des Tonumfangs werden um Oktaven hineinverschoben, das Ergebnis meldet wie viele.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    channel: str('Bass-Channel'),
    progression: nullable(str('Akkordsymbole oder Stufen; null, wenn from_chords_channel gesetzt ist')),
    from_chords_channel: nullable(str('Channel mit Akkorden in diesem Pattern')),
    key: nullable(str('Tonart für Stufen und Durchgangstöne; null: Projekt oder Brief')),
    bars_per_chord: nullable(num('Takte pro Akkord bei progression, Standard 1')),
    style: oneOf(BASS_STYLES),
    avoid_kick: bool('Kick-Positionen frei lassen (nicht bei 808-glide)'),
    velocity: nullable(num('0 bis 1, Standard 0.8')),
    mode: oneOf(['replace', 'append']),
    approach: nullable(oneOf(['diatonic', 'chromatic'], 'Annäherungstöne: diatonic oder chromatic; null: chromatic bei walking, funk, bossa, sonst diatonic')),
    register: nullable(oneOf(['low', 'mid', 'high'], 'Lage der Grundtöne: low E1 bis D#2 (808, Sub, Trap, Club), mid A1 bis G#2 (E-Bass in Pop, Rock, Indie, Hip-Hop), high D2 bis C#3 (heller, melodischer Bass, Synthpop); null: aus Style, Instrument und Genre des Briefs')),
  }),
  describe: (i) => [`Bass ${i.style}${i.approach ? `, Annäherung ${i.approach}` : ''}${i.register ? `, Lage ${i.register}` : ''} auf ${i.channel}`, i.progression ? `Akkorde: ${i.progression}` : `nach Akkorden von ${i.from_chords_channel ?? '?'}`],
  run: (i) => {
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const { ch, lo, hi } = pitchedChannel(p, i.channel);
    const key = resolveKey(i.key, p);
    const bar = ticksPerBar(p.timeSig);
    let chords: BassChord[];
    if (i.progression) {
      const bpc = i.bars_per_chord ?? 1;
      if (!(bpc >= 0.25 && bpc <= 16)) throw new Error('bars_per_chord liegt zwischen 0.25 und 16');
      const len = Math.round(bpc * bar);
      if (len < TICKS_PER_STEP) throw new Error('bars_per_chord ergibt weniger als einen Step');
      chords = parseProgression(i.progression, key?.tonic ?? null, key?.scale ?? 'major').map((chord, k) => ({ chord, start: k * len, length: len }));
    } else if (i.from_chords_channel) {
      const src = findChannel(p, i.from_chords_channel);
      chords = chordsFromChannel(pat, src, patternLengthTicks(pat, p.timeSig));
      if (!chords.length) throw new Error(`In ${src.name} wurden keine Akkorde erkannt`);
    } else throw new Error('progression oder from_chords_channel angeben');
    if (i.velocity !== null && (i.velocity < 0 || i.velocity > 1)) throw new Error('Velocity liegt zwischen 0 und 1');
    const brief = p.songBrief;
    const register = i.register ?? defaultBassRegister(i.style, brief ? `${brief.genre} ${brief.beatGenre ?? ''}` : null, `${ch.instrumentId} ${ch.name}`);
    const bassLo = bassRootFloor(register, lo, hi);
    const raw = makeBassline(chords, {
      style: i.style, lo: bassLo, hi, kicks: kickTicks(p, pat), avoidKick: i.avoid_kick, velocity: i.velocity ?? 0.8,
      barTicks: bar, ...(key ? { tonic: key.tonic, scaleId: key.scale } : {}), ...(i.approach ? { approach: i.approach } : {}),
    });
    const { notes, transposed, dropped } = foldIntoRange(raw, lo, hi);
    if (!notes.length) throw new Error(`Keine Noten im Tonumfang von ${ch.name} (${noteName(lo)} bis ${noteName(hi)})`);
    const total = writeChannelNotes(p, pat, ch, notes, i.mode);
    const range = `${noteName(lo)} bis ${noteName(hi)}`;
    const notesOut = [
      `${notes.length} Bassnoten (${i.style}) über ${chords.map((c) => c.chord.name).join(' ')} in ${pat.id} "${pat.name}" auf ${ch.name}, jetzt ${total} Noten. Lage ${register}${i.register ? '' : ' (automatisch)'}, Grundtöne ab ${noteName(bassLo)}. Tiefster Ton ${noteName(Math.min(...notes.map((n) => n.midi)))}, höchster ${noteName(Math.max(...notes.map((n) => n.midi)))}.`,
      transposed && `${transposed} Noten lagen außerhalb des Tonumfangs (${range}) und wurden um Oktaven in den Umfang verschoben. Oktavsprünge und hohe Durchgangstöne klingen dadurch teils auf derselben Höhe.`,
      dropped && `${dropped} Noten passten auch nach Oktavverschiebung nicht hinein und fehlen.`,
      hi - lo < 12 && `Achtung: Der Tonumfang von ${ch.name} ist kleiner als eine Oktave (${range}).`,
    ];
    if (hi - lo < 24) {
      const alt = ['babyblue-bass', 'growlybass'].filter((id) => id !== ch.instrumentId && getInstrument(id)?.available);
      notesOut.push(`Hinweis: ${ch.instrumentId} hat nur ${range} (${hi - lo} Halbtöne). Für Oktavlinien und Läufe passt ein Bass mit größerem Umfang besser${alt.length ? `, z. B. ${alt.join(' oder ')} (update_channel mit instrument_id)` : ''}.`);
    }
    return notesOut.filter(Boolean).join('\n');
  },
  summary: (i) => `Bass (${i.style}) in ${channelName(i.channel)} geschrieben`,
});

// ---------- drum_pattern, euclid, drum_fill ----------

type DrumIn = { pattern: string | null; genre: (typeof GENRE_IDS)[number]; variant: number | null; density: number | null; bars: number | null; add_missing: boolean; seed: number | null };

const drumPatternTool = defineTool<DrumIn>({
  name: 'drum_pattern',
  description: 'Schreibt ein Genre-Schlagzeugmuster aus den Vorlagen des Beat-Generators als Steps in die passenden Drum-Channels (erkannt an Pad und Name: Kick, Snare, Clap, Hi-Hat …). variant wählt eine andere Taktvorlage je Spur, density 0..1 entscheidet über optionale Schläge und Ghost-Notes. add_missing true legt fehlende Drum-Channels mit dem vorgeschlagenen Instrument an. Hi-Hat-Channels ohne Cut-Gruppe bekommen die der Vorlage (offene und geschlossene Hat schneiden sich ab). rock und indie haben Vorlagen über 4 Takte (Tom-Fill bzw. offene Hat am Ende von Takt 4), dafür bars 4 setzen. Ersetzt die Steps dieser Channels.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    genre: oneOf(GENRE_IDS),
    variant: nullable(int('Vorlage je Spur, 0 bis 3; null: aus dem Song-Brief oder 0')),
    density: nullable(num('0 bis 1; null: aus dem Song-Brief oder 0.5')),
    bars: nullable(int('Takte, 1 bis 4; Standard 1 (Steps wiederholen sich im Pattern)')),
    add_missing: bool('fehlende Drum-Channels anlegen'),
    seed: nullable(int('für die optionalen Schläge; null: Brief-Seed oder 1')),
  }),
  describe: (i) => [`Drums: ${i.genre}${i.variant !== null ? `, Variante ${i.variant}` : ''}${i.density !== null ? `, Dichte ${i.density}` : ''}`, i.add_missing ? 'fehlende Channels anlegen' : ''].filter(Boolean),
  run: (i) => {
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const brief = p.songBrief;
    if (i.density !== null && (i.density < 0 || i.density > 1)) throw new Error('density liegt zwischen 0 und 1');
    const bars = i.bars ?? 1;
    if (bars < 1 || bars > 4) throw new Error('bars liegt zwischen 1 und 4');
    const rows = genreDrumRows(i.genre, {
      variant: i.variant ?? brief?.drums.variant ?? 0, density: i.density ?? brief?.drums.density ?? 0.5,
      seed: i.seed ?? brief?.seeds.drums ?? 1, bars,
    });
    const a = useStudio.getState();
    const done: string[] = [];
    const missing: string[] = [];
    let channels = getProject().channels;
    for (const row of rows) {
      const role = drumRole(row.lane, row.name);
      let ch = channels.find((c) => row.suggest.some((s) => s.id === c.instrumentId && (!s.pad || s.pad === c.pad)))
        ?? channels.find((c) => role !== null && drumRole(c.pad, c.name) === role);
      if (!ch && i.add_missing) {
        const s = row.suggest.find((x) => getInstrument(x.id)?.available);
        if (s) {
          a.addChannel({ instrumentId: s.id, name: row.name, ...(s.pad ? { pad: s.pad } : {}) });
          channels = getProject().channels;
          ch = channels[channels.length - 1];
        }
      }
      if (!ch) { missing.push(row.name); continue; }
      const steps = stepsFromString(row.steps);
      if (steps.length > pat.stepCount) a.setPatternStepCount(pat.id, steps.length);
      a.setSteps(pat.id, ch.id, steps);
      // Open and closed hats choke each other only in a shared cut group.
      const cut = row.cut && !ch.cutGroup ? row.cut : null;
      if (cut) { a.updateChannel(ch.id, { cutGroup: cut }); channels = getProject().channels; }
      done.push(`${ch.name}: ${row.steps}${cut ? ` (Cut-Gruppe ${cut} gesetzt)` : ''}`);
    }
    if (!done.length) throw new Error(`Keine passenden Drum-Channels gefunden (${missing.join(', ')}). add_missing true legt sie an`);
    return [`${i.genre} in ${pat.id} "${pat.name}":`, ...done, missing.length ? `Ohne Channel: ${missing.join(', ')}` : ''].filter(Boolean).join('\n');
  },
  summary: (i) => `Drums (${i.genre}) in „${patternName(i.pattern)}“ gesetzt`,
});

type EuclidIn = { pattern: string | null; channel: string; hits: number; steps: number; rotation: number | null; velocity: number | null };

const euclidTool = defineTool<EuclidIn>({
  name: 'euclid',
  description: 'Verteilt hits Schläge möglichst gleichmäßig auf steps Sechzehntel (euklidischer Rhythmus, Bjorklund) und schreibt sie als Steps in einen Channel; der Zyklus wiederholt sich über das ganze Pattern. Beispiele: E(3,8) x..x..x. Tresillo, E(5,8) Cinquillo, E(5,16) Bossa. rotation verschiebt den Start.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    channel: str('Channel-ID oder Name'),
    hits: int('Anzahl Schläge'),
    steps: int('Zykluslänge in Sechzehnteln, 2 bis 32'),
    rotation: nullable(int('Verschiebung in Steps, Standard 0')),
    velocity: nullable(num('0 bis 1, Standard 0.78')),
  }),
  describe: (i) => [`E(${i.hits},${i.steps})${i.rotation ? ` rotiert ${i.rotation}` : ''} auf ${i.channel}`],
  run: (i) => {
    if (i.steps < 2 || i.steps > 32) throw new Error('steps liegt zwischen 2 und 32');
    if (i.hits < 0 || i.hits > i.steps) throw new Error('hits liegt zwischen 0 und steps');
    if (i.velocity !== null && (i.velocity < 0 || i.velocity > 1)) throw new Error('Velocity liegt zwischen 0 und 1');
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const ch = findChannel(p, i.channel);
    const cycle = bjorklund(i.hits, i.steps, i.rotation ?? 0);
    const len = Math.max(pat.stepCount, i.steps);
    const vel = i.velocity ?? 0.78;
    const old = pat.data[ch.id]?.steps ?? [];
    const steps: Partial<Step>[] = Array.from({ length: len }, (_, k) => ({ ...(old[k] ?? {}), on: cycle[k % i.steps], velocity: vel }));
    const a = useStudio.getState();
    if (len > pat.stepCount) a.setPatternStepCount(pat.id, len);
    a.setSteps(pat.id, ch.id, steps);
    return `E(${i.hits},${i.steps}) = ${rhythmString(cycle)} auf ${ch.name} in "${pat.name}", über ${len} Steps wiederholt.`;
  },
  summary: (i) => `Euklid E(${i.hits},${i.steps}) in ${channelName(i.channel)}`,
});

type FillIn = { pattern: string | null; length: '1b' | '2b' | '1bar'; style: FillStyle; bar: number | null };

const drumFillTool = defineTool<FillIn>({
  name: 'drum_fill',
  description: 'Schreibt einen Fill in die Drum-Steps eines Patterns, am Ende des Patterns oder am Ende von bar. Nutze dafür meist eine Kopie des Groove-Patterns (create_pattern mit clone_from) und setze sie im Arrangement vor einen neuen Teil. style: snare-roll (Sechzehntel mit steigender Lautstärke), tom-run (Toms von hoch nach tief, ohne Toms eine Snare-Rolle), stutter (erste Achtel des Fensters wiederholt), drop-out (alles aus: Luft vor dem nächsten Teil), ghost-build (leise Ghost-Snares in harten Akzent), perc-break (synkopierter Percussion-/Conga-/Rim-Break). length: 1b, 2b oder 1bar.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    length: oneOf(['1b', '2b', '1bar']),
    style: oneOf(['snare-roll', 'tom-run', 'stutter', 'drop-out', 'ghost-build', 'perc-break']),
    bar: nullable(int('Takt im Pattern (1-basiert), an dessen Ende der Fill liegt; null: letzter Takt')),
  }),
  describe: (i) => [`Fill ${i.style}, ${i.length}${i.bar ? `, Ende Takt ${i.bar}` : ''} in ${i.pattern ?? 'aktuellem Pattern'}`],
  run: (i) => {
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const barSteps = ticksPerBar(p.timeSig) / TICKS_PER_STEP;
    const beatSteps = ticksPerBeat(p.timeSig) / TICKS_PER_STEP;
    const rawLen = i.length === '1bar' ? barSteps : i.length === '2b' ? 2 * beatSteps : beatSteps;
    const bars = Math.max(1, Math.ceil(pat.stepCount / barSteps));
    const bar = i.bar ?? bars;
    if (bar < 1 || bar > bars) throw new Error(`bar liegt zwischen 1 und ${bars}`);
    const end = bar * barSteps;
    const from = Math.max(0, end - rawLen);
    const len = end - from;
    const rows: FillRow[] = p.channels
      .filter((c) => { const inst = getInstrument(c.instrumentId); return (inst && isPadInstrument(inst)) || drumRole(c.pad, c.name) !== null; })
      .map((c) => ({ id: c.id, role: drumRole(c.pad, c.name), steps: padSteps(pat.data[c.id]?.steps ?? [], end) }));
    if (!rows.length) throw new Error('Keine Drum-Channels gefunden');
    const { rows: out, used } = applyFill(rows, from, len, i.style);
    if (used.startsWith('keine')) throw new Error(`Fill nicht möglich: ${used}`);
    const a = useStudio.getState();
    if (end > pat.stepCount) a.setPatternStepCount(pat.id, end);
    for (const r of out) a.setSteps(pat.id, r.id, r.steps);
    return `Fill ${used} über ${len} Steps (Step ${from + 1} bis ${end}) in "${pat.name}".`;
  },
  summary: (i) => `Fill (${i.style}) in „${patternName(i.pattern)}“`,
});

// ---------- humanize, apply_swing ----------

type HumanIn = { patterns: string[] | null; channels: string[]; velocity_range: number; timing_ms: number; swing: number | null; seed: number | null };

const hasData = (pat: Pattern, ch: Channel) => { const d = pat.data[ch.id]; return !!d && (d.notes.length > 0 || d.steps.some((s) => s.on)); };

const humanizeTool = defineTool<HumanIn>({
  name: 'humanize',
  description: 'Macht Channels lebendiger, in einem Aufruf für mehrere Patterns und Channels (ein Undo-Schritt): Velocity-Streuung (Schläge auf dem Beat behalten einen kleinen Akzent) und kleine Timing-Abweichungen in Millisekunden; Noten auf der Eins eines Takts rutschen nie vor den Taktstrich. Kick und Snare (nach Pad oder Name) bleiben im Timing auf dem Raster, nur ihre Velocity ändert sich. Steps bekommen nur Velocity-Streuung. swing in Prozent (50 gerade, 54 locker, 58 natürlich, 62 träge, 66 Triolen) verschiebt zusätzlich jede zweite Sechzehntel der Piano-Roll-Noten. channels ["all"] nimmt alle Channels außer der Gesangsmelodie (die folgt dem Songtext), patterns null alle Patterns, in denen die Channels spielen (Instrument-Patterns aus arrange folgen ihrem Quell-Pattern von selbst).',
  mutating: true,
  schema: obj({
    patterns: nullable(arr(str('Pattern-ID oder Name'), 'Diese Patterns; null: alle, in denen die Channels Noten oder Steps haben')),
    channels: arr(str('Channel-ID oder Name'), 'Diese Channels, oder ["all"] für alle'),
    velocity_range: num('± Velocity, 0 bis 0.3; typisch 0.05 bis 0.12'),
    timing_ms: num('± Millisekunden, 0 bis 30; typisch 3 bis 12'),
    swing: nullable(num('Swing in Prozent für die Noten dieser Channels; null: keiner')),
    seed: nullable(int('null: Humanize-Seed des Briefs oder 1')),
  }),
  describe: (i) => [`Humanize ${i.channels.join(', ')}${i.patterns ? ` in ${i.patterns.join(', ')}` : ''}: Velocity ±${i.velocity_range}, Timing ±${i.timing_ms} ms${i.swing !== null ? `, Swing ${i.swing} %` : ''}`],
  run: (i) => {
    if (i.velocity_range < 0 || i.velocity_range > 0.3) throw new Error('velocity_range liegt zwischen 0 und 0.3');
    if (i.timing_ms < 0 || i.timing_ms > 30) throw new Error('timing_ms liegt zwischen 0 und 30');
    if (i.swing !== null && (i.swing < 50 || i.swing > 75)) throw new Error('swing liegt zwischen 50 und 75 Prozent');
    if (!i.channels.length) throw new Error('channels braucht mindestens einen Channel oder ["all"]');
    const p = getProject();
    const all = i.channels.some((c) => c.trim().toLowerCase() === 'all');
    // The guide melody is written from the lyrics; humanizing it would pull it off the syllables.
    const chans = all ? p.channels.filter((c) => c.name !== MELODY_NAME) : [...new Map(i.channels.map((c) => {
      const ch = findChannel(p, c);
      if (ch.name === MELODY_NAME) throw new Error(`„${MELODY_NAME}“ ist die Führungsmelodie aus dem Songtext und wird nicht humanisiert, sonst passt sie nicht mehr zu den Silben. Ändere die Melodie mit write_lyrics und lass den Channel hier weg.`);
      return [ch.id, ch];
    })).values()];
    // Split copies follow their source on their own; humanizing both would give two different results.
    const sourceIds = new Set(p.patterns.flatMap((x) => (x.splitOf ? [x.splitOf.pattern] : [])));
    const pats = i.patterns
      ? [...new Map(i.patterns.map((x) => { const pt = findPattern(p, x); return [pt.id, pt]; })).values()]
      : p.patterns.filter((pt) => !(pt.splitOf && sourceIds.has(pt.splitOf.pattern) && p.patterns.some((x) => x.id === pt.splitOf!.pattern)));
    const baseSeed = i.seed ?? p.songBrief?.seeds.humanize ?? 1;
    const timingTicks = Math.round(msToTicks(i.timing_ms, p.bpm));
    const barTicks = ticksPerBar(p.timeSig);
    const a = useStudio.getState();
    const lines: string[] = [];
    let k = 0;
    for (const pat of pats) {
      for (const ch of chans) {
        const cur = getProject().patterns.find((x) => x.id === pat.id)!;
        if (!hasData(cur, ch)) continue;
        const d = cur.data[ch.id];
        const role = drumRole(ch.pad, ch.name);
        const protect = role === 'kick' || role === 'snare' || role === 'clap';
        const seed = baseSeed + 7919 * k++;
        const parts: string[] = [];
        if (d.steps.some((s) => s.on)) {
          a.setSteps(cur.id, ch.id, humanizeSteps(d.steps, seed, i.velocity_range));
          parts.push(`${d.steps.filter((s) => s.on).length} Steps`);
        }
        if (d.notes.length) {
          let notes = notesOf(cur, ch);
          if (i.swing !== null && !protect) notes = swingNotes(notes, i.swing);
          notes = humanizeNotes(notes, { seed, velocityRange: i.velocity_range, timingTicks, protectTiming: protect, endTick: patternLengthTicks(cur, p.timeSig), barTicks });
          writeChannelNotes(p, cur, ch, notes, 'replace');
          parts.push(`${notes.length} Noten`);
        }
        lines.push(`${ch.name} in "${cur.name}": ${parts.join(' und ')}${protect ? ', Timing auf dem Raster (Kick/Snare)' : ''}`);
      }
    }
    const who = `${chans.map((c) => c.name).join(', ')} ${chans.length === 1 ? 'hat' : 'haben'}`;
    if (!lines.length) throw new Error(i.patterns ? `${who} in ${i.patterns.join(', ')} weder Noten noch Steps` : `${who} in keinem Pattern Noten oder Steps`);
    return [`Humanize auf ${lines.length} Channel-Pattern-Paaren:`, ...lines].join('\n');
  },
  summary: (i, r) => `Humanisiert: ${i.channels.some((c) => c.trim().toLowerCase() === 'all') ? 'alle Channels' : i.channels.map(channelName).join(', ')} (${/auf (\d+)/.exec(r)?.[1] ?? '?'} Paare)`,
});

type SwingIn = { percent: number; pattern: string | null; channel: string | null; grid: '16' | '8' | null };

const applySwingTool = defineTool<SwingIn>({
  name: 'apply_swing',
  description: 'Swing in MPC-Prozent: 50 gerade, 54 locker, 58 natürlich, 62 träge, 66 Triolen-Shuffle (Faustwerte). channel null setzt den Swing des ganzen Projekts (wirkt auf alle Steps); mit channel werden nur die Piano-Roll-Noten dieses Channels verschoben, damit z. B. Hi-Hats swingen und die Kick gerade bleibt. Der Projekt-Swing wirkt nur auf Sechzehntel; für Achtel-Swing (Jazz-Ride, Blues-Shuffle, Boom-Bap-Achtel) channel angeben und grid "8".',
  mutating: true,
  schema: obj({
    percent: num('50 bis 75'),
    pattern: nullable(str('Pattern bei channel; null für das aktuelle')),
    channel: nullable(str('null: Projekt-Swing')),
    grid: nullable(oneOf(['16', '8'], 'Raster für channel: "16" Sechzehntel (Standard), "8" Achtel-Swing')),
  }),
  describe: (i) => [`Swing ${i.percent} %${i.channel ? ` auf ${i.channel}` : ' für das Projekt'}`],
  run: (i) => {
    if (i.percent < 50 || i.percent > 75) throw new Error('Swing liegt zwischen 50 und 75 Prozent');
    const p = getProject();
    if (!i.channel) {
      useStudio.getState().setSwing(swingPercentToProject(i.percent));
      return `Projekt-Swing ${i.percent} % (Regler ${round(swingPercentToProject(i.percent))}).`;
    }
    const pat = findPattern(p, i.pattern);
    const ch = findChannel(p, i.channel);
    const notes = notesOf(pat, ch);
    if (!notes.length) throw new Error(`${ch.name} hat in ${pat.name} keine Piano-Roll-Noten. Für Steps den Projekt-Swing nutzen (channel null)`);
    writeChannelNotes(p, pat, ch, swingNotes(notes, i.percent, i.grid === '8' ? 2 * TICKS_PER_STEP : TICKS_PER_STEP), 'replace');
    return `Swing ${i.percent} %${i.grid === '8' ? ' (Achtel)' : ''} auf ${notes.length} Noten von ${ch.name} in "${pat.name}".`;
  },
  summary: (i) => `Swing ${i.percent} %${i.channel ? ` auf ${channelName(i.channel)}` : ''}`,
});

// ---------- transform_motif ----------

const MOTIF_OPS = ['transpose', 'invert', 'retrograde', 'augment', 'diminish', 'displace', 'sequence'] as const;

type MotifIn = {
  pattern: string | null; channel: string; from_bar: number | null; to_bar: number | null;
  ops: { op: (typeof MOTIF_OPS)[number]; amount: number | null }[]; key: string | null; place: 'replace' | 'after' | 'at_bar'; at_bar: number | null;
};

const transformMotifTool = defineTool<MotifIn>({
  name: 'transform_motif',
  description: 'Variiert ein Motiv statt es zu kopieren. Quelle: die Noten des Channels in den Takten from_bar bis to_bar (inklusive; null: alle). ops der Reihe nach: transpose (amount Halbtöne), sequence (amount Skalenstufen in der Tonart), invert (Spiegelung um den ersten Ton, diatonisch), retrograde (rückwärts), augment / diminish (Dauer mal bzw. durch amount, Standard 2), displace (amount Sechzehntel nach hinten oder vorne). place: replace ersetzt die Quelle, after hängt die Variation direkt dahinter an (Frage und Antwort), at_bar setzt sie an den Anfang von at_bar.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    channel: str('Channel-ID oder Name'),
    from_bar: nullable(int('erster Takt der Quelle, 1-basiert')),
    to_bar: nullable(int('letzter Takt der Quelle, inklusive')),
    ops: arr(obj({ op: oneOf(MOTIF_OPS), amount: nullable(num('je nach op, sonst null')) })),
    key: nullable(str('Tonart für sequence und invert; null: Projekt oder Brief')),
    place: oneOf(['replace', 'after', 'at_bar']),
    at_bar: nullable(int('Zieltakt bei place at_bar')),
  }),
  describe: (i) => [`Motiv ${i.channel}${i.from_bar ? `, Takt ${i.from_bar}${i.to_bar ? ` bis ${i.to_bar}` : ''}` : ''}`, `${i.ops.map((o) => `${o.op}${o.amount !== null ? ` ${o.amount}` : ''}`).join(' → ')}, ${i.place}${i.at_bar ? ` ${i.at_bar}` : ''}`],
  run: (i) => {
    if (!i.ops.length) throw new Error('Mindestens eine Operation angeben');
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const ch = findChannel(p, i.channel);
    const bar = ticksPerBar(p.timeSig);
    if (i.from_bar !== null && i.from_bar < 1) throw new Error('from_bar beginnt bei 1');
    if (i.to_bar !== null && i.to_bar < 1) throw new Error('to_bar beginnt bei 1');
    const t0 = i.from_bar !== null ? (i.from_bar - 1) * bar : 0;
    const t1 = i.to_bar !== null ? i.to_bar * bar : Infinity;
    if (t1 <= t0) throw new Error('to_bar liegt vor from_bar');
    const all = notesOf(pat, ch);
    const src = all.filter((n) => n.start >= t0 && n.start < t1);
    if (!src.length) throw new Error(`${ch.name} hat in diesem Bereich keine Noten`);
    const key = resolveKey(i.key, p);
    const ops: MotifOp[] = i.ops.map((o) => {
      switch (o.op) {
        case 'transpose': if (o.amount === null) throw new Error('transpose braucht amount'); return { op: 'transpose', semitones: o.amount };
        case 'sequence': if (o.amount === null) throw new Error('sequence braucht amount'); if (!key) throw new Error('sequence braucht eine Tonart (key)'); return { op: 'sequence', steps: Math.round(o.amount) };
        case 'invert': return { op: 'invert' };
        case 'retrograde': return { op: 'retrograde' };
        case 'augment': return { op: 'augment', factor: o.amount ?? 2 };
        case 'diminish': return { op: 'diminish', factor: o.amount ?? 2 };
        case 'displace': if (o.amount === null) throw new Error('displace braucht amount'); return { op: 'displace', ticks: Math.round(o.amount) * TICKS_PER_STEP };
      }
    });
    const varied = transformMotif(src, ops, key ? { tonic: key.tonic, scaleId: key.scale } : undefined);
    const srcStart = Math.min(...src.map((n) => n.start));
    const baseBar = i.from_bar !== null ? t0 : Math.floor(srcStart / bar) * bar;
    const srcEnd = Number.isFinite(t1) ? t1 : Math.ceil(endOf(src) / bar) * bar;
    const offset = i.place === 'replace' ? srcStart : i.place === 'after' ? srcEnd + (srcStart - baseBar) : (() => {
      if (!i.at_bar || i.at_bar < 1) throw new Error('place at_bar braucht at_bar ab 1');
      return (i.at_bar - 1) * bar + (srcStart - baseBar);
    })();
    const placed = varied.map((n) => ({ ...n, start: n.start + offset }));
    const kept = i.place === 'replace' ? all.filter((n) => !(n.start >= t0 && n.start < t1)) : all;
    const total = writeChannelNotes(p, pat, ch, [...kept, ...placed], 'replace');
    const end = endOf(placed);
    const barSteps = bar / TICKS_PER_STEP;
    const steps = Math.ceil(end / TICKS_PER_STEP);
    if (steps > pat.stepCount) useStudio.getState().setPatternStepCount(pat.id, Math.ceil(steps / barSteps) * barSteps);
    return `${placed.length} variierte Noten (${i.ops.map((o) => o.op).join(', ')}) ab ${formatPos(Math.min(...placed.map((n) => n.start)), p.timeSig)} in "${pat.name}" auf ${ch.name}, jetzt ${total} Noten.`;
  },
  summary: (i) => `Motiv variiert (${i.ops.map((o) => o.op).join(', ')}) in ${channelName(i.channel)}`,
});

// ---------- build_up ----------

type BuildIn = { drop_bar: number; bars: number; intensity: number; filter_sweep: boolean; riser: boolean; silence_beat: boolean };

const buildUpTool = defineTool<BuildIn>({
  name: 'build_up',
  description: 'Baut einen Spannungsaufbau vor einen Drop im Arrangement: neues Pattern mit Snare-Roll, die sich verdichtet (Viertel, Achtel, Sechzehntel) und lauter wird, auf einer eigenen Playlist-Spur in den bars Takten vor drop_bar. filter_sweep: Hochpassfilter auf dem Master, per Automation steigend, am Drop wieder offen. riser: Riser-Pad des FX-Instruments, falls vorhanden. silence_beat: der letzte Schlag vor dem Drop bleibt im Build-up leer, und Pattern-Clips, die genau dort enden, werden um einen Schlag gekürzt.',
  mutating: true,
  schema: obj({
    drop_bar: int('Takt im Song, an dem der Drop beginnt (1-basiert)'),
    bars: int('Länge des Aufbaus in Takten, 2 bis 16; typisch 4 oder 8'),
    intensity: num('0 bis 1: wie hoch der Filter geht und wie laut die Rolle endet'),
    filter_sweep: bool('Hochpass-Automation auf dem Master'),
    riser: bool('Riser-Sound, wenn ein FX-Instrument mit Riser existiert'),
    silence_beat: bool('ein Schlag Stille vor dem Drop'),
  }),
  describe: (i) => [`Build-up: ${i.bars} Takte vor Takt ${i.drop_bar}, Intensität ${i.intensity}`, [i.filter_sweep && 'Filter-Sweep', i.riser && 'Riser', i.silence_beat && '1 Schlag Stille'].filter(Boolean).join(', ')],
  run: (i) => {
    if (i.bars < 2 || i.bars > 16) throw new Error('bars liegt zwischen 2 und 16');
    if (i.intensity < 0 || i.intensity > 1) throw new Error('intensity liegt zwischen 0 und 1');
    if (i.drop_bar - i.bars < 1) throw new Error(`Der Aufbau braucht ${i.bars} Takte vor dem Drop, drop_bar muss mindestens ${i.bars + 1} sein`);
    const p = getProject();
    const bar = ticksPerBar(p.timeSig);
    const beat = ticksPerBeat(p.timeSig);
    const drop = (i.drop_bar - 1) * bar;
    const start = drop - i.bars * bar;
    const a = useStudio.getState();
    const snare = p.channels.find((c) => drumRole(c.pad, c.name) === 'snare') ?? p.channels.find((c) => drumRole(c.pad, c.name) === 'clap');
    if (!snare) throw new Error('Kein Snare- oder Clap-Channel gefunden. Erst einen anlegen');
    const report: string[] = [];
    const steps = i.bars * (bar / TICKS_PER_STEP);
    if (steps > MAX_PATTERN_STEPS) throw new Error(`build_up geht bis ${MAX_PATTERN_STEPS} Steps (${round((MAX_PATTERN_STEPS * TICKS_PER_STEP) / bar, 2)} Takte bei dieser Taktart)`);
    const patId = a.addPattern(`Build-up ${i.drop_bar}`);
    a.setPatternStepCount(patId, steps);
    const silentFrom = i.silence_beat ? steps - beat / TICKS_PER_STEP : steps;
    const peak = 0.6 + 0.4 * i.intensity;
    const roll: Partial<Step>[] = Array.from({ length: steps }, (_, k) => {
      const prog = k / steps;
      const every = prog < 0.5 ? 4 : prog < 0.75 ? 2 : 1;
      const on = k < silentFrom && k % every === 0;
      return { on, velocity: Math.round((0.35 + (peak - 0.35) * prog) * 100) / 100 };
    });
    a.setSteps(patId, snare.id, roll);
    report.push(`Snare-Roll auf ${snare.name}: Viertel, dann Achtel, dann Sechzehntel, Velocity 0.35 bis ${round(peak)}`);
    if (i.riser) {
      const fx = getInstrument('fx');
      const pad = fx?.available ? fx.pads?.find((x) => x.id === 'riser') : undefined;
      if (pad) {
        let riser = getProject().channels.find((c) => c.instrumentId === 'fx' && c.pad === 'riser');
        if (!riser) { a.addChannel({ instrumentId: 'fx', pad: 'riser', name: 'Riser' }); riser = getProject().channels.at(-1)!; }
        a.setNotes(patId, riser.id, [{ start: 0, length: silentFrom * TICKS_PER_STEP, midi: riser.rootMidi, pad: 'riser', velocity: 0.5 + 0.4 * i.intensity }]);
        report.push(`Riser auf ${riser.name}`);
      } else report.push('Kein Riser-Instrument gefunden, Riser übersprungen');
    }
    const track = a.addPlaylistTrack('Build-up');
    a.placeClip({ kind: 'pattern', trackId: track, start, length: i.bars * bar, patternId: patId } as Parameters<typeof a.placeClip>[0]);
    report.push(`Pattern "Build-up ${i.drop_bar}" auf neuer Spur, Takt ${i.drop_bar - i.bars} bis ${i.drop_bar - 1}`);
    if (i.filter_sweep) {
      const master = getProject().mixer.tracks.find((t) => t.id === 'master');
      let slot = master?.fx.find((f) => f.type === 'filter' && f.params.type === 1);
      const slotId = slot?.id ?? a.addFx('master', 'filter', { type: 1, frequency: 20, q: 0.9 });
      if (!slotId) report.push('Filter konnte nicht auf den Master gelegt werden');
      else {
        const top = Math.round(300 + 1700 * i.intensity);
        const autoTrack = a.addPlaylistTrack('Automation Build-up');
        a.addAutomationClip({
          target: `mixer/master/fx/${slotId}/frequency`, trackId: autoTrack, start, length: i.bars * bar + beat, name: 'Hochpass Build-up',
          points: [{ tick: 0, value: 20, curve: 'linear' }, { tick: i.bars * bar - beat, value: top, curve: 'hold' }, { tick: i.bars * bar, value: 20, curve: 'hold' }],
        });
        report.push(`Hochpass auf dem Master: 20 Hz bis ${top} Hz, am Drop wieder 20 Hz`);
      }
    }
    if (i.silence_beat) {
      const cut = getProject().playlist.clips.filter((c) => c.kind === 'pattern' && c.trackId !== track && c.start + c.length === drop && c.length > beat);
      for (const c of cut) a.updateClip(c.id, { length: c.length - beat });
      report.push(cut.length ? `${cut.length} Clip(s) vor dem Drop um einen Schlag gekürzt` : 'Keine Clips enden genau am Drop; prüfe, ob dort Stille entsteht');
    }
    return report.join('\n');
  },
  summary: (i) => `Build-up vor Takt ${i.drop_bar} (${i.bars} Takte)`,
});

// ---------- analyze_song ----------

const analyzeSongTool = defineTool<{ pattern: string | null }>({
  name: 'analyze_song',
  description: 'Prüft den Song gegen die Anti-Generik-Checkliste, ohne etwas zu ändern: Wiederholung der Teile, Abwechslung alle 8 Takte, längste statische Strecke, Melodie (Tonumfang, Sprünge, Höhepunkt), Anteil Akkordtöne, Synkopierung, Velocity-Streuung, Dichte pro Teil und fehlende Übergänge an Teilgrenzen. Liest das Arrangement; ohne Arrangement das Pattern (pattern oder das aktuelle). Gibt konkrete Hinweise in Musikersprache.',
  mutating: false,
  schema: obj({ pattern: nullable(str('nur ohne Arrangement: Pattern-ID oder Name, null für das aktuelle')) }),
  describe: () => ['Song analysieren'],
  run: (i) => {
    const p = getProject();
    const infos: ChannelInfo[] = p.channels.map((c) => {
      const inst = getInstrument(c.instrumentId);
      const pad = !!inst && isPadInstrument(inst);
      return { id: c.id, name: c.name, pad, drum: pad || drumRole(c.pad, c.name) !== null || /drum|perc/i.test(inst?.category ?? '') };
    });
    let fallback: string | null = null;
    if (!p.playlist.clips.some((c) => c.kind === 'pattern')) {
      fallback = i.pattern ? findPattern(p, i.pattern).id : (useSession.getState().currentPatternId ?? p.patterns[0]?.id ?? null);
    }
    const lengths = new Map(p.patterns.map((x) => [x.id, patternLengthTicks(x, p.timeSig)]));
    const song = flattenSong(p, infos, (id) => lengths.get(id) ?? ticksPerBar(p.timeSig), ticksPerBar(p.timeSig), fallback);
    if (!song.channels.length) return 'Der Song enthält noch keine Noten oder Steps.';
    return formatSongAnalysis(measureSong(song), song);
  },
});

export const COMPOSE_TOOLS = [
  planSong, expandChordsTool, makeBasslineTool, drumPatternTool, euclidTool, drumFillTool, humanizeTool, applySwingTool,
  transformMotifTool, buildUpTool, analyzeSongTool,
];

