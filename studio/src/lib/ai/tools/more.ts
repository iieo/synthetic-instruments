import { getEngine } from '../../audio/engine';
import { useTransport } from '../../audio/Transport';
import { applyBeatPlan, generateBeat } from '../../beatgen';
import type { BeatSpec, GenreId, ScaleId } from '../../beatgen/types';
import { getManifest } from '../../engine/manifest';
import { ticksPerBar } from '../../model/time';
import type { Id } from '../../model/types';
import { SCALES as MUSIC_SCALES } from '../../music/theory';
import type { NoteOp } from '../../music/ops';
import { getProject, useStudio } from '../../store';
import { resolveCurrentPatternId, useSession } from '../../store/session';
import { channelName, findChannel, findPattern, MAX_CHANNEL_NOTES, MAX_NOTE_BARS, parseLength, round } from '../notation';
import { arr, bool, int, nullable, num, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

export const GENRE_IDS = [
  'trap', 'boom-bap', 'lofi', 'house', 'deep-house', 'techno', 'hardtechno', 'dnb',
  'breakbeat', 'reggaeton', 'afrobeats', 'hardstyle', 'synthwave', 'pop', 'chiptune', 'eurodance', 'rock', 'indie',
] as const satisfies readonly GenreId[];

const BEAT_SCALES = [
  'major', 'minor', 'dorian', 'phrygian', 'mixolydian', 'lydian', 'harmonicMinor', 'pentatonicMajor', 'pentatonicMinor', 'blues',
] as const satisfies readonly ScaleId[];

const PITCH_CLASSES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };

/** "C", "F#", "Bb" -> pitch class, or null. */
function pitchClassOf(key: string): number | null {
  const m = /^([A-Ha-h])([#b]?)$/.exec(key.trim());
  if (!m) return null;
  return (PITCH_CLASSES[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

// ---------- beat generator ----------

type BeatIn = {
  genre: GenreId; key: string | null; scale: ScaleId | null; bpm: number | null; complexity: number | null;
  bars: number | null; sections: boolean | null; mode: 'pattern' | 'song'; seed: number | null;
  parts: { drums: boolean; bass: boolean; chords: boolean; melody: boolean } | null;
};

const generateBeatTool = defineTool<BeatIn>({
  name: 'generate_beat',
  description: 'Erzeugt mit dem eingebauten Beat-Generator einen kompletten Beat (Drums, Bass, Akkorde, Melodie) und fügt ihn ins Projekt ein: Channels, Patterns, Tempo, Swing, Mixer-Routing mit Effekten. mode pattern legt nur Patterns an, song baut zusätzlich das Arrangement in der Playlist (mit sections true werden Abschnitte wie Intro, Drop, Break erzeugt). Gleicher Seed ergibt denselben Beat. Danach kannst du mit den anderen Werkzeugen nachbessern.',
  mutating: true,
  schema: obj({
    genre: oneOf(GENRE_IDS),
    key: nullable(str('Grundton wie C, F#, Bb; null: Lieblingstonart des Genres')),
    scale: nullable(oneOf(BEAT_SCALES)),
    bpm: nullable(num('null: zufällig im Bereich des Genres')),
    complexity: nullable(num('0 bis 1, Standard 0.5: mehr Ghost-Notes, Rolls, Fills')),
    bars: nullable(int('Länge eines Patterns in Takten: 1, 2, 4 oder 8')),
    sections: nullable(bool('Abschnitte (Intro, Verse, Drop …) statt eines Patterns')),
    mode: oneOf(['pattern', 'song']),
    seed: nullable(int('Zufallsstartwert; null: Seed des Song-Briefs, ohne Brief neuer Zufall')),
    parts: nullable(obj({ drums: bool(), bass: bool(), chords: bool(), melody: bool() }, 'Welche Teile; null: alle')),
  }),
  describe: (i) => [
    `Beat erzeugen: ${i.genre}${i.key ? `, ${i.key}` : ''}${i.scale ? ` ${i.scale}` : ''}${i.bpm !== null ? `, ${i.bpm} BPM` : ''}`,
    `Modus: ${i.mode === 'song' ? 'Song mit Arrangement' : 'nur Patterns'}${i.sections ? ', mit Abschnitten' : ''}`,
    [i.bars !== null && `${i.bars} Takte`, i.complexity !== null && `Komplexität ${i.complexity}`, i.seed !== null && `Seed ${i.seed}`].filter(Boolean).join(', '),
    i.parts && `Teile: ${Object.entries(i.parts).filter(([, v]) => v).map(([k]) => k).join(', ')}`,
  ].filter((x): x is string => !!x),
  run: (i) => {
    if (i.key !== null && pitchClassOf(i.key) === null) throw new Error(`Tonart "${i.key}" nicht lesbar, z. B. C, F#, Bb`);
    if (i.bpm !== null && (i.bpm < 20 || i.bpm > 400)) throw new Error('BPM liegt zwischen 20 und 400');
    if (i.complexity !== null && (i.complexity < 0 || i.complexity > 1)) throw new Error('Komplexität liegt zwischen 0 und 1');
    if (i.bars !== null && ![1, 2, 4, 8].includes(i.bars)) throw new Error('bars muss 1, 2, 4 oder 8 sein');
    const spec: BeatSpec = { genre: i.genre };
    if (i.key !== null) spec.key = i.key;
    if (i.scale !== null) spec.scale = i.scale;
    if (i.bpm !== null) spec.bpm = i.bpm;
    if (i.complexity !== null) spec.complexity = i.complexity;
    if (i.bars !== null) spec.bars = i.bars;
    if (i.sections !== null) spec.sections = i.sections;
    if (i.parts) spec.parts = i.parts;
    const seed = i.seed ?? getProject().songBrief?.seed ?? Math.floor(Math.random() * 1_000_000);
    const plan = generateBeat(spec, seed, getManifest() ?? undefined);
    const res = applyBeatPlan(plan, { mode: i.mode });
    const p = getProject();
    const firstPattern = Object.values(res.patternIds)[0];
    if (firstPattern) useSession.getState().setCurrentPattern(firstPattern);
    const pats = Object.entries(res.patternIds).map(([sec, id]) => `${sec}: ${id} "${p.patterns.find((x) => x.id === id)?.name ?? ''}"`);
    const chans = Object.entries(res.channelIds).map(([key, id]) => `${key}: ${id} "${p.channels.find((c) => c.id === id)?.name ?? ''}"`);
    return [
      `Seed ${plan.seed}. ${plan.summary}`,
      `${plan.genre}, ${plan.key} ${plan.scale}, ${plan.bpm} BPM, Swing ${round(plan.swing)}, Akkorde ${plan.chords.join(' ')}`,
      `Patterns: ${pats.join(', ')}`,
      `Channels: ${chans.join(', ')}`,
      res.clipIds.length ? `${res.clipIds.length} Playlist-Clips gesetzt` : '',
      res.summary,
    ].filter(Boolean).join('\n');
  },
  summary: (i, r) => {
    const head = r.split('\n')[1]?.split(', Swing')[0];
    return `Beat erzeugt${head ? ` (${head})` : ` (${i.genre})`}${i.mode === 'song' ? ' mit Arrangement' : ''}`;
  },
});

// ---------- note operations (src/lib/music via the store action applyNoteOp) ----------

const OPS = ['quantize', 'arpeggiate', 'strum', 'flam', 'chop', 'humanize', 'transpose', 'legato', 'shift', 'snap_to_scale', 'reverse', 'scale_velocity', 'set_velocity'] as const;

type MusicIn = {
  pattern: string | null; channel: string; operation: (typeof OPS)[number]; note_ids: string[] | null;
  grid: string | null; amount: number | null; semitones: number | null; direction: 'up' | 'down' | 'upDown' | 'downUp' | 'random' | 'alternate' | null;
  octaves: number | null; seed: number | null; key: string | null; scale: string | null; keep_ends: boolean | null;
};

const signedTicks = (s: string, ts: Parameters<typeof parseLength>[1]) =>
  s.trim().startsWith('-') ? -parseLength(s.trim().slice(1), ts) : parseLength(s.trim().replace(/^\+/, ''), ts);

const applyMusicTool = defineTool<MusicIn>({
  name: 'apply_music_tool',
  description: 'Wendet ein Piano-Roll-Werkzeug auf die Noten eines Channels an (alle oder note_ids aus get_pattern). quantize: grid (z. B. "1" = Sechzehntel), amount = Stärke 0..1. arpeggiate: grid = Schrittweite, direction, octaves 1..4, amount = Gate 0..1. strum: grid = Abstand der Akkordtöne, direction up = tiefster Ton zuerst (Gitarren-Abschlag), down = höchster zuerst (Aufschlag), alternate = abwechselnd pro Akkord, beginnt mit Abschlag; amount = Lautstärkeabfall bis zum letzten Ton 0..1 (Standard 0.15, üblich bis 0.3); keep_ends true (Standard) lässt die Notenenden stehen, false verschiebt die ganze Note. flam: grid = Abstand der Vorschlagsnote, amount = deren Lautstärke 0..1. chop: grid = Stückgröße, amount = Gate 0.05..1 (Anteil jedes Stücks, der klingt; Standard 1). humanize: amount 0..1 Stärke (Timing, Velocity), seed. transpose: semitones. legato: Noten bis zur nächsten verlängern. shift: grid mit Vorzeichen, z. B. "-1" oder "2b", plus semitones. snap_to_scale: key (z. B. A) und scale. reverse. scale_velocity: amount = Faktor. set_velocity: amount 0..1. Nicht benötigte Felder null.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    channel: str('Channel-ID oder Name'),
    operation: oneOf(OPS),
    note_ids: nullable(arr(str(), 'Nur diese Noten; null: alle Noten des Channels')),
    grid: nullable(str('Länge wie bei write_notes: "1" Step, "1b" Beat, "12t" Ticks')),
    amount: nullable(num()),
    semitones: nullable(int()),
    direction: nullable(oneOf(['up', 'down', 'upDown', 'downUp', 'random', 'alternate'])),
    octaves: nullable(int()),
    seed: nullable(int()),
    key: nullable(str('Grundton wie A, C#, Bb')),
    scale: nullable(oneOf(MUSIC_SCALES.map((s) => s.id))),
    keep_ends: nullable(bool('Nur strum: Notenenden stehen lassen; null: true')),
  }),
  describe: (i) => [
    `${i.operation} auf ${i.channel} in ${i.pattern ?? 'aktuellem Pattern'}${i.note_ids ? ` (${i.note_ids.length} Noten)` : ''}`,
    [i.grid && `Raster ${i.grid}`, i.amount !== null && `Wert ${i.amount}`, i.semitones !== null && `${i.semitones} Halbtöne`,
      i.direction && `Richtung ${i.direction}`, i.octaves !== null && `${i.octaves} Oktaven`, i.key && `Tonart ${i.key} ${i.scale ?? ''}`].filter(Boolean).join(', '),
  ].filter((x): x is string => !!x),
  run: (i) => {
    const p = getProject();
    const pat = findPattern(p, i.pattern);
    const ch = findChannel(p, i.channel);
    const ts = p.timeSig;
    const need = <T,>(v: T | null, what: string): T => { if (v === null) throw new Error(`${i.operation} braucht ${what}`); return v; };
    const grid = () => parseLength(need(i.grid, 'grid'), ts);
    let op: NoteOp;
    switch (i.operation) {
      case 'quantize': op = { type: 'quantize', grid: grid(), strength: i.amount ?? 1 }; break;
      case 'arpeggiate': op = { type: 'arpeggiate', rate: grid(), direction: i.direction === 'alternate' ? 'upDown' : (i.direction ?? 'up'), octaves: Math.max(1, Math.min(4, i.octaves ?? 1)), gate: i.amount ?? 0.9, seed: i.seed ?? 1 }; break;
      case 'strum': {
        if (i.amount !== null && (i.amount < 0 || i.amount > 1)) throw new Error('strum: amount (Lautstärkeabfall) liegt zwischen 0 und 1');
        op = {
          type: 'strum', spread: grid(), direction: i.direction === 'down' ? 'down' : i.direction === 'alternate' ? 'alternate' : 'up',
          velocityFalloff: i.amount ?? 0.15, keepEnds: i.keep_ends ?? true,
        };
        break;
      }
      case 'flam': op = { type: 'flam', offset: grid(), velocity: i.amount ?? 0.6 }; break;
      case 'chop': {
        if (i.amount !== null && (i.amount < 0.05 || i.amount > 1)) throw new Error('chop: amount (Gate) liegt zwischen 0.05 und 1');
        op = { type: 'chop', size: grid(), gate: i.amount ?? 1 };
        break;
      }
      case 'humanize': {
        const a = Math.max(0, Math.min(1, i.amount ?? 0.3));
        op = { type: 'randomize', seed: i.seed ?? 1, velocity: 0.15 * a, timing: Math.round(6 * a), length: 0.1 * a };
        break;
      }
      case 'transpose': op = { type: 'transpose', semitones: need(i.semitones, 'semitones') }; break;
      case 'legato': op = { type: 'legato' }; break;
      case 'shift': op = { type: 'shift', ticks: i.grid ? signedTicks(i.grid, ts) : 0, semitones: i.semitones ?? 0 }; break;
      case 'snap_to_scale': {
        const root = pitchClassOf(need(i.key, 'key'));
        if (root === null) throw new Error(`Tonart "${i.key}" nicht lesbar`);
        op = { type: 'snapToScale', root, scale: need(i.scale, 'scale') };
        break;
      }
      case 'reverse': op = { type: 'reverse' }; break;
      case 'scale_velocity': op = { type: 'scaleVelocity', factor: need(i.amount, 'amount') }; break;
      case 'set_velocity': op = { type: 'setVelocity', velocity: need(i.amount, 'amount') }; break;
    }
    const before = pat.data[ch.id]?.notes.length ?? 0;
    const lastEnd = (list: { start: number; length: number }[]) => list.reduce((m, n) => Math.max(m, n.start + n.length), 0);
    const endLimit = Math.max(MAX_NOTE_BARS * ticksPerBar(ts), lastEnd(pat.data[ch.id]?.notes ?? []));
    if (!before) throw new Error(`${ch.name} hat in ${pat.name} keine Noten`);
    const ids = useStudio.getState().applyNoteOp(pat.id, ch.id, op, i.note_ids ?? undefined);
    const notes = getProject().patterns.find((x) => x.id === pat.id)!.data[ch.id]?.notes ?? [];
    const after = notes.length;
    // Throwing here makes batch() roll the operation back.
    if (after > Math.max(MAX_CHANNEL_NOTES, before)) throw new Error(`${i.operation} ergäbe ${after} Noten, höchstens ${MAX_CHANNEL_NOTES} pro Channel und Pattern. Größeres Raster oder weniger Noten wählen`);
    if (lastEnd(notes) > endLimit) {
      throw new Error(`${i.operation} würde Noten hinter Takt ${MAX_NOTE_BARS} schieben. Noten müssen in den ersten ${MAX_NOTE_BARS} Takten liegen`);
    }
    return `${i.operation} auf ${ch.name} in "${pat.name}": ${ids.length} Noten bearbeitet, vorher ${before}, jetzt ${after} Noten.`;
  },
  summary: (i, r) => {
    const n = Number(/: (\d+) Noten bearbeitet/.exec(r)?.[1] ?? NaN);
    return `${OP_LABELS[i.operation]}: ${Number.isFinite(n) ? `${n} Noten in ` : ''}${channelName(i.channel)}`;
  },
});

const OP_LABELS: Record<(typeof OPS)[number], string> = {
  quantize: 'Quantisiert', arpeggiate: 'Arpeggiert', strum: 'Gestrummt', flam: 'Flam', chop: 'Zerhackt', humanize: 'Humanisiert',
  transpose: 'Transponiert', legato: 'Legato', shift: 'Verschoben', snap_to_scale: 'Auf Skala gezogen', reverse: 'Umgedreht',
  scale_velocity: 'Velocity skaliert', set_velocity: 'Velocity gesetzt',
};

// ---------- transport ----------

/**
 * The transport plays the session's current pattern, so `play` has to switch it. What the user had
 * selected (pattern and mode) comes back when playback ends, unless they picked something else meanwhile.
 */
let restore: { pattern: Id | null; mode: 'pattern' | 'song'; setPattern: Id | null; setMode: 'pattern' | 'song'; unsub: () => void } | null = null;

function restoreSelection() {
  if (!restore) return;
  const r = restore;
  restore = null;
  r.unsub();
  if (r.setPattern !== null && useSession.getState().currentPatternId === r.setPattern) useSession.getState().setCurrentPattern(r.pattern);
  // Song mode stays after the AI played the song: otherwise Space loops one pattern and the playlist shows no playhead.
  if (r.setMode === 'pattern' && useTransport.getState().mode === r.setMode && r.mode !== r.setMode) getEngine().transport.setMode(r.mode);
}

function restoreWhenStopped(prev: { pattern: Id | null; mode: 'pattern' | 'song' }, setPattern: Id | null, setMode: 'pattern' | 'song') {
  let started = false;
  const unsub = useTransport.subscribe((s) => {
    if (s.playing || s.preparing) started = true;
    else if (started) restoreSelection();
  });
  restore = { ...prev, setPattern, setMode, unsub };
}

const play = defineTool<{ mode: 'pattern' | 'song'; pattern: string | null; from_bar: number | null }>({
  name: 'play',
  description: 'Startet die Wiedergabe: mode pattern spielt ein Pattern in Schleife, song die Playlist. Ändert das Projekt nicht.',
  mutating: false,
  schema: obj({
    mode: oneOf(['pattern', 'song']),
    pattern: nullable(str('Pattern-ID oder Name im Pattern-Modus, null: aktuelles')),
    from_bar: nullable(num('Song-Modus: Starttakt, 1-basiert')),
  }),
  describe: (i) => [`Abspielen: ${i.mode === 'song' ? 'Song' : `Pattern ${i.pattern ?? 'aktuell'}`}`],
  run: ({ mode, pattern, from_bar }) => {
    const p = getProject();
    const { transport } = getEngine();
    const target = mode === 'pattern' && pattern ? findPattern(p, pattern).id : null;
    transport.stop();
    // Brings back the user's selection if an earlier play call changed it.
    restoreSelection();
    const prev = { pattern: useSession.getState().currentPatternId, mode: useTransport.getState().mode };
    const switchPattern = target !== null && target !== resolveCurrentPatternId();
    if (switchPattern) useSession.getState().setCurrentPattern(target);
    transport.setMode(mode);
    if (switchPattern || prev.mode !== mode) restoreWhenStopped(prev, switchPattern ? target : null, mode);
    const from = mode === 'song' && from_bar !== null ? Math.max(0, Math.round((from_bar - 1) * ticksPerBar(p.timeSig))) : undefined;
    transport.play(from).catch(() => restoreSelection());
    const name = findPattern(getProject(), null).name;
    return `Wiedergabe gestartet (${mode === 'song' ? 'Song' : `Pattern ${name}`}).${switchPattern ? ' Nach dem Stopp ist wieder das vorherige Pattern ausgewählt.' : ''}`;
  },
});

const stop = defineTool<Record<string, never>>({
  name: 'stop',
  description: 'Stoppt die Wiedergabe.',
  mutating: false,
  schema: obj({}),
  describe: () => ['Wiedergabe stoppen'],
  run: () => {
    getEngine().transport.stop();
    return useTransport.getState().playing ? 'Stop angefordert.' : 'Gestoppt.';
  },
});

export const MORE_TOOLS = [generateBeatTool, applyMusicTool, play, stop];
