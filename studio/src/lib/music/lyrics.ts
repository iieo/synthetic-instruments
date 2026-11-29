// Structured song lyrics model, German/English syllable estimator, plain-text formatter and parser. Pure.
import { noteName } from './theory';

/** One sung syllable or word of the vocal melody. */
export interface MelodyNote {
  /** Sung text; a trailing "-" means the word continues on the next note ("Lie-", "be"). */
  text: string;
  /** Start in beats of the time signature, counted from the line's first bar (0 = beat 1). */
  beat: number;
  /** Length in beats. */
  beats: number;
  midi: number;
}

export interface LyricLine {
  id: string;
  /** 1-based start bar in the song (enables live teleprompter sync). */
  bar?: number;
  /** Duration in bars (default 2). */
  bars?: number;
  text: string;
  /** Singing/flow direction, e.g. "Auftakt 4-und", "ruhig, nah am Mikro", "Falsett", "Ad-lib". */
  cue?: string;
  /** Optional chord hint above the line, e.g. "Am7 → Fmaj7". */
  chords?: string;
  /** Vocal melody: what to sing on which note, word by word. */
  melody?: MelodyNote[];
}

export interface LyricSection {
  id: string;
  name: string;
  /** 1-based start bar matching the playlist arrangement. */
  startBar?: number;
  /** Section length in bars. */
  bars?: number;
  /** Delivery/energy note for the whole section. */
  delivery?: string;
  lines: LyricLine[];
}

export interface SongLyrics {
  title: string;
  language: string;
  style: string;
  theme?: string;
  rhymeScheme?: string;
  sections: LyricSection[];
}

const VOWEL_GROUP_DE = /[aeiouyäöü]+/gi;
const VOWEL_GROUP_EN = /[aeiouy]+/gi;

/**
 * Estimates spoken/sung syllables in a line (works well for German and English).
 * Ignores parenthesized ad-libs like "(yeah)" if excludeAdlibs is true.
 */
export function countSyllables(line: string, language = 'de', excludeAdlibs = true): number {
  const cleaned = (excludeAdlibs ? line.replace(/\([^)]*\)/g, ' ') : line)
    .toLowerCase()
    .replace(/[^a-zäöüß' -]/gi, ' ')
    .trim();
  if (!cleaned) return 0;
  const isEn = language.toLowerCase().startsWith('en');
  let total = 0;
  for (const raw of cleaned.split(/[\s-]+/).filter(Boolean)) {
    const w = raw.replace(/'/g, '');
    if (!w) continue;
    if (w.length <= 2) { total += 1; continue; }
    const groups = w.match(isEn ? VOWEL_GROUP_EN : VOWEL_GROUP_DE);
    let n = groups ? groups.length : 1;
    if (isEn) {
      // English silent trailing 'e' (except '-le' after consonant, e.g. "little")
      if (w.endsWith('e') && !w.endsWith('le') && n > 1) n--;
      if (w.endsWith('ed') && !/[td]ed$/.test(w) && n > 1) n--;
    } else {
      // German 'ie' / 'ei' / 'au' / 'eu' / 'äu' are already 1 vowel group; handle common hiatus like "io", "ia", "ea"
      const hiatus = w.match(/i[ao]|e[ao]|u[ae]/g);
      if (hiatus) n += hiatus.length;
    }
    total += Math.max(1, n);
  }
  return total;
}

/** Formats lyrics for the AI or plain-text export (with bars, chords, cues and optional syllable counts). */
export function formatLyrics(l: SongLyrics, opts: { withSyllables?: boolean } = {}): string {
  const head = [
    `Titel: ${l.title || 'Ohne Titel'}`,
    `Sprache: ${l.language} | Stil: ${l.style}${l.rhymeScheme ? ` | Reimschema: ${l.rhymeScheme}` : ''}`,
    l.theme ? `Thema: ${l.theme}` : '',
  ].filter(Boolean);
  const body = l.sections.map((sec) => {
    const range = sec.startBar ? ` (Takt ${sec.startBar}${sec.bars ? `–${sec.startBar + sec.bars - 1}` : ''})` : '';
    const deliv = sec.delivery ? ` — ${sec.delivery}` : '';
    const lines = sec.lines.map((ln) => {
      const bar = ln.bar ? `[T.${ln.bar}${ln.bars && ln.bars !== 1 ? `-${ln.bar + ln.bars - 1}` : ''}] ` : '';
      const syl = opts.withSyllables ? ` (${countSyllables(ln.text, l.language)} Silben)` : '';
      const meta = [ln.chords && `Akkorde: ${ln.chords}`, ln.cue && `Regie: ${ln.cue}`].filter(Boolean).join(' · ');
      const mel = ln.melody?.length ? `\n      Melodie: ${formatMelody(ln.melody)}` : '';
      return `  ${bar}${ln.text}${syl}${meta ? `  [${meta}]` : ''}${mel}`;
    });
    return `[${sec.name}]${range}${deliv}\n${lines.join('\n')}`;
  });
  return [...head, '', ...body].join('\n');
}

const fmtBeat = (b: number) => String(Math.round(b * 100) / 100);

/** "Lie-(G4 @0 ×1) be(A4 @1 ×2)": text, note, start beat and length per sung note. */
export function formatMelody(melody: MelodyNote[]): string {
  return melody.map((n) => `${n.text}(${noteName(n.midi)} @${fmtBeat(n.beat)} ×${fmtBeat(n.beats)})`).join(' ');
}

/** Start bar and length in bars of every line, in order, the way the teleprompter reads them. */
export function resolveLineBars(lyrics: SongLyrics): { section: LyricSection; line: LyricLine; startBar: number; bars: number }[] {
  const out: { section: LyricSection; line: LyricLine; startBar: number; bars: number }[] = [];
  let cursor = 1;
  for (const sec of lyrics.sections) {
    if (sec.startBar && sec.startBar > 0) cursor = sec.startBar;
    for (const ln of sec.lines) {
      const startBar = ln.bar && ln.bar > 0 ? ln.bar : cursor;
      const bars = ln.bars && ln.bars > 0 ? ln.bars : 2;
      out.push({ section: sec, line: ln, startBar, bars });
      cursor = startBar + bars;
    }
  }
  return out;
}

/** Melody notes of all lines in song ticks (tick 0 = bar 1). */
export function melodyTicks(lyrics: SongLyrics, ticksPerBeat: number, beatsPerBar: number): { tick: number; length: number; midi: number; text: string; lineId: string }[] {
  const out: { tick: number; length: number; midi: number; text: string; lineId: string }[] = [];
  for (const { line, startBar } of resolveLineBars(lyrics)) {
    const base = (startBar - 1) * beatsPerBar * ticksPerBeat;
    for (const n of line.melody ?? []) {
      out.push({ tick: Math.round(base + n.beat * ticksPerBeat), length: Math.max(1, Math.round(n.beats * ticksPerBeat)), midi: n.midi, text: n.text, lineId: line.id });
    }
  }
  return out;
}

export const hasMelody = (lyrics: SongLyrics | null | undefined) => !!lyrics?.sections.some((s) => s.lines.some((l) => l.melody?.length));

/** Compact one-line summary for <studio_context>. */
export function lyricsSummaryLine(l: SongLyrics | null | undefined): string {
  if (!l || !l.sections.length) return 'Songtext: keiner';
  const totalLines = l.sections.reduce((n, s) => n + s.lines.length, 0);
  const names = l.sections.map((s) => s.name).join(', ');
  const withMelody = l.sections.reduce((n, s) => n + s.lines.filter((x) => x.melody?.length).length, 0);
  return `Songtext: „${l.title || 'Ohne Titel'}“ (${l.language}, ${l.style}, ${l.sections.length} Teile: ${names}, ${totalLines} Zeilen, ${withMelody} mit Melodie)`;
}

/** Validates and normalizes stored lyrics from project JSON. */
export function parseSongLyrics(v: unknown): SongLyrics | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.sections)) return null;
  const numPos = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : undefined);
  const str = (x: unknown, fb = '') => (typeof x === 'string' ? x : fb);
  const sections: LyricSection[] = [];
  o.sections.forEach((rawSec, si) => {
    if (!rawSec || typeof rawSec !== 'object' || Array.isArray(rawSec)) return;
    const s = rawSec as Record<string, unknown>;
    const rawLines = Array.isArray(s.lines) ? s.lines : [];
    const lines: LyricLine[] = [];
    rawLines.forEach((rawLn, li) => {
      if (!rawLn || typeof rawLn !== 'object' || Array.isArray(rawLn)) return;
      const ln = rawLn as Record<string, unknown>;
      const text = str(ln.text);
      lines.push({
        id: str(ln.id) || `ln_${si + 1}_${li + 1}`,
        ...(numPos(ln.bar) !== undefined ? { bar: numPos(ln.bar) } : {}),
        ...(numPos(ln.bars) !== undefined ? { bars: numPos(ln.bars) } : {}),
        text,
        ...(typeof ln.cue === 'string' && ln.cue.trim() ? { cue: ln.cue.trim() } : {}),
        ...(typeof ln.chords === 'string' && ln.chords.trim() ? { chords: ln.chords.trim() } : {}),
        ...(parseMelody(ln.melody) ? { melody: parseMelody(ln.melody) } : {}),
      });
    });
    sections.push({
      id: str(s.id) || `sec_${si + 1}`,
      name: str(s.name, `Teil ${si + 1}`).trim() || `Teil ${si + 1}`,
      ...(numPos(s.startBar) !== undefined ? { startBar: numPos(s.startBar) } : {}),
      ...(numPos(s.bars) !== undefined ? { bars: numPos(s.bars) } : {}),
      ...(typeof s.delivery === 'string' && s.delivery.trim() ? { delivery: s.delivery.trim() } : {}),
      lines,
    });
  });
  return {
    title: str(o.title, 'Ohne Titel'),
    language: str(o.language, 'de') || 'de',
    style: str(o.style, 'Gesang') || 'Gesang',
    ...(typeof o.theme === 'string' && o.theme.trim() ? { theme: o.theme.trim() } : {}),
    ...(typeof o.rhymeScheme === 'string' && o.rhymeScheme.trim() ? { rhymeScheme: o.rhymeScheme.trim() } : {}),
    sections,
  };
}

function parseMelody(v: unknown): MelodyNote[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: MelodyNote[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue;
    const n = raw as Record<string, unknown>;
    const { beat, beats, midi } = n;
    if (typeof beat !== 'number' || typeof beats !== 'number' || typeof midi !== 'number') continue;
    if (!Number.isFinite(beat) || !Number.isFinite(beats) || !Number.isFinite(midi) || beat < 0 || beats <= 0) continue;
    out.push({ text: typeof n.text === 'string' ? n.text : '', beat, beats, midi: Math.max(0, Math.min(127, Math.round(midi))) });
  }
  return out.length ? out.sort((a, b) => a.beat - b.beat) : undefined;
}
