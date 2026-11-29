import { getInstrument, getManifest, isPadInstrument, rangeFor } from '../../engine/manifest';
import { patternLengthTicks, ticksPerBar, ticksPerBeat } from '../../model/time';
import { TICKS_PER_STEP, type Channel, type Pattern, type Project, type Step } from '../../model/types';
import { flattenSong, formatSongAnalysis, measureSong, type ChannelInfo } from '../../music/analyze';
import { expandChords, identifyChord, makeBassline, parsePitchClass, parseProgression, pcName, voiceMovement, type BassChord, type BassStyle } from '../../music/harmony';
import { transformMotif, type MotifOp } from '../../music/motif';
import { groupChords, type NoteLike } from '../../music/ops';
import {
  applyFill, bjorklund, drumRole, genreDrumRows, humanizeNotes, humanizeSteps, msToTicks, rhythmString, stepsFromString,
  swingNotes, swingPercentToProject, type FillRow, type FillStyle,
} from '../../music/rhythm';
import {
  BRIEF_GENRES, BRIEF_MODES, DIMENSIONS, formatBrief, matchGenre, rollBrief, SONG_LENGTHS, SOUND_PALETTES,
  type BriefLocks, type BriefMode, type CatalogEntry, type Dimension, type SongBrief, type SongLength, type SoundPalette,
} from '../../music/seed';
import { emptyStep } from '../../model/defaults';
import { getProject, useStudio } from '../../store';
import type { NoteInput } from '../../store/slices/patterns';
import { useSession } from '../../store/session';
import { resolveSeed, useCreativeSettings } from '../creative';
import { channelName, findChannel, findPattern, formatPos, MAX_CHANNEL_NOTES, MAX_NOTE_BARS, MAX_NOTES_PER_CALL, noteName, patternName, round } from '../notation';
import { arr, bool, int, nullable, num, obj, oneOf, str, type Schema } from '../schema';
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
    const m = /^\s*([A-Ha-h][#b]?)(m(?![a-z]))?\s*([A-Za-z-]+)?\s*$/.exec(text);
    const tonic = m ? parsePitchClass(m[1]) : null;
    if (tonic === null) throw new Error(`Tonart "${text}" nicht lesbar, z. B. A minor, F# dorian, Eb`);
    const word = m![3]?.toLowerCase().replace(/\s+/g, '');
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
  description: 'Würfelt aus dem Kreativ-Seed einen Song-Brief und speichert ihn im Projekt: Tonart, Modus, Taktart, Tempo, Swing, Akkordfolgen für Strophe, Chorus und Bridge, harmonischer Rhythmus, Form mit Taktzahlen und Energie, Phrasenbau, Hook-Archetyp, Melodie-Technik, Bass-Konzept, Textur, Drum-Variante, Instrumentvorschläge aus dem Katalog, Übergänge und Signature Moves. Rufe es vor einem neuen Song auf und baue danach auf dem Brief auf. Gleicher Seed ergibt denselben Brief. locks halten einzelne Werte fest (inkl. timeSig, soundPalette, length), reroll würfelt nur die genannten Dimensionen des aktuellen Briefs neu. apply true setzt Tempo, Taktart, Swing und Tonart im Projekt.',
  mutating: true,
  schema: obj({
    genre: nullable(str(`Genre (${BRIEF_GENRES.join(', ')}); freie Beschreibungen werden zugeordnet; null: aus dem Seed`)),
    mood: nullable(str('Stimmung in Worten, z. B. "melancholisch, nachts"')),
    reference: nullable(str('Referenz-Künstler oder Song, nur als Notiz im Brief')),
    seed: SEED_SCHEMA,
    locks: nullable(obj({
      key: nullable(str('Grundton wie A, F#, Bb')),
      mode: nullable(oneOf(BRIEF_MODES)),
      timeSig: nullable(str('Taktart, z. B. "4/4", "3/4", "6/8", "5/4", "7/8"')),
      tempo: nullable(num('BPM')),
      swing: nullable(num('MPC-Swing in Prozent, 50 gerade bis 66 Triolen')),
      progression: nullable(str('Akkordfolge als Stufen, z. B. "i VI III VII"')),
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
    a.setSongBrief(brief);
    if (i.apply) {
      a.setBpm(brief.tempo);
      a.setTimeSig(brief.timeSig.num, brief.timeSig.den);
      a.setSwing(swingPercentToProject(brief.swing));
      a.setProjectKey({ root: brief.key.root, scale: brief.mode });
    }
    return `${formatBrief(brief)}${i.apply ? '\nIm Projekt gesetzt: Tempo, Taktart, Swing und Tonart.' : ''}`;
  },
  summary: () => {
    const b = getProject().songBrief;
    return b ? `Song-Brief: ${b.genreName}, ${b.key.name} ${b.mode}, ${b.timeSig.num}/${b.timeSig.den}, ${b.tempo} BPM (Seed ${b.seed})` : 'Kein Song-Brief (Seed aus)';
  },
});

// ---------- expand_chords ----------

const CHORD_RHYTHMS = ['whole', 'half', 'quarter', 'stabs', 'pump8', 'syncopated', 'bossa', 'waltz', 'broken', 'arp-up', 'arp-down', 'arp-updown', 'skank', 'charleston'] as const;
const VOICINGS = ['close', 'open', 'spread', 'quartal', 'rootless', 'power'] as const;

type ChordsIn = {
  pattern: string | null; channel: string; progression: string; key: string | null; bars_per_chord: number | null;
  start_bar: number | null; rhythm: string; voicing: (typeof VOICINGS)[number]; octave: number | null; voice_leading: boolean;
  velocity: number | null; mode: 'replace' | 'append';
};

const expandChordsTool = defineTool<ChordsIn>({
  name: 'expand_chords',
  description: `Schreibt eine Akkordfolge als Noten mit Stimmführung (jeder Akkord wird so umgekehrt, dass die Stimmen sich möglichst wenig bewegen). progression: Akkordsymbole ("Am7 Fmaj7 C G/B") oder Stufen ("i VI III VII", "ii7 V7 Imaj7", auch bVII, V/V). Stufen brauchen eine Tonart (key, sonst die des Projekts oder Song-Briefs). rhythm: ${CHORD_RHYTHMS.join(', ')} oder ein Step-Raster je Sechzehntel ("X..x..x.", - hält, . Pause). voicing: close, open (Drop 2), spread (Bass plus offene Lage), quartal (Quartvoicing, modern/schwebend), rootless (ohne Grundton für Jazz/Neo-Soul über eigenem Bass), power (1-5-8 für Rock/Metal). skank: kurze Chops auf 2 und 4 (Reggae One-Drop), charleston: Jazz-Comping auf 1 und der Und von 2. Ein Akkord dauert bars_per_chord Takte (Standard 1).`,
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
  }),
  describe: (i) => [`Akkorde: ${i.progression} auf ${i.channel}`, `${i.rhythm}, ${i.voicing}${i.voice_leading ? ', Stimmführung' : ''}${i.key ? `, ${i.key}` : ''}${i.bars_per_chord ? `, ${i.bars_per_chord} Takt(e) pro Akkord` : ''}`],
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
    const { notes, voicings } = expandChords(chords, {
      chordTicks, start, rhythm: i.rhythm, voicing: i.voicing, octave: i.octave ?? 4, voiceLeading: i.voice_leading,
      velocity: i.velocity ?? 0.75, lo, hi,
    });
    const total = writeChannelNotes(p, pat, ch, notes, i.mode);
    const moves = voicings.slice(1).map((v, k) => voiceMovement(voicings[k], v));
    const avg = moves.length ? round(moves.reduce((s, x) => s + x, 0) / moves.length, 1) : 0;
    const steps = Math.ceil(endOf(notes) / TICKS_PER_STEP);
    if (steps > pat.stepCount) useStudio.getState().setPatternStepCount(pat.id, Math.min(stepCountFor(p, MAX_NOTE_BARS), Math.ceil(steps / 16) * 16));
    return [
      `${notes.length} Noten für ${chords.length} Akkorde in ${pat.id} "${pat.name}" auf ${ch.name} (${keyLabel(key)}), jetzt ${total} Noten, Ende ${formatPos(endOf(notes), p.timeSig)}.`,
      `Voicings: ${chords.map((c, k) => `${c.name} [${voicings[k].map(noteName).join(' ')}]`).join(', ')}`,
      `Mittlere Bewegung pro Akkordwechsel: ${avg} Halbtöne.`,
    ].join('\n');
  },
  summary: (i) => `Akkorde ${i.progression} in ${channelName(i.channel)} geschrieben`,
});

// ---------- make_bassline ----------

const BASS_STYLES = ['root', 'octaves', 'walking', 'syncopated', '808-glide', 'offbeat', 'pedal', 'bossa', 'funk', 'melodic', 'waltz', 'eighths', 'tresillo'] as const satisfies readonly BassStyle[];

type BassIn = {
  pattern: string | null; channel: string; progression: string | null; from_chords_channel: string | null; key: string | null;
  bars_per_chord: number | null; style: BassStyle; avoid_kick: boolean; velocity: number | null; mode: 'replace' | 'append';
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
  description: 'Schreibt eine Basslinie zu einer Akkordfolge (progression wie bei expand_chords) oder zu den Akkorden, die schon in einem Channel liegen (from_chords_channel). style: root (Grundtöne), octaves (Oktavsprünge), walking (Viertel mit Durchgangstönen), syncopated (Synkopen), 808-glide (lange 808-Noten auf der Kick mit Slide), offbeat (House-Offbeat), pedal (Orgelpunkt auf erstem Grundton), bossa (punktierte Viertel + Quinte), funk (16tel-Ghost/Slap-Groove), melodic (Gegenbewegung/Arpeggio), waltz (3/4 Grundton-Quinte), eighths (Rock-Achtelpuls auf dem Grundton), tresillo (3-3-2: Reggaeton, Afrobeats, Dancehall). avoid_kick true lässt Platz, wo die Kick spielt.',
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
  }),
  describe: (i) => [`Bass ${i.style} auf ${i.channel}`, i.progression ? `Akkorde: ${i.progression}` : `nach Akkorden von ${i.from_chords_channel ?? '?'}`],
  run: (i) => {
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const { ch, lo, hi } = pitchedChannel(p, i.channel);
    const key = resolveKey(i.key, p);
    const bar = ticksPerBar(p.timeSig);
    let chords: BassChord[];
    if (i.progression) {
      const bpc = i.bars_per_chord ?? 1;
      if (!(bpc > 0 && bpc <= 16)) throw new Error('bars_per_chord liegt zwischen 0.25 und 16');
      const len = Math.round(bpc * bar);
      chords = parseProgression(i.progression, key?.tonic ?? null, key?.scale ?? 'major').map((chord, k) => ({ chord, start: k * len, length: len }));
    } else if (i.from_chords_channel) {
      const src = findChannel(p, i.from_chords_channel);
      chords = chordsFromChannel(pat, src, patternLengthTicks(pat, p.timeSig));
      if (!chords.length) throw new Error(`In ${src.name} wurden keine Akkorde erkannt`);
    } else throw new Error('progression oder from_chords_channel angeben');
    if (i.velocity !== null && (i.velocity < 0 || i.velocity > 1)) throw new Error('Velocity liegt zwischen 0 und 1');
    const bassLo = Math.max(lo, 28);
    const notes = makeBassline(chords, {
      style: i.style, lo: bassLo, hi, kicks: kickTicks(p, pat), avoidKick: i.avoid_kick, velocity: i.velocity ?? 0.8,
      barTicks: bar, ...(key ? { tonic: key.tonic, scaleId: key.scale } : {}),
    }).filter((n) => n.midi >= lo && n.midi <= hi);
    if (!notes.length) throw new Error(`Keine Noten im Tonumfang von ${ch.name} (${noteName(lo)} bis ${noteName(hi)})`);
    const total = writeChannelNotes(p, pat, ch, notes, i.mode);
    return `${notes.length} Bassnoten (${i.style}) über ${chords.map((c) => c.chord.name).join(' ')} in ${pat.id} "${pat.name}" auf ${ch.name}, jetzt ${total} Noten. Tiefster Ton ${noteName(Math.min(...notes.map((n) => n.midi)))}, höchster ${noteName(Math.max(...notes.map((n) => n.midi)))}.`;
  },
  summary: (i) => `Bass (${i.style}) in ${channelName(i.channel)} geschrieben`,
});

// ---------- drum_pattern, euclid, drum_fill ----------

type DrumIn = { pattern: string | null; genre: (typeof GENRE_IDS)[number]; variant: number | null; density: number | null; bars: number | null; add_missing: boolean; seed: number | null };

const drumPatternTool = defineTool<DrumIn>({
  name: 'drum_pattern',
  description: 'Schreibt ein Genre-Schlagzeugmuster aus den Vorlagen des Beat-Generators als Steps in die passenden Drum-Channels (erkannt an Pad und Name: Kick, Snare, Clap, Hi-Hat …). variant wählt eine andere Taktvorlage je Spur, density 0..1 entscheidet über optionale Schläge und Ghost-Notes. add_missing true legt fehlende Drum-Channels mit dem vorgeschlagenen Instrument an. Ersetzt die Steps dieser Channels.',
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
      done.push(`${ch.name}: ${row.steps}`);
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

const FILL_LENGTHS: Record<string, number> = { '1b': 4, '2b': 8, '1bar': 16 };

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
    const len = FILL_LENGTHS[i.length];
    const barSteps = ticksPerBar(p.timeSig) / TICKS_PER_STEP;
    const bars = Math.max(1, Math.ceil(pat.stepCount / barSteps));
    const bar = i.bar ?? bars;
    if (bar < 1 || bar > bars) throw new Error(`bar liegt zwischen 1 und ${bars}`);
    const end = bar * barSteps;
    const from = end - len;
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

type HumanIn = { pattern: string | null; channel: string; velocity_range: number; timing_ms: number; swing: number | null; seed: number | null };

const humanizeTool = defineTool<HumanIn>({
  name: 'humanize',
  description: 'Macht einen Channel lebendiger: Velocity-Streuung (Schläge auf dem Beat behalten einen kleinen Akzent) und kleine Timing-Abweichungen in Millisekunden. Kick und Snare (nach Pad oder Name) bleiben im Timing auf dem Raster, nur ihre Velocity ändert sich. Steps bekommen nur Velocity-Streuung. swing in Prozent (50 gerade, 54 locker, 58 natürlich, 62 träge, 66 Triolen) verschiebt zusätzlich jede zweite Sechzehntel der Piano-Roll-Noten.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    channel: str('Channel-ID oder Name'),
    velocity_range: num('± Velocity, 0 bis 0.3; typisch 0.05 bis 0.12'),
    timing_ms: num('± Millisekunden, 0 bis 30; typisch 3 bis 12'),
    swing: nullable(num('Swing in Prozent für die Noten dieses Channels; null: keiner')),
    seed: nullable(int('null: Humanize-Seed des Briefs oder 1')),
  }),
  describe: (i) => [`Humanize ${i.channel}: Velocity ±${i.velocity_range}, Timing ±${i.timing_ms} ms${i.swing !== null ? `, Swing ${i.swing} %` : ''}`],
  run: (i) => {
    if (i.velocity_range < 0 || i.velocity_range > 0.3) throw new Error('velocity_range liegt zwischen 0 und 0.3');
    if (i.timing_ms < 0 || i.timing_ms > 30) throw new Error('timing_ms liegt zwischen 0 und 30');
    if (i.swing !== null && (i.swing < 50 || i.swing > 75)) throw new Error('swing liegt zwischen 50 und 75 Prozent');
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const ch = findChannel(p, i.channel);
    const role = drumRole(ch.pad, ch.name);
    const protect = role === 'kick' || role === 'snare' || role === 'clap';
    const seed = i.seed ?? p.songBrief?.seeds.humanize ?? 1;
    const a = useStudio.getState();
    const d = pat.data[ch.id];
    if (!d || (!d.notes.length && !d.steps.some((s) => s.on))) throw new Error(`${ch.name} hat in ${pat.name} weder Noten noch Steps`);
    const parts: string[] = [];
    if (d.steps.some((s) => s.on)) {
      a.setSteps(pat.id, ch.id, humanizeSteps(d.steps, seed, i.velocity_range));
      parts.push(`${d.steps.filter((s) => s.on).length} Steps`);
    }
    if (d.notes.length) {
      let notes = humanizeNotes(notesOf(pat, ch), { seed, velocityRange: i.velocity_range, timingTicks: Math.round(msToTicks(i.timing_ms, p.bpm)), protectTiming: protect });
      if (i.swing !== null && !protect) notes = swingNotes(notes, i.swing);
      writeChannelNotes(p, pat, ch, notes, 'replace');
      parts.push(`${notes.length} Noten`);
    }
    return `Humanize auf ${ch.name} in "${pat.name}": ${parts.join(' und ')}${protect ? ', Timing bleibt auf dem Raster (Kick/Snare)' : ''}.`;
  },
  summary: (i) => `Humanisiert: ${channelName(i.channel)}`,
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
    const t0 = i.from_bar ? (i.from_bar - 1) * bar : 0;
    const t1 = i.to_bar ? i.to_bar * bar : Infinity;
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
    const srcEnd = Number.isFinite(t1) ? t1 : Math.ceil(endOf(src) / bar) * bar;
    const offset = i.place === 'replace' ? srcStart : i.place === 'after' ? srcEnd + (srcStart - t0) : (() => {
      if (!i.at_bar || i.at_bar < 1) throw new Error('place at_bar braucht at_bar ab 1');
      return (i.at_bar - 1) * bar + (srcStart - t0);
    })();
    const placed = varied.map((n) => ({ ...n, start: n.start + offset }));
    const kept = i.place === 'replace' ? all.filter((n) => !(n.start >= t0 && n.start < t1)) : all;
    const total = writeChannelNotes(p, pat, ch, [...kept, ...placed], 'replace');
    const end = endOf(placed);
    const steps = Math.ceil(end / TICKS_PER_STEP);
    if (steps > pat.stepCount) useStudio.getState().setPatternStepCount(pat.id, Math.ceil(steps / 16) * 16);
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
    const patId = a.addPattern(`Build-up ${i.drop_bar}`);
    const steps = i.bars * (bar / TICKS_PER_STEP);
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

