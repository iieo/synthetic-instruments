// Deterministic lyric review: syllable budget, melody fit, range, German prosody heuristics, rhymes, clichés, hook. Pure.
import { countSyllables, resolveLineBars, type LyricLine, type LyricSection, type MelodyNote, type SongLyrics } from './lyrics';
import { noteName, pitchClass } from './theory';

export interface ReviewContext {
  bpm: number;
  beatsPerBar: number;
  /** Tonic pitch class and scale steps of the project key, if set. */
  key: { root: number; steps: number[] } | null;
}

export type FindingLevel = 'muss' | 'pruefen';

export interface ReviewFinding {
  level: FindingLevel;
  section: string;
  where: string;
  text: string;
}

const CLICHES_DE = [
  'neonlicht', 'schatten der nacht', 'herzen im sturm', 'herz im sturm', 'echo in der dunkelheit', 'tanz der sterne',
  'unendliche weite', 'herz aus stein', 'tränen im regen', 'bis ans ende der welt', 'für immer und ewig', 'durch die nacht',
  'sternenstaub', 'symphonie', 'kaleidoskop', 'labyrinth', 'ozean der', 'flammen der', 'im licht der sterne', 'meer aus tränen',
  'feuer in mir', 'zwischen den zeilen', 'gegen den strom', 'wie ein vogel', 'flügel aus',
];
const CLICHES_EN = [
  'chasing shadows', 'neon lights', 'broken heart', 'in the rain', 'set me free', 'into the night', 'end of time',
  'fire inside', 'light up the sky', 'against all odds', 'tapestry', 'symphony', 'kaleidoscope', 'echoes of', 'whispers of',
  'shattered dreams', 'heart of gold', 'like a bird', 'till the end', 'stars align',
];
const CLICHE_RHYMES: [string, string][] = [
  ['herz', 'schmerz'], ['nacht', 'macht'], ['nacht', 'gemacht'], ['nacht', 'gedacht'], ['liebe', 'triebe'], ['sonne', 'wonne'],
  ['leben', 'geben'], ['mir', 'dir'], ['hand', 'land'], ['zeit', 'ewigkeit'], ['allein', 'sein'], ['tränen', 'sehnen'],
  ['fire', 'desire'], ['heart', 'apart'], ['love', 'above'], ['night', 'light'], ['pain', 'rain'], ['eyes', 'skies'],
  ['together', 'forever'], ['me', 'free'], ['you', 'true'],
];
const FILLERS = ['halt', 'eben', 'ja', 'doch', 'nun', 'oh', 'yeah', 'baby', 'ooh'];
/** Sung vocables: a hook device on hook lines ("oh oh", "whoa"), filler elsewhere. */
const VOCABLES = new Set(['oh', 'ooh', 'oho', 'whoa', 'woah', 'ah', 'aah', 'yeah', 'hey', 'na', 'la', 'eh', 'uh']);
const STOPWORDS = new Set([
  'aber', 'alle', 'auch', 'dann', 'dass', 'deine', 'deinen', 'dein', 'diese', 'doch', 'eine', 'einen', 'einer', 'immer', 'noch',
  'nicht', 'mein', 'meine', 'meinen', 'mich', 'dich', 'sich', 'sind', 'wenn', 'wird', 'wieder', 'weil', 'oder', 'schon', 'über',
  'with', 'that', 'this', 'your', 'from', 'when', 'what', 'have', 'just', 'like', 'into', 'they', 'were', 'will', 'been',
]);

const isChorus = (name: string) => /chorus|refrain|hook/i.test(name);
const isVerse = (name: string) => /strophe|verse/i.test(name);
const RAP_RE = /rap|spoken|flow|sprechgesang/i;
/** Spoken, not sung or rapped: an intro talk, a voice memo, a phone call. No syllable budget applies. */
const SPOKEN_RE = /spoken|gesprochen|sprechstimme|\bspricht\b|voice ?memo|voicemail|sprachnachricht|sprachmemo|anrufbeantworter|telefon/i;
const SUNG_RE = /gesang|gesungen|sing|sung|melod|vocal|pop|soul|r&b|refrain|chorus|hook/i;
const adlibFree = (text: string) => text.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
const letters = (s: string) => s.toLowerCase().replace(/[^a-zäöüß]/g, '');
const words = (s: string) => s.toLowerCase().replace(/[^a-zäöüß' ]/g, ' ').split(/\s+/).map((w) => w.replace(/'/g, '')).filter(Boolean);
const isContinuation = (t: string) => { const x = t.trim(); return !x || x === '-' || x === '~' || /^[-~]+$/.test(x); };
const sungSyllables = (m: MelodyNote[]) => m.filter((n) => !isContinuation(n.text));
const short = (t: string) => (t.length > 34 ? `${t.slice(0, 32)}…` : t);
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Max sung syllables per bar for the style and tempo (rule 2 of Lyric Craft). */
function budgetPerBar(rap: boolean, chorus: boolean, bpm: number): number {
  if (rap) return bpm <= 100 ? 16 : 14;
  if (chorus) return 4.5;
  if (bpm < 90) return 5;
  if (bpm <= 128) return 5.5;
  return 4.5;
}

/** Rhythm and intervals from the first note: a transposed repeat has the same contour. */
const melodyContour = (m: MelodyNote[]) => m.map((n) => `${n.midi - m[0].midi}@${n.beat}x${n.beats}`).join(' ');

/** Word-final schwa syllable like "-sen", "-ße", "-ter", "-del" (German). */
const isSchwaEnding = (syl: string) => {
  const s = letters(syl);
  return /^[^aeiouäöüy]*e(n|r|l|m|s|rn|ln|st|t)?$/.test(s) && !/(ent|ell|ett)$/.test(s);
};
const UNSTRESSED_PREFIX = /^(be|ge|ver|zer|ent|emp)$/;

export function reviewLyrics(lyrics: SongLyrics, ctx: ReviewContext): ReviewFinding[] {
  const out: ReviewFinding[] = [];
  const add = (level: FindingLevel, sec: { name: string }, ln: LyricLine | null, text: string) =>
    out.push({ level, section: sec.name, where: ln ? `${sec.name}, „${short(ln.text)}“` : sec.name, text });
  const de = !lyrics.language.toLowerCase().startsWith('en');
  // "Rap" alone makes every line rap; a mixed style ("Gesang + Rap") is decided per section.
  const styleRap = RAP_RE.test(lyrics.style);
  const songRap = styleRap && !SUNG_RE.test(lyrics.style.replace(new RegExp(RAP_RE.source, 'gi'), ''));
  const sectionRap = (sec: LyricSection) => {
    if (RAP_RE.test(sec.delivery ?? '')) return true;
    if (/gesungen|sung|sing/i.test(sec.delivery ?? '')) return false;
    if (RAP_RE.test(sec.name)) return true;
    return styleRap && isVerse(sec.name);
  };
  const lineKey = (ln: LyricLine) => letters(adlibFree(ln.text));
  const lineCount = new Map<string, number>();
  for (const sec of lyrics.sections) for (const ln of sec.lines) { const k = lineKey(ln); if (k) lineCount.set(k, (lineCount.get(k) ?? 0) + 1); }
  const bpb = ctx.beatsPerBar;

  const placed = resolveLineBars(lyrics);
  const allNotes: MelodyNote[] = [];
  const stats = { chorus: { midi: [] as number[], syl: 0, bars: 0, len: [] as number[] }, verse: { midi: [] as number[], syl: 0, bars: 0, len: [] as number[] } };
  // Keyed by line position and text: the same line at the same place in each chorus should be sung the same.
  const chorusLineMelody = new Map<string, { sig: string; where: string }>();

  for (let pi = 0; pi < placed.length; pi++) {
    const { section: sec, line: ln, startBar, bars } = placed[pi];
    const prev = pi > 0 ? placed[pi - 1] : null;
    if (prev && startBar < prev.startBar + prev.bars - 1e-6) {
      add('muss', sec, ln, `beginnt in Takt ${startBar}, die Zeile davor läuft aber bis Takt ${round1(prev.startBar + prev.bars)}: Takte überlappen`);
    }
    const sung = adlibFree(ln.text);
    if (!sung) continue;
    const chorus = isChorus(sec.name);
    const rap = songRap || sectionRap(sec) || (RAP_RE.test(ln.cue ?? '') && !/gesungen|sung/i.test(ln.cue ?? ''));
    const spoken = SPOKEN_RE.test(ln.cue ?? '') || SPOKEN_RE.test(sec.delivery ?? '');
    const m = ln.melody ?? [];
    const syl = sungSyllables(m);
    const total = bars * bpb;

    let sylCount = countSyllables(ln.text, lyrics.language);
    if (!m.length) {
      if (!spoken) add('muss', sec, ln, 'hat keine Gesangsmelodie (melody fehlt)');
    } else {
      const melText = letters(syl.map((n) => n.text).join(''));
      if (melText === letters(sung) || melText === letters(ln.text)) {
        sylCount = syl.length;
      } else {
        add('muss', sec, ln, `Melodie-Silben ergeben „${short(syl.map((n) => n.text).join(' '))}“, passen nicht zum Text (${countSyllables(ln.text, lyrics.language)} Silben im Text, ${syl.length} Melodie-Silben)`);
      }
      if (m.some((n) => n.beat + n.beats > total + 1e-6)) add('muss', sec, ln, `Melodie läuft über die ${bars} Takte der Zeile hinaus`);
      if (m.some((n, i) => i > 0 && m[i - 1].beat + m[i - 1].beats > n.beat + 1e-6)) add('muss', sec, ln, 'Melodie-Noten überlappen');
      const end = Math.max(...m.map((n) => n.beat + n.beats));
      const next = placed[pi + 1];
      const nextAdjacent = next && Math.abs(next.startBar - (startBar + bars)) < 1e-6 && next.line.melody?.length && next.line.melody[0].beat < 0.5;
      if (!rap && nextAdjacent && end > total - 0.5) add('pruefen', sec, ln, 'keine Atempause vor der nächsten Zeile (letzte Note endet weniger als einen halben Schlag vor dem Zeilenende)');
      if (ctx.key && ctx.key.steps.length < 12) {
        const strong = (n: MelodyNote) => Number.isInteger(n.beat) && (n.beat % bpb === 0 || (bpb === 4 && n.beat % 2 === 0));
        const off = m.filter((n) => strong(n) && !ctx.key!.steps.includes(pitchClass(n.midi - ctx.key!.root)));
        if (off.length) add('pruefen', sec, ln, `tonartfremde Noten auf schwerer Zählzeit: ${off.map((n) => `${n.text} ${noteName(n.midi)}`).join(', ')}`);
      }
      if (!chorus) {
        const leaps = m.filter((n, i) => i > 0 && Math.abs(n.midi - m[i - 1].midi) >= 8);
        if (leaps.length) add('pruefen', sec, ln, `Sprung von einer Sexte oder mehr außerhalb des Refrains (bei „${leaps.map((n) => n.text).join('“, „')}“)`);
      }
      if (rap) {
        const span = Math.max(...m.map((n) => n.midi)) - Math.min(...m.map((n) => n.midi));
        if (span > 7) add('pruefen', sec, ln, `Rap-Zeile mit ${span} Halbtönen Umfang: fast monoton halten, der Rhythmus ist die Melodie`);
      }
      if (de) {
        const bad: string[] = [];
        const longSchwa: string[] = [];
        m.forEach((n, i) => {
          if (isContinuation(n.text)) return;
          const prevNote = i > 0 ? m[i - 1] : null;
          const wordFinal = !n.text.trim().endsWith('-');
          const wordInner = prevNote && prevNote.text.trim().endsWith('-');
          if (prevNote && wordInner && wordFinal && isSchwaEnding(n.text)) {
            if (Number.isInteger(n.beat) && n.beat % bpb === 0 && prevNote.beats <= n.beats) bad.push(n.text);
            else if (n.beats >= 1.5 && n.beats > prevNote.beats * 1.5) longSchwa.push(n.text);
          }
          const wordStart = !prevNote || !prevNote.text.trim().endsWith('-');
          const nextNote = m[i + 1];
          if (wordStart && !wordFinal && UNSTRESSED_PREFIX.test(letters(n.text)) && Number.isInteger(n.beat) && n.beat % bpb === 0 && nextNote && nextNote.beats < n.beats) bad.push(n.text);
        });
        if (bad.length) add('pruefen', sec, ln, `unbetonte Silbe auf Schlag 1 (${bad.join(', ')}): Betonung verschieben, die betonte Silbe gehört auf die schwere Zählzeit`);
        if (longSchwa.length) add('pruefen', sec, ln, `lang gehaltene Endsilbe mit Schwa (${longSchwa.join(', ')}): lange Töne auf offene, betonte Vokale legen`);
      }
      allNotes.push(...m);
    }

    const max = Math.round(budgetPerBar(rap, chorus, ctx.bpm) * bars);
    if (!spoken) {
      if (sylCount > max + 1) add('muss', sec, ln, `${sylCount} Silben auf ${bars} ${bars === 1 ? 'Takt' : 'Takte'}, Richtwert bei ${ctx.bpm} BPM höchstens ${max}: kürzen`);
      else if (rap && sylCount < Math.round(6 * bars)) add('pruefen', sec, ln, `nur ${sylCount} Silben auf ${bars} Takte, für Rap sehr dünn`);
    }

    const hookLine = chorus || /hook|pre/i.test(sec.name) || (lineCount.get(lineKey(ln)) ?? 0) >= 2;
    const fillerHits = words(sung).filter((w) => FILLERS.includes(w) && !(hookLine && VOCABLES.has(w)));
    if (fillerHits.length >= 2) add('pruefen', sec, ln, `Füllwörter (${fillerHits.join(', ')}): klingt nach aufgefüllter Silbenzahl`);

    const lower = ` ${sung.toLowerCase()} `;
    const cliches = (de ? CLICHES_DE : CLICHES_EN).filter((c) => lower.includes(c));
    if (cliches.length) add('muss', sec, ln, `Klischee „${cliches.join('“, „')}“: durch ein konkretes Bild ersetzen`);

    const bucket = chorus ? stats.chorus : isVerse(sec.name) ? stats.verse : null;
    if (bucket && !spoken) {
      bucket.syl += sylCount;
      bucket.bars += bars;
      bucket.midi.push(...m.map((n) => n.midi));
      bucket.len.push(...syl.map((n) => n.beats));
    }
    if (chorus && m.length) {
      const k = `${sec.lines.indexOf(ln)}|${letters(sung)}`;
      const seen = chorusLineMelody.get(k);
      const sig = melodyContour(m);
      if (seen && seen.sig !== sig) add('pruefen', sec, ln, `gleiche Refrainzeile wie in ${seen.where}, aber andere Melodie: Wiederholung gleich singen, damit sie hängen bleibt`);
      else if (!seen) chorusLineMelody.set(k, { sig, where: sec.name });
    }
  }

  for (const sec of lyrics.sections) {
    const sum = sec.lines.reduce((n, l) => n + (l.bars && l.bars > 0 ? l.bars : 2), 0);
    if (sec.bars && sum > sec.bars + 1e-6) add('pruefen', sec, null, `Zeilen ergeben ${sum} Takte, der Teil hat nur ${sec.bars}`);
    const ends = sec.lines.map((l) => words(adlibFree(l.text)).pop() ?? '').map(letters);
    if (!isChorus(sec.name)) {
      const dup = ends.filter((w, i) => w && ends.indexOf(w) !== i);
      if (dup.length) add('pruefen', sec, null, `gleiches Wort reimt auf sich selbst (${[...new Set(dup)].join(', ')}): identischer Reim wirkt schwach`);
    }
    const pairs: string[] = [];
    for (let i = 0; i < ends.length; i++) {
      for (let j = i + 1; j < Math.min(ends.length, i + 4); j++) {
        const hit = CLICHE_RHYMES.find(([a, b]) => (ends[i] === a && ends[j] === b) || (ends[i] === b && ends[j] === a));
        if (hit) pairs.push(`${hit[0]}/${hit[1]}`);
      }
    }
    if (pairs.length) add('pruefen', sec, null, `abgenutzter Reim (${[...new Set(pairs)].join(', ')}): unreinen Reim, Assonanz oder ein überraschendes Wort suchen`);
  }

  const first = lyrics.sections[0];
  if (allNotes.length && first) {
    const whole = { name: 'ganzer Song' };
    const lo = Math.min(...allNotes.map((n) => n.midi));
    const hi = Math.max(...allNotes.map((n) => n.midi));
    const span = hi - lo;
    if (lo < 40 || hi > 81) add('muss', whole, null, `Melodie reicht von ${noteName(lo)} bis ${noteName(hi)}, außerhalb normaler Stimmlagen (E2 bis A5)`);
    if (span > 19) add('muss', whole, null, `Tonumfang ${noteName(lo)} bis ${noteName(hi)} (${span} Halbtöne), höchstens eine Oktave plus Quarte`);
    else if (span > 17) add('pruefen', whole, null, `Tonumfang ${noteName(lo)} bis ${noteName(hi)} (${span} Halbtöne) ist groß für Laien`);
  }

  const choruses = lyrics.sections.filter((s) => isChorus(s.name));
  if (first) {
    if (!choruses.length) {
      add('muss', first, null, 'kein Refrain/Hook-Teil (Sektion mit „Chorus“, „Refrain“ oder „Hook“ im Namen)');
    } else {
      const title = words(lyrics.title).join(' ');
      if (title && !/^ohne titel$/.test(title)) {
        const c = choruses[0];
        const lines = c.lines.map((l) => words(adlibFree(l.text)).join(' '));
        const inChorus = lines.some((l) => ` ${l} `.includes(` ${title} `));
        if (!inChorus) add('muss', c, null, `Titel „${lyrics.title}“ kommt im Refrain nicht vor: Titel als Hook in die erste oder letzte Refrainzeile`);
        else if (!` ${lines[0]} `.includes(` ${title} `) && !` ${lines[lines.length - 1]} `.includes(` ${title} `)) add('pruefen', c, null, 'Titel steht nur in einer mittleren Refrainzeile: erste oder letzte Zeile ist stärker');
      }
    }
  }

  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  if (first && stats.chorus.bars && stats.verse.bars) {
    const c = choruses[0] ?? first;
    if (stats.chorus.syl / stats.chorus.bars >= stats.verse.syl / stats.verse.bars) add('pruefen', c, null, `Refrain ist mit ${round1(stats.chorus.syl / stats.chorus.bars)} Silben pro Takt nicht luftiger als die Strophen (${round1(stats.verse.syl / stats.verse.bars)}): weniger Wörter, längere Töne`);
    if (stats.chorus.midi.length && stats.verse.midi.length && avg(stats.chorus.midi) <= avg(stats.verse.midi)) add('pruefen', c, null, 'Refrain liegt im Schnitt nicht höher als die Strophen: Hook anheben');
    if (stats.chorus.len.length && stats.verse.len.length && avg(stats.chorus.len) <= avg(stats.verse.len)) add('pruefen', c, null, 'Refrain hat keine längeren Töne als die Strophen');
  }

  const verses = lyrics.sections.filter((s) => isVerse(s.name));
  for (let i = 1; i < verses.length; i++) {
    const bag = (s: LyricSection) => new Set(s.lines.flatMap((l) => words(adlibFree(l.text))).filter((w) => w.length >= 4 && !STOPWORDS.has(w)));
    const a = bag(verses[i - 1]);
    const b = bag(verses[i]);
    const shared = [...b].filter((w) => a.has(w)).length;
    if (b.size && shared / Math.min(a.size, b.size) > 0.4) add('pruefen', verses[i], null, `wiederholt viele Wörter aus „${verses[i - 1].name}“: die Strophe soll die Geschichte weiterbringen (neue Zeit, neuer Ort, neue Erkenntnis)`);
  }

  return out;
}

export const CONTENT_CHECKLIST = [
  'Kern: Lässt sich in einem Satz sagen, wer singt, was die Person will und was im Weg steht? Dient jede Zeile diesem Kern?',
  'Erste Zeile: Zieht sie sofort in eine konkrete Situation (Ort, Zeit, Gegenstand, Handlung) statt mit einer Gefühlsbehauptung zu beginnen?',
  'Show, don\'t tell: Hat jede Strophe mindestens zwei Sinnesdetails (sehen, hören, riechen, schmecken, tasten), die das Gefühl zeigen, ohne es zu benennen?',
  'Erzählbogen: Bringt jede Strophe Neues (Zeit vergeht, Ort wechselt, Einsicht wächst), sodass der gleiche Refrain danach mehr bedeutet?',
  'Hook: Ist der Titel kurz, singbar, an erster oder letzter Refrainzeile platziert, auf offenem Vokal und der höchsten oder längsten Note?',
  'Stabil/instabil: Ist der Pre-Chorus unruhig (kürzere Zeilen, offene Frage, unreiner Reim) und löst der Refrain auf (gerade Zeilenzahl, reiner Reim auf den Titel)?',
  'Bridge: Bringt sie einen echten Perspektivwechsel oder eine Wendung statt den Refrain zu umschreiben?',
  'Perspektive und Zeitform: Bleiben Ich/Du/Wir und Präsens/Präteritum durchgehend gleich, außer an einer gewollten Stelle?',
  'Sprache: Starke, konkrete Verben statt sein/haben/machen? Natürliche Satzstellung ohne Umstellung für den Reim („ins Haus ich ging“)? Keine Füllwörter für die Silbenzahl?',
  'Prosodie: Klingt jede Zeile laut gesprochen im Songtempo natürlich, mit betonten Silben auf schweren Zählzeiten und kurzen, unbetonten Endsilben („-en“, „-er“, „-e“)?',
  'Reim: Sitzt der Reim auf der betonten Silbe? Abwechslung aus reinem Reim, unreinem Reim, Assonanz und Binnenreim? Reimpaare, die man kommen hört, ersetzt?',
  'Klischee: Gibt es eine Zeile, die so in hundert anderen Songs stehen könnte? Dann durch ein Detail ersetzen, das nur in diesem Song stehen kann.',
  'Deutsch: Anglizismen nur, wenn man sie so spricht, nie als Reimkrücke? Kein Abrutschen in Schlager-Kitsch?',
  'Rap (falls Rap): Mehrsilbige Reime und Binnenreime, Punchline am Zeilenende vor einer Pause, mindestens ein Flow-Wechsel pro Strophe?',
];
