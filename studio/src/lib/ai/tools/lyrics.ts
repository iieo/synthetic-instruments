import { nanoid } from 'nanoid';
import { syncMelodyTrack } from '../../audio/melody';
import { countSyllables, formatLyrics, type LyricLine, type LyricSection, type MelodyNote, type SongLyrics } from '../../music/lyrics';
import { CONTENT_CHECKLIST, reviewLyrics } from '../../music/lyricsReview';
import { noteName, parseNote } from '../../music/theory';
import { KEY_SCALE_STEPS } from '../../audio/keys';
import { getProject, useStudio } from '../../store';
import { useWindows } from '../../../components/shell/windows';
import { arr, bool, int, nullable, num, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

type LineIn = {
  index: number | null;
  bar: number | null;
  bars: number | null;
  text: string;
  cue: string | null;
  chords: string | null;
  melody: { text: string; beat: number; beats: number; note: string }[] | null;
};

type SectionIn = {
  name: string;
  start_bar: number | null;
  bars: number | null;
  delivery: string | null;
  lines: LineIn[];
};

type WriteLyricsIn = {
  mode: 'replace' | 'update_section' | 'update_lines';
  title: string | null;
  language: string | null;
  style: string | null;
  theme: string | null;
  rhyme_scheme: string | null;
  sections: SectionIn[];
  open_panel: boolean;
  melody_track: boolean;
};

function toMelody(m: LineIn['melody'], where: string): MelodyNote[] | undefined {
  if (!m?.length) return undefined;
  return m.map((n, i) => {
    const midi = /^\d+$/.test(n.note.trim()) ? Number(n.note) : parseNote(n.note);
    if (midi === null || midi < 0 || midi > 127) throw new Error(`${where}, Melodie-Note ${i + 1}: unbekannte Note „${n.note}“ (z. B. "G4", "F#3", "Bb4")`);
    if (!(n.beat >= 0) || !(n.beats > 0)) throw new Error(`${where}, Melodie-Note ${i + 1}: beat muss ≥ 0 und beats > 0 sein`);
    return { text: n.text, beat: n.beat, beats: n.beats, midi };
  }).sort((a, b) => a.beat - b.beat);
}

/** Notes that overlap or run past the line, as hints for the model. */
function melodyWarnings(lyrics: SongLyrics, beatsPerBar: number): string[] {
  const out: string[] = [];
  for (const sec of lyrics.sections) {
    for (const ln of sec.lines) {
      const m = ln.melody;
      if (!m?.length) continue;
      const total = (ln.bars ?? 2) * beatsPerBar;
      const label = `${sec.name}, „${ln.text.slice(0, 30)}“`;
      if (m.some((n) => n.beat + n.beats > total + 1e-6)) out.push(`${label}: Melodie läuft über die ${ln.bars ?? 2} Takte der Zeile hinaus`);
      if (m.some((n, i) => i > 0 && m[i - 1].beat + m[i - 1].beats > n.beat + 1e-6)) out.push(`${label}: Melodie-Noten überlappen`);
    }
  }
  return out;
}

/** Fills null fields of a rewritten section from the stored one, so bars, length and delivery stay unless given. */
function inheritSection(s: SectionIn, old: LyricSection | undefined): SectionIn {
  if (!old) return s;
  return {
    ...s,
    start_bar: s.start_bar ?? old.startBar ?? null,
    bars: s.bars ?? old.bars ?? null,
    delivery: s.delivery ?? old.delivery ?? null,
  };
}

/** Replaces single lines of stored sections by their 1-based index; null bar/bars keep the old placement. */
function updateLines(prev: SongLyrics, incoming: SectionIn[]): LyricSection[] {
  const next = prev.sections.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l })) }));
  for (const sIn of incoming) {
    const sec = next.find((x) => x.name.toLowerCase() === sIn.name.trim().toLowerCase());
    if (!sec) throw new Error(`update_lines: Teil „${sIn.name}“ gibt es nicht (vorhanden: ${next.map((x) => x.name).join(', ')})`);
    if (!sIn.lines.length) throw new Error(`update_lines: Teil „${sec.name}“ ohne Zeilen`);
    if (sIn.delivery?.trim()) sec.delivery = sIn.delivery.trim();
    for (const ln of sIn.lines) {
      const idx = ln.index;
      if (idx === null || !Number.isInteger(idx) || idx < 1 || idx > sec.lines.length) {
        throw new Error(`update_lines: Teil „${sec.name}“ braucht index 1 bis ${sec.lines.length} je Zeile (war ${idx})`);
      }
      if (ln.bar !== null && !(ln.bar >= 1)) throw new Error(`update_lines: bar beginnt bei 1 (${sec.name}, Zeile ${idx})`);
      if (ln.bars !== null && !(ln.bars > 0)) throw new Error(`update_lines: bars muss > 0 sein (${sec.name}, Zeile ${idx})`);
      const old = sec.lines[idx - 1];
      const bar = ln.bar ?? old.bar;
      const bars = ln.bars ?? old.bars;
      const melody = toMelody(ln.melody, `${sec.name}, Zeile ${idx}`);
      sec.lines[idx - 1] = {
        id: `ln_${nanoid(6)}`,
        ...(bar !== undefined ? { bar } : {}),
        ...(bars !== undefined ? { bars } : {}),
        text: ln.text,
        ...(ln.cue?.trim() ? { cue: ln.cue.trim() } : {}),
        ...(ln.chords?.trim() ? { chords: ln.chords.trim() } : old.chords ? { chords: old.chords } : {}),
        ...(melody ? { melody } : {}),
      };
    }
  }
  return next;
}

function toSection(s: SectionIn): LyricSection {
  if (s.start_bar !== null && !(s.start_bar >= 1)) throw new Error(`start_bar beginnt bei 1 (${s.name})`);
  if (s.bars !== null && !(s.bars > 0)) throw new Error(`bars muss > 0 sein (${s.name})`);
  let cursor = s.start_bar ?? undefined;
  const lines: LyricLine[] = s.lines.map((ln) => {
    if (ln.bar !== null && !(ln.bar >= 1)) throw new Error(`bar beginnt bei 1 (${s.name})`);
    if (ln.bars !== null && !(ln.bars > 0)) throw new Error(`bars muss > 0 sein (${s.name})`);
    const melody = toMelody(ln.melody, `${s.name}, „${ln.text.slice(0, 30)}“`);
    const bar = ln.bar ?? cursor;
    const bars = ln.bars ?? (bar !== undefined ? 2 : undefined);
    if (bar !== undefined && bars !== undefined) cursor = Math.round((bar + bars) * 100) / 100;
    return {
      id: `ln_${nanoid(6)}`,
      ...(bar !== undefined ? { bar } : {}),
      ...(bars !== undefined ? { bars } : {}),
      text: ln.text,
      ...(ln.cue?.trim() ? { cue: ln.cue.trim() } : {}),
      ...(ln.chords?.trim() ? { chords: ln.chords.trim() } : {}),
      ...(melody ? { melody } : {}),
    };
  });
  return {
    id: `sec_${nanoid(6)}`,
    name: s.name.trim() || 'Teil',
    ...(s.start_bar !== null ? { startBar: s.start_bar } : {}),
    ...(s.bars !== null ? { bars: s.bars } : {}),
    ...(s.delivery?.trim() ? { delivery: s.delivery.trim() } : {}),
    lines,
  };
}

const getLyrics = defineTool<Record<string, never>>({
  name: 'get_lyrics',
  description: 'Liest den aktuellen Songtext des Projekts mit Taktnummern, Akkord-Hinweisen, Gesangs-Regie und Silbenzahlen je Zeile.',
  mutating: false,
  schema: obj({}),
  describe: () => ['Songtext lesen'],
  run: () => {
    const l = getProject().lyrics;
    if (!l || !l.sections.length) return 'Das Projekt hat noch keinen Songtext.';
    return formatLyrics(l, { withSyllables: true });
  },
  summary: () => 'Songtext gelesen',
});

const writeLyrics = defineTool<WriteLyricsIn>({
  name: 'write_lyrics',
  description: 'Schreibt oder aktualisiert den strukturierten Songtext des Projekts für den Live-Teleprompter zum Einsingen. Jede Sektion und Zeile bekommt Taktnummern (bar, bars passend zum Arrangement in der Playlist), optionale Akkord-Hinweise (chords), Gesangs-/Flow-Regie (cue, delivery) und die Gesangsmelodie (melody: jede Silbe mit Ton, Einsatz und Länge in Schlägen, damit der Sänger weiß, was er singen muss). mode "replace" ersetzt den gesamten Text; "update_section" ersetzt nur Sektionen mit gleichem Namen (oder hängt neue an; start_bar, bars und delivery null = wie bisher); "update_lines" ersetzt nur einzelne Zeilen: je Sektion der Name eines vorhandenen Teils und nur die neuen Zeilen mit index (1-basierte Position im Teil), bar und bars null = Platz der alten Zeile. open_panel true öffnet den Songtext-Tab direkt im Arbeitsbereich. Lange Texte in Etappen speichern, sonst wird die Antwort an der Längengrenze abgeschnitten und nichts kommt an: ein Aufruf mit höchstens 3 Sektionen (oder rund 24 Zeilen mit Melodie) mode "replace" für die ersten Teile, danach je Aufruf ein bis drei weitere Sektionen mit mode "update_section" in Songreihenfolge. Das gilt besonders für Rap mit dichten Strophen und Melodie je Silbe.',
  mutating: true,
  schema: obj({
    mode: oneOf(['replace', 'update_section', 'update_lines']),
    title: nullable(str('Songtitel; bei update_section null für unverändert')),
    language: nullable(str('Sprache, z. B. "de" oder "en"; Standard "de"')),
    style: nullable(str('Gesangsstil, z. B. "Gesang", "Rap", "Gesang + Rap", "Spoken Word"')),
    theme: nullable(str('Kurze Beschreibung von Thema/Story')),
    rhyme_scheme: nullable(str('Reimschema-Hinweis, z. B. "Strophe ABAB, Chorus AAAA"')),
    sections: arr(obj({
      name: str('Sektionsname, z. B. "Strophe 1", "Pre-Chorus", "Chorus", "Bridge"'),
      start_bar: nullable(num('Starttakt in der Playlist (1-basiert)')),
      bars: nullable(num('Länge der Sektion in Takten')),
      delivery: nullable(str('Regie für die Sektion, z. B. "Ruhig, nah am Mikro, halblaut"')),
      lines: arr(obj({
        index: nullable(int('Nur bei mode "update_lines": 1-basierte Position der Zeile im Teil, die ersetzt wird; sonst null')),
        bar: nullable(num('Starttakt der Zeile (1-basiert); null: automatisch fortlaufend')),
        bars: nullable(num('Dauer der Zeile in Takten, z. B. 1, 2 oder 4; Standard 2')),
        text: str('Die zu singende Textzeile (Ad-libs in Klammern, z. B. "(yeah)")'),
        cue: nullable(str('Kurzer Gesangs-/Timing-Hinweis, z. B. "Auftakt 4-und", "hoch / offen", "Atempause"')),
        chords: nullable(str('Akkorde unter dieser Zeile, z. B. "Am7 → Fmaj7"')),
        melody: nullable(arr(obj({
          text: str('Gesungene Silbe oder Wort; Bindestrich am Ende, wenn das Wort auf der nächsten Note weitergeht ("Lie-", "be")'),
          beat: num('Einsatz in Schlägen ab Beginn der Zeile, 0 = Schlag 1 des ersten Takts; Achtel 0.5, Sechzehntel 0.25'),
          beats: num('Länge in Schlägen, z. B. 0.5, 1, 1.5, 2'),
          note: str('Tonhöhe, z. B. "G4", "F#3", "Bb4" (C4 = mittleres C)'),
        }), 'Gesangsmelodie: jede Silbe mit Ton und Dauer, in der Reihenfolge des Texts')),
      })),
    }), 'Sektionen des Songtexts'),
    open_panel: bool('Songtext-Tab (Teleprompter) direkt öffnen'),
    melody_track: bool('Gesangsmelodie als Spur "Gesangsmelodie" in den Song legen (spielt im Song-Modus mit, im Piano Roll bearbeitbar). Bei neuen Melodien true.'),
  }),
  describe: (i) => [
    i.mode === 'replace'
      ? `Songtext schreiben${i.title ? `: „${i.title}“` : ''}`
      : i.mode === 'update_lines'
        ? `Songtext-Zeilen ersetzen (${i.sections.map((s) => `${s.name} ${s.lines.map((l) => l.index ?? '?').join('/')}`).join(', ')})`
        : `Songtext-Teil aktualisieren (${i.sections.map((s) => s.name).join(', ')})`,
    `${i.sections.length} ${i.sections.length === 1 ? 'Teil' : 'Teile'}, ${i.sections.reduce((n, s) => n + s.lines.length, 0)} Zeilen`,
  ],
  run: (i) => {
    if (!i.sections.length) throw new Error('Mindestens eine Sektion angeben');
    const prev = getProject().lyrics ?? null;
    let nextSections: LyricSection[];
    if (i.mode === 'update_lines') {
      if (!prev?.sections.length) throw new Error('update_lines braucht einen vorhandenen Songtext; schreib ihn zuerst mit mode "replace"');
      nextSections = updateLines(prev, i.sections);
    } else if (i.mode === 'update_section' && prev) {
      const byName = (n: string) => prev.sections.find((x) => x.name.toLowerCase() === n.trim().toLowerCase());
      const incoming = i.sections.map((s) => toSection(inheritSection(s, byName(s.name))));
      nextSections = prev.sections.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l })) }));
      for (const sec of incoming) {
        const idx = nextSections.findIndex((x) => x.name.toLowerCase() === sec.name.toLowerCase());
        if (idx >= 0) nextSections[idx] = sec;
        else nextSections.push(sec);
      }
    } else {
      nextSections = i.sections.map(toSection);
    }
    const next: SongLyrics = {
      title: i.title?.trim() || prev?.title || getProject().name || 'Ohne Titel',
      language: i.language?.trim() || prev?.language || 'de',
      style: i.style?.trim() || prev?.style || 'Gesang',
      ...(i.theme?.trim() ? { theme: i.theme.trim() } : prev?.theme ? { theme: prev.theme } : {}),
      ...(i.rhyme_scheme?.trim() ? { rhymeScheme: i.rhyme_scheme.trim() } : prev?.rhymeScheme ? { rhymeScheme: prev.rhymeScheme } : {}),
      sections: nextSections,
    };
    useStudio.getState().setLyrics(next);
    const melodyNotes = i.melody_track ? syncMelodyTrack() : 0;
    const beatsPerBar = getProject().timeSig.num;
    if (i.open_panel && typeof window !== 'undefined') {
      useWindows.getState().showMain('lyrics');
    }
    const sylStats = next.sections.map((s) => {
      const counts = s.lines.map((ln) => countSyllables(ln.text, next.language));
      const notes = s.lines.flatMap((ln) => ln.melody ?? []);
      const range = notes.length ? `, Melodie ${notes.length} Noten ${noteName(Math.min(...notes.map((n) => n.midi)))}–${noteName(Math.max(...notes.map((n) => n.midi)))}` : ', ohne Melodie';
      return `${s.name}: ${s.lines.length} Zeilen (Silben: ${counts.join(', ')}${range})`;
    });
    return [
      `Songtext „${next.title}“ gespeichert (${next.sections.length} Teile, ${next.sections.reduce((n, s) => n + s.lines.length, 0)} Zeilen).`,
      ...sylStats,
      ...melodyWarnings(next, beatsPerBar).map((w) => `Hinweis: ${w}`),
      melodyNotes ? `Spur „Gesangsmelodie“ mit ${melodyNotes} Noten in den Song gelegt.` : '',
      i.open_panel ? 'Songtext-Tab (Teleprompter) wurde geöffnet.' : '',
      'Nächster Schritt: Prüfe den Text jetzt mit review_lyrics und behebe die Befunde, bevor du fertig meldest.',
    ].filter(Boolean).join('\n');
  },
  summary: (i) => `Songtext${i.title ? ` „${i.title}“` : ''} gespeichert`,
});

type ReviewLyricsIn = { section: string | null };

const MAX_FINDINGS = 40;

const reviewLyricsTool = defineTool<ReviewLyricsIn>({
  name: 'review_lyrics',
  description: 'Prüft den gespeicherten Songtext gegen die Lyric-Craft-Regeln und liefert Befunde je Zeile: Silben gegen das Tempo-Budget, fehlende oder nicht zum Text passende Gesangsmelodie, überlappende oder über die Zeile laufende Noten, fehlende Atempausen, Tonumfang und Sprünge, tonartfremde Noten auf schweren Zählzeiten, unbetonte deutsche Silben auf Schlag 1, identische und abgenutzte Reime, Klischees, Titel/Hook im Refrain, Refrain höher und luftiger als die Strophen, gleiche Melodie für wiederholte Refrainzeilen, Strophen ohne Fortschritt. Dazu eine Checkliste für die inhaltliche Prüfung. Nach jedem write_lyrics aufrufen, dann schwache Teile mit write_lyrics (mode "update_section") überarbeiten und erneut prüfen.',
  mutating: false,
  schema: obj({
    section: nullable(str('Nur Befunde zu diesem Teil zeigen, z. B. "Chorus"; null = ganzer Songtext')),
  }),
  describe: (i) => [i.section ? `Songtext prüfen: ${i.section}` : 'Songtext prüfen'],
  run: (i) => {
    const p = getProject();
    const l = p.lyrics;
    if (!l || !l.sections.length) return 'Das Projekt hat noch keinen Songtext.';
    const all = reviewLyrics(l, {
      bpm: p.bpm,
      beatsPerBar: p.timeSig.num,
      key: p.key ? { root: p.key.root, steps: KEY_SCALE_STEPS[p.key.scale] ?? [] } : null,
    });
    const want = i.section?.trim().toLowerCase();
    const findings = want ? all.filter((f) => f.section.toLowerCase() === want) : all;
    const must = findings.filter((f) => f.level === 'muss');
    const check = findings.filter((f) => f.level === 'pruefen');
    const list = (fs: typeof findings, offset: number) => fs.slice(0, Math.max(0, MAX_FINDINGS - offset)).map((f, n) => `${offset + n + 1}. ${f.where}: ${f.text}`);
    const shown = list(must, 0);
    const shownCheck = list(check, shown.length);
    const hidden = findings.length - shown.length - shownCheck.length;
    return [
      `Review „${l.title}“${want ? ` (Teil ${i.section})` : ''}: ${must.length} Muss-Punkte, ${check.length} Prüf-Punkte.`,
      must.length ? '\nMuss überarbeitet werden:' : '',
      ...shown,
      check.length ? '\nPrüfen und meist verbessern:' : '',
      ...shownCheck,
      hidden > 0 ? `… und ${hidden} weitere Befunde.` : '',
      '\nInhaltliche Prüfung (lies den Text mit get_lyrics und beantworte jede Frage ehrlich; jedes Nein ist eine Stelle zum Überarbeiten):',
      ...CONTENT_CHECKLIST.map((q) => `- ${q}`),
      '\nNächster Schritt: Schreib jeden betroffenen Teil mit write_lyrics (mode "update_section") komplett neu, mit Melodie für jede Zeile, und ruf danach review_lyrics erneut auf. Höchstens zwei Runden; danach nenn dem Nutzer kurz, was du geändert hast und welche Prüf-Punkte du bewusst so lässt.',
    ].filter(Boolean).join('\n');
  },
});

export const LYRICS_TOOLS = [getLyrics, writeLyrics, reviewLyricsTool];
