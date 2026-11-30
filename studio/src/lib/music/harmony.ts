// Chord symbols and Roman numerals, voicings with voice leading, chord rhythms and bass lines.
// Pure functions: ticks in, notes out (PPQ 96, a step is 24 ticks).
import { TICKS_PER_STEP } from '../model/types';
import type { NoteLike } from './ops';
import { CHORDS, getScale, pitchClass } from './theory';

export interface ChordSpec {
  /** Pitch class of the root, 0 = C. */
  root: number;
  /** Intervals above the root in semitones (from CHORDS). */
  intervals: number[];
  /** CHORDS id, e.g. 'm7'. */
  quality: string;
  /** Pitch class of the bass if it isn't the root (slash chord or inversion). */
  bass?: number;
  /** Display name like "Am7" or "C/E". */
  name: string;
}

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const pcName = (pc: number, flats = false) => (flats ? FLAT : SHARP)[pitchClass(pc)];

const LETTER: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };

/** "C", "F#", "Bb", "H" -> pitch class, or null. */
export function parsePitchClass(s: string): number | null {
  const m = /^\s*([A-Ha-h])([#b♯♭]?)\s*$/.exec(s);
  if (!m) return null;
  return pitchClass(LETTER[m[1].toLowerCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0));
}

/** Suffix as written in a chord symbol -> CHORDS id. */
const SUFFIX: Record<string, string> = {
  '': 'maj', maj: 'maj', M: 'maj', m: 'min', min: 'min', '-': 'min', dim: 'dim', '°': 'dim', o: 'dim', aug: 'aug', '+': 'aug',
  sus2: 'sus2', sus4: 'sus4', sus: 'sus4', 5: '5', 6: '6', m6: 'm6', 7: '7', dom7: '7', maj7: 'maj7', M7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7',
  m7: 'm7', min7: 'm7', '-7': 'm7', mmaj7: 'mMaj7', mMaj7: 'mMaj7', 'm(maj7)': 'mMaj7', m7b5: 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5',
  dim7: 'dim7', '°7': 'dim7', o7: 'dim7', '7sus4': '7sus4', '7sus': '7sus4', add9: 'add9', madd9: 'madd9', 'm(add9)': 'madd9',
  9: '9', maj9: 'maj9', M9: 'maj9', m9: 'm9', 11: '11', m11: 'm11', 13: '13',
};

const chordName = (root: number, quality: string, bass: number | undefined, flats: boolean) => {
  const suffix = quality === 'maj' ? '' : quality === 'min' ? 'm' : quality;
  return `${pcName(root, flats)}${suffix}${bass !== undefined && bass !== root ? `/${pcName(bass, flats)}` : ''}`;
};

function makeChord(root: number, quality: string, bass: number | undefined, flats: boolean): ChordSpec {
  const def = CHORDS.find((c) => c.id === quality);
  if (!def) throw new Error(`Akkordtyp "${quality}" unbekannt`);
  return { root, quality, intervals: def.intervals, ...(bass !== undefined && bass !== root ? { bass } : {}), name: chordName(root, quality, bass, flats) };
}

/** "Am7", "F#m7b5", "C/E", "Bbmaj9", "Hm" -> chord, or throws with a German message. */
export function parseChordSymbol(sym: string, flats?: boolean): ChordSpec {
  const m = /^([A-Ha-h])([#b♯♭]?)([^/]*)(?:\/([A-Ha-h][#b♯♭]?))?$/.exec(sym.trim());
  if (!m) throw new Error(`Akkord "${sym}" nicht lesbar, z. B. Am7, F#m, C/E, Bbmaj9`);
  const root = parsePitchClass(m[1] + m[2])!;
  const quality = SUFFIX[m[3]] ?? SUFFIX[m[3].toLowerCase()];
  if (!quality) throw new Error(`Akkordtyp "${m[3]}" in "${sym}" unbekannt`);
  const bass = m[4] ? parsePitchClass(m[4])! : undefined;
  return makeChord(root, quality, bass, flats ?? /b|♭/.test(m[2] + (m[4] ?? '').slice(1)));
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const ROMAN: Record<string, number> = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };

/** Semitones of a scale degree (0-based) above the tonic: plain numerals follow the mode, b/# are relative to major. */
function degreeOffset(degree: number, acc: string, scaleId: string): number {
  const steps = getScale(scaleId).steps.length === 7 ? getScale(scaleId).steps : MAJOR;
  if (!acc) return steps[degree];
  return MAJOR[degree] + (acc === 'b' ? -1 : 1);
}

/** Diatonic quality of a seventh/triad on a degree of the mode: 'maj' | 'min' | 'dim' | 'aug'. */
function triadQuality(degree: number, scaleId: string): string {
  const s = getScale(scaleId).steps.length === 7 ? getScale(scaleId).steps : MAJOR;
  const at = (d: number) => s[d % 7] + 12 * Math.floor(d / 7);
  const third = at(degree + 2) - at(degree);
  const fifth = at(degree + 4) - at(degree);
  if (third === 4 && fifth === 8) return 'aug';
  if (third === 3 && fifth === 6) return 'dim';
  return third === 4 ? 'maj' : 'min';
}

/**
 * Roman numeral in a key: "i", "VI", "bVII", "V7/vi", "ii9", "iiø7", "vii°", "IVmaj7", "#iv°", "Isus4".
 * Case sets major/minor, ° diminished, ø half-diminished, + augmented. A plain numeral is a degree of the
 * mode (VI in minor = 6th of natural minor), b/# shift relative to the major scale (bVII in minor = 10).
 */
export function parseRoman(rn: string, tonic: number, scaleId = 'major', flats?: boolean): ChordSpec {
  const t = rn.trim().replace(/º/g, '°');
  const [main, target] = t.split('/');
  let base = tonic;
  if (target) {
    const tgt = parseRoman(target, tonic, scaleId, flats);
    base = tgt.root;
    // Secondary chords are spelled relative to the major scale of their target.
    return parseRoman(main, base, 'major', flats ?? true);
  }
  const m = /^([b#♭♯]?)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(°|ø|\+)?(.*)$/.exec(main);
  if (!m) throw new Error(`Stufe "${rn}" nicht lesbar, z. B. i, VI, bVII, V7/vi, ii7`);
  const acc = m[1] === '♭' ? 'b' : m[1] === '♯' ? '#' : m[1];
  const degree = ROMAN[m[2].toLowerCase()];
  const upper = m[2] === m[2].toUpperCase();
  const root = pitchClass(base + degreeOffset(degree, acc, scaleId));
  const mark = m[3] ?? '';
  const ext = m[4] ?? '';
  let quality: string;
  if (mark === '°') quality = ext.startsWith('7') ? 'dim7' : 'dim';
  else if (mark === 'ø') quality = 'm7b5';
  else if (mark === '+') quality = 'aug';
  else if (upper) {
    const map: Record<string, string> = { '': 'maj', 7: '7', maj7: 'maj7', M7: 'maj7', 9: '9', maj9: 'maj9', 11: '11', 13: '13', 6: '6', sus2: 'sus2', sus4: 'sus4', sus: 'sus4', add9: 'add9', 5: '5', '7sus4': '7sus4' };
    quality = map[ext] ?? '';
  } else {
    const map: Record<string, string> = { '': 'min', 7: 'm7', 9: 'm9', 11: 'm11', 6: 'm6', add9: 'madd9', maj7: 'mMaj7', '7b5': 'm7b5', sus2: 'sus2', sus4: 'sus4' };
    quality = map[ext] ?? '';
  }
  if (!quality) throw new Error(`Zusatz "${ext}" in Stufe "${rn}" unbekannt`);
  // A plain diatonic numeral without marks takes the mode's own triad (vii in major is diminished).
  if (!mark && !acc && !ext && !upper && triadQuality(degree, scaleId) === 'dim') quality = 'dim';
  const useFlats = flats ?? (acc === 'b' || [5, 10, 3, 8, 1].includes(tonic));
  return makeChord(root, quality, undefined, useFlats);
}

const isRomanToken = (s: string) => /^[b#♭♯]?(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(°|º|ø|\+)?[^A-Za-z]*(maj|sus|add|M)?[0-9]*([b#][0-9]+)?(\/.*)?$/.test(s.trim());

/** Splits "i VI III VII", "Am7 | Fmaj7 | C/E | G6" or "I–V–vi–IV" into tokens. */
export const progressionTokens = (s: string): string[] => s.split(/[\s|,–—]+|\s-\s/).map((x) => x.trim()).filter(Boolean);

/** A progression of chord symbols or Roman numerals (needs the tonic for numerals). */
export function parseProgression(s: string, tonic: number | null, scaleId = 'major'): ChordSpec[] {
  const tokens = progressionTokens(s);
  if (!tokens.length) throw new Error('Leere Akkordfolge');
  const flats = tonic !== null && [5, 10, 3, 8, 1].includes(tonic);
  return tokens.map((tok) => {
    if (isRomanToken(tok)) {
      if (tonic === null) throw new Error(`Für Stufen wie "${tok}" braucht es eine Tonart (key)`);
      return parseRoman(tok, tonic, scaleId, flats);
    }
    return parseChordSymbol(tok);
  });
}

/** Chord in a set of pitches (root and template), or null. */
export function identifyChord(midis: number[]): ChordSpec | null {
  const pcs = [...new Set(midis.map(pitchClass))];
  if (!pcs.length) return null;
  const lowest = pitchClass(Math.min(...midis));
  if (pcs.length === 1) return makeChord(lowest, '5', undefined, false);
  for (const root of [lowest, ...pcs.filter((p) => p !== lowest)]) {
    const set = new Set(pcs.map((p) => pitchClass(p - root)));
    for (const c of CHORDS) {
      const want = new Set(c.intervals.map(pitchClass));
      if (want.size === set.size && [...want].every((x) => set.has(x))) return makeChord(root, c.id, lowest, false);
    }
  }
  // No exact template: lowest note as root, its third decides major or minor.
  const set = new Set(pcs.map((p) => pitchClass(p - lowest)));
  return makeChord(lowest, set.has(3) && !set.has(4) ? 'min' : set.has(7) || set.has(4) ? 'maj' : '5', undefined, false);
}

// ---------- voicing and voice leading ----------

export type Voicing = 'close' | 'open' | 'spread' | 'quartal' | 'rootless' | 'power' | 'triad';

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Chord tones as pitch classes, at most `maxVoices` (the 5th goes first, then 11th). */
function chordPcs(c: ChordSpec, maxVoices: number, rootless = false): number[] {
  let iv = [...new Set(c.intervals.map((x) => (x === 12 ? 0 : x)))];
  if (rootless) {
    // Drop root and keep colour tones (3, 5, 7, 9); if only a triad, add the 9th (2) for warmth.
    const withoutRoot = iv.filter((x) => x !== 0);
    if (withoutRoot.length < 3 && !withoutRoot.includes(2) && !withoutRoot.includes(14)) withoutRoot.push(14);
    iv = withoutRoot;
  }
  const drop = [7, 17, 14];
  for (const d of drop) if (iv.length > maxVoices && iv.includes(d) && iv.length > 3) iv = iv.filter((x) => x !== d);
  while (iv.length > maxVoices) iv.pop();
  return iv.map((x) => pitchClass(c.root + x));
}

/** Root, third (or sus tone) and fifth only, without extensions or doubled root. */
function triadPcs(c: ChordSpec, maxVoices: number): number[] {
  const iv = new Set(c.intervals.map((x) => x % 12));
  const third = [4, 3, 5, 2].find((x) => iv.has(x));
  const fifth = [7, 6, 8].find((x) => iv.has(x));
  const picked = [0, third, fifth].filter((x): x is number => x !== undefined);
  if (picked.length < 3) return chordPcs(c, Math.min(3, maxVoices));
  return picked.slice(0, Math.max(2, maxVoices)).map((x) => pitchClass(c.root + x));
}

/** All close-position voicings of the pitch classes with their lowest note in [lo, hi]. */
function closeCandidates(pcs: number[], lo: number, hi: number): number[][] {
  const out: number[][] = [];
  for (let inv = 0; inv < pcs.length; inv++) {
    const order = [...pcs.slice(inv), ...pcs.slice(0, inv)];
    for (let start = lo; start <= hi; start++) {
      if (pitchClass(start) !== order[0]) continue;
      const v = [start];
      for (const p of order.slice(1)) {
        let n = v[v.length - 1] + 1;
        while (pitchClass(n) !== p) n++;
        v.push(n);
      }
      out.push(v);
    }
  }
  return out;
}

/** Movement between two voicings: sorted voice pairs, or nearest-note distance when the sizes differ. */
export function voiceMovement(a: number[], b: number[]): number {
  const x = [...a].sort((p, q) => p - q), y = [...b].sort((p, q) => p - q);
  if (x.length === y.length) return x.reduce((s, v, i) => s + Math.abs(v - y[i]), 0);
  const near = (v: number, list: number[]) => Math.min(...list.map((w) => Math.abs(v - w)));
  return (y.reduce((s, v) => s + near(v, x), 0) + x.reduce((s, v) => s + near(v, y), 0)) / 2;
}

export interface VoiceOptions {
  voicing?: Voicing;
  /** Octave of the chord body (4 = around C4). Default 4. */
  octave?: number;
  voiceLeading?: boolean;
  /** At most this many voices in the upper structure. Default 4. */
  maxVoices?: number;
  /** Pitch limits of the instrument. */
  lo?: number;
  hi?: number;
}

/**
 * Voicings for a progression. With voice leading every chord takes the candidate with the least total
 * movement from the previous one (common tones stay), with a pull back to the register so it can't drift.
 */
export function voiceProgression(chords: ChordSpec[], opts: VoiceOptions = {}): number[][] {
  const { voicing = 'close', octave = 4, voiceLeading = true, maxVoices = 4, lo = 0, hi = 127 } = opts;
  const center = (octave + 1) * 12 + 4;
  const out: number[][] = [];
  let prev: number[] | null = null;
  for (const c of chords) {
    if (voicing === 'power') {
      let r = (octave + 1) * 12 + c.root;
      while (r > center + 5) r -= 12;
      while (r < center - 7) r += 12;
      const v = [r, r + 7, r + 12].map((n) => fitInto(n, lo, hi));
      prev = v;
      out.push(v);
      continue;
    }
    if (voicing === 'quartal') {
      const pcs = chordPcs(c, Math.min(maxVoices, 4));
      let base = (octave + 1) * 12 + pcs[0];
      while (base > center - 2) base -= 12;
      while (base < center - 14) base += 12;
      const v = [base, base + 5, base + 10];
      if (maxVoices >= 4) v.push(base + 15);
      // Adjust top voice to the nearest chord tone so the chord quality still reads.
      const thirdPc = c.intervals.includes(3) ? pitchClass(c.root + 3) : c.intervals.includes(4) ? pitchClass(c.root + 4) : null;
      if (thirdPc !== null && !v.some((n) => pitchClass(n) === thirdPc)) {
        const last = v[v.length - 1];
        let best = last;
        for (let d = -2; d <= 2; d++) if (pitchClass(last + d) === thirdPc) best = last + d;
        v[v.length - 1] = best;
      }
      prev = v;
      out.push(v.map((n) => fitInto(n, lo, hi)));
      continue;
    }
    const pcs = voicing === 'triad' ? triadPcs(c, maxVoices) : chordPcs(c, maxVoices, voicing === 'rootless');
    let cands = closeCandidates(pcs, center - 9, center + 4);
    if (!voiceLeading || !prev) {
      const rootPos = cands.filter((v) => pitchClass(v[0]) === c.root);
      const pool = (voiceLeading ? cands : rootPos.length ? rootPos : cands);
      cands = pool;
    }
    const cost = (v: number[]) => (prev && voiceLeading ? voiceMovement(prev, v) : 0) + 0.35 * Math.abs(mean(v) - center);
    let best = cands.reduce((b, v) => (cost(v) < cost(b) ? v : b), cands[0]);
    prev = best;
    if (voicing === 'open' && best.length >= 3) best = [best[0], ...best.slice(2), best[1] + 12].sort((a, b) => a - b);
    if (voicing === 'spread') {
      const bassPc = c.bass ?? c.root;
      let low = (octave) * 12 + bassPc;
      while (low > best[0] - 7) low -= 12;
      best = [low, ...best];
    }
    out.push(best.map((n) => fitInto(n, lo, hi)));
  }
  return out;
}

/** Octave-shifts a pitch into [lo, hi] if possible. */
export function fitInto(midi: number, lo: number, hi: number): number {
  let m = midi;
  while (m < lo && m + 12 <= 127) m += 12;
  while (m > hi && m - 12 >= 0) m -= 12;
  return m;
}

// ---------- rhythm ----------

export type ChordRhythm = 'whole' | 'half' | 'quarter' | 'stabs' | 'pump8' | 'syncopated' | 'bossa' | 'waltz' | 'broken' | 'arp-up' | 'arp-down' | 'arp-updown' | 'skank' | 'charleston';

interface Hit { start: number; length: number; vel: number }

/** "x..x..x." with X loud, x normal, o soft, - holds the previous hit, . rest; one char per 16th, repeats over the span. */
export function gridHits(grid: string, span: number, offset = 0): Hit[] {
  const g = grid.replace(/[\s|]/g, '');
  if (!g.length || /[^Xxo.\-_]/.test(g)) throw new Error(`Rhythmus "${grid}" nicht lesbar: X laut, x normal, o leise, - halten, . Pause`);
  const out: Hit[] = [];
  const steps = Math.round(span / TICKS_PER_STEP);
  for (let i = 0; i < steps; i++) {
    const ch = g[(i + offset) % g.length];
    if (ch === 'X' || ch === 'x' || ch === 'o') out.push({ start: i * TICKS_PER_STEP, length: TICKS_PER_STEP, vel: ch === 'X' ? 0.9 : ch === 'x' ? 0.75 : 0.5 });
    else if (ch === '-' && out.length && i > 0) out[out.length - 1].length += TICKS_PER_STEP;
  }
  return out;
}

const RHYTHM_GRID: Record<string, string> = {
  half: 'X-------x-------',
  quarter: 'X---x---x---x---',
  stabs: '..x...x...x...x.',
  pump8: 'X-x-x-x-x-x-x-x-',
  syncopated: 'X--x--X---x-X---',
  bossa: 'X--x---x--x---x-',
  waltz: 'X---x---x---',
  // Reggae/one-drop: short chops on beats 2 and 4. Jazz comping: beat 1 and the "and" of 2.
  skank: '....x.......x...',
  charleston: 'X-....x---......',
};

export interface ExpandOptions extends VoiceOptions {
  /** Ticks per chord. */
  chordTicks: number;
  rhythm?: ChordRhythm | string;
  /** First tick. */
  start?: number;
  velocity?: number;
  /** Share of each hit's length that sounds, 0.1..1 (1 = full length). */
  gate?: number;
}

/** Notes for a progression: voiced, then played in the rhythm. Returns the voicings too. */
export function expandChords(chords: ChordSpec[], opts: ExpandOptions): { notes: NoteLike[]; voicings: number[][] } {
  const { chordTicks, rhythm = 'whole', start = 0, velocity = 0.75 } = opts;
  const gate = Math.max(0.1, Math.min(1, opts.gate ?? 1));
  const voicings = voiceProgression(chords, opts);
  const notes: NoteLike[] = [];
  const scale = velocity / 0.75;
  voicings.forEach((v, ci) => {
    const t0 = start + ci * chordTicks;
    const upper = opts.voicing === 'spread' ? v.slice(1) : v;
    if (rhythm === 'broken') {
      // Alberti / broken piano pattern in 8th notes: low - high - mid - high.
      const asc = [...v].sort((a, b) => a - b);
      const loN = asc[0], hiN = asc[asc.length - 1], midN = asc[Math.floor(asc.length / 2)];
      const seq = asc.length >= 4 ? [loN, asc[1], hiN, asc[2]] : [loN, hiN, midN, hiN];
      for (let t = 0, i = 0; t < chordTicks; t += 2 * TICKS_PER_STEP, i++) {
        notes.push({ start: t0 + t, length: Math.min(2 * TICKS_PER_STEP - 2, chordTicks - t), midi: seq[i % seq.length], velocity: clampVel((i % 4 === 0 ? 0.82 : 0.66) * scale), pan: 0 });
      }
      return;
    }
    if (rhythm.startsWith('arp')) {
      const asc = [...upper].sort((a, b) => a - b);
      const seq = rhythm === 'arp-down' ? [...asc].reverse() : rhythm === 'arp-updown' && asc.length > 2 ? [...asc, ...asc.slice(1, -1).reverse()] : asc;
      for (let t = 0, i = 0; t < chordTicks; t += TICKS_PER_STEP, i++) {
        notes.push({ start: t0 + t, length: TICKS_PER_STEP, midi: seq[i % seq.length], velocity: clampVel((i % 4 === 0 ? 0.85 : 0.68) * scale), pan: 0 });
      }
      if (opts.voicing === 'spread') notes.push({ start: t0, length: chordTicks, midi: v[0], velocity: clampVel(0.7 * scale), pan: 0 });
      return;
    }
    const hits = rhythm === 'whole' ? [{ start: 0, length: chordTicks, vel: 0.75 }] : gridHits(RHYTHM_GRID[rhythm] ?? rhythm, chordTicks);
    for (const h of hits) {
      for (const m of v) notes.push({ start: t0 + h.start, length: Math.min(h.length, chordTicks - h.start), midi: m, velocity: clampVel(h.vel * scale), pan: 0 });
    }
  });
  if (gate < 1) for (const n of notes) n.length = Math.max(1, Math.round(n.length * gate));
  return { notes, voicings };
}

const clampVel = (v: number) => Math.max(0.05, Math.min(1, Math.round(v * 100) / 100));

// ---------- bass ----------

export type BassStyle = 'root' | 'octaves' | 'walking' | 'syncopated' | '808-glide' | 'offbeat' | 'pedal' | 'bossa' | 'funk' | 'melodic' | 'waltz' | 'eighths' | 'tresillo';

export interface BassChord { chord: ChordSpec; start: number; length: number }

export type BassRegister = 'low' | 'mid' | 'high';

/** Lowest root per register; roots land in [lo, lo + 11]: low E1 to D#2, mid A1 to G#2, high D2 to C#3. */
export const BASS_REGISTER_LO: Record<BassRegister, number> = { low: 28, mid: 33, high: 38 };

const LOW_BASS_GENRES = /trap|drill|phonk|808|dubstep|riddim|dnb|drum ?(and|&|n) ?bass|jungle|techno|hardstyle|hardcore|grime|reggaeton|dancehall|afro|amapiano|house|edm|bass ?music/i;

/**
 * Register for a bass line when none is asked for: 808s, sub basses and club or trap genres sit low,
 * a played bass in pop, rock, indie, funk or hip-hop sits around A1 to D3 where it stays defined.
 */
export function defaultBassRegister(style: BassStyle, genre: string | null | undefined, instrument: string): BassRegister {
  if (style === '808-glide' || /808|\bsub/i.test(instrument)) return 'low';
  if (genre && LOW_BASS_GENRES.test(genre)) return 'low';
  return 'mid';
}

/**
 * Lowest root for makeBassline: the register's floor inside the instrument range, so at least an octave
 * stays above it; a narrow range falls back to E1 or the bottom of the range.
 */
export function bassRootFloor(register: BassRegister, lo: number, hi: number): number {
  for (const floor of [Math.max(lo, BASS_REGISTER_LO[register]), Math.max(lo, 28)]) if (hi - floor >= 12) return floor;
  return lo;
}

export interface BassOptions {
  style: BassStyle;
  /** Lowest allowed pitch for the root (default E1 = 28); roots land in [lo, lo + 11]. */
  lo?: number;
  hi?: number;
  /** Kick onsets in ticks (song or pattern time) for avoid-kick and 808. */
  kicks?: number[];
  avoidKick?: boolean;
  /** Scale for walking passing tones and diatonic approach notes. */
  tonic?: number;
  scaleId?: string;
  /**
   * How the last note before a chord change leads into the next root. Default: chromatic for walking,
   * funk and bossa (jazz idiom), diatonic (scale neighbour) for every other style.
   */
  approach?: 'diatonic' | 'chromatic';
  velocity?: number;
  barTicks?: number;
}

/**
 * Bass line from chords. Roots sit in one octave starting at `lo`; approach notes lead into the next
 * root; with avoidKick notes that ring over a kick end right before it (notes starting with the kick stay).
 */
export function makeBassline(chords: BassChord[], opts: BassOptions): NoteLike[] {
  const { style, lo = 28, hi = 127, kicks = [], avoidKick = false, velocity = 0.8, barTicks = 384 } = opts;
  const chromatic = (opts.approach ?? (style === 'walking' || style === 'funk' || style === 'bossa' ? 'chromatic' : 'diatonic')) === 'chromatic';
  const keyPcs = opts.tonic !== undefined ? getScale(opts.scaleId ?? 'major').steps.map((x) => pitchClass(opts.tonic! + x)) : null;
  const rootOf = (c: ChordSpec) => { let m = lo + pitchClass((c.bass ?? c.root) - lo); if (m > hi) m -= 12; return m; };
  const S = TICKS_PER_STEP;
  const out: NoteLike[] = [];
  const add = (start: number, length: number, midi: number, vel = velocity, extra: Partial<NoteLike> = {}) =>
    out.push({ start, length: Math.max(1, length), midi: Math.max(0, Math.min(127, midi)), velocity: clampVel(vel), pan: 0, ...extra });
  chords.forEach((bc, i) => {
    const r = rootOf(bc.chord);
    const next = chords[i + 1] ? rootOf(chords[i + 1].chord) : null;
    const fifth = r + 7, oct = r + 12;
    const third = r + (bc.chord.intervals.includes(3) ? 3 : 4);
    const end = bc.start + bc.length;
    const approach = () => {
      if (next === null || next === r) return null;
      const dir = next > r ? -1 : 1;
      if (chromatic) return next + dir;
      // Diatonic: the nearest scale tone next to the target, from the side we come from; without a key a chord tone.
      const inKey = (m: number) => (keyPcs ? keyPcs.includes(pitchClass(m)) : bc.chord.intervals.some((iv) => pitchClass(bc.chord.root + iv) === pitchClass(m)));
      for (const side of [dir, -dir]) {
        for (let k = 1; k <= 2; k++) {
          const m = next + side * k;
          if (m !== r && inKey(m)) return m;
        }
      }
      return null;
    };
    switch (style) {
      case 'root':
        for (let t = bc.start; t < end; t += barTicks) add(t, Math.min(barTicks, end - t) - 6, r, t === bc.start ? velocity : velocity * 0.9);
        break;
      case 'octaves':
        for (let t = bc.start, k = 0; t < end; t += 2 * S, k++) add(t, 2 * S - 4, k % 2 ? oct : r, k % 2 ? velocity * 0.85 : velocity);
        break;
      case 'offbeat':
        for (let t = bc.start + 2 * S; t < end; t += 4 * S) add(t, 2 * S - 2, r);
        break;
      case 'syncopated': {
        const pat = [0, 3, 6, 10, 13];
        const notes = [r, r, oct, fifth, r];
        for (let bar = bc.start; bar < end; bar += 16 * S) {
          pat.forEach((st, k) => { const t = bar + st * S; if (t < end) add(t, 2 * S - 4, notes[k], k === 0 ? velocity : velocity * 0.82); });
        }
        const a = approach();
        if (a !== null && bc.length >= 8 * S) { const t = end - S; removeFrom(out, t, t + S); add(t, S - 2, a, velocity * 0.75); }
        break;
      }
      case 'walking': {
        const scale = opts.tonic !== undefined ? getScale(opts.scaleId ?? 'major').steps.map((x) => pitchClass(opts.tonic! + x)) : null;
        for (let t = bc.start, k = 0; t < end; t += 4 * S, k++) {
          const last = t + 4 * S >= end;
          let m = k % 4 === 0 ? r : k % 4 === 1 ? third : k % 4 === 2 ? fifth : r + 9;
          if (scale && k % 4 === 3) { m = r + 9; while (!scale.includes(pitchClass(m))) m--; }
          if (last) m = approach() ?? (k % 2 ? fifth : r);
          add(t, 4 * S - 6, m, k % 4 === 0 ? velocity : velocity * 0.85);
        }
        break;
      }
      case '808-glide': {
        const inChord = kicks.filter((k) => k >= bc.start && k < end);
        const hits = inChord.length ? inChord : [bc.start, bc.start + 10 * S].filter((t) => t < end);
        if (!hits.includes(bc.start)) hits.unshift(bc.start);
        hits.sort((a, b) => a - b).forEach((t, k) => {
          const nextT = hits[k + 1] ?? end;
          add(t, nextT - t, r, k === 0 ? velocity : velocity * 0.9);
        });
        if (next !== null && next !== r && bc.length >= S) {
          const glideLen = Math.min(2 * S, bc.length);
          add(end - glideLen, glideLen, next, velocity, { slide: true });
        }
        break;
      }
      case 'pedal': {
        const pedalRoot = rootOf(chords[0].chord);
        for (let t = bc.start; t < end; t += 4 * S) add(t, Math.min(4 * S - 6, end - t), pedalRoot, t === bc.start ? velocity : velocity * 0.84);
        break;
      }
      case 'bossa': {
        for (let bar = bc.start; bar < end; bar += 16 * S) {
          if (bar < end) add(bar, Math.min(6 * S - 4, end - bar), r, velocity);
          if (bar + 6 * S < end) add(bar + 6 * S, Math.min(2 * S - 2, end - (bar + 6 * S)), fifth, velocity * 0.78);
          if (bar + 8 * S < end) add(bar + 8 * S, Math.min(6 * S - 4, end - (bar + 8 * S)), fifth, velocity * 0.86);
          if (bar + 14 * S < end) add(bar + 14 * S, Math.min(2 * S - 2, end - (bar + 14 * S)), approach() ?? r, velocity * 0.76);
        }
        break;
      }
      case 'funk': {
        const hits: [number, number, number, number][] = [
          [0, 2, r, velocity],
          [3, 1, r, velocity * 0.55],
          [6, 2, oct, velocity * 0.88],
          [10, 2, fifth, velocity * 0.82],
          [13, 1, r, velocity * 0.6],
          [14, 2, approach() ?? fifth, velocity * 0.84],
        ];
        for (let bar = bc.start; bar < end; bar += 16 * S) {
          for (const [st, len, m, vel] of hits) {
            const t = bar + st * S;
            if (t < end) add(t, Math.min(len * S - 2, end - t), m, vel);
          }
        }
        break;
      }
      case 'melodic': {
        const stepNotes = [r, fifth, third, approach() ?? oct];
        for (let t = bc.start, k = 0; t < end; t += 4 * S, k++) {
          const isLast = t + 4 * S >= end;
          const m = isLast ? (approach() ?? fifth) : stepNotes[k % stepNotes.length];
          add(t, Math.min(4 * S - 6, end - t), m, k === 0 ? velocity : velocity * 0.84);
        }
        break;
      }
      case 'eighths': {
        // Rock/punk pulse: root in 8ths, beats a bit louder, last 8th before a change approaches the next root.
        for (let t = bc.start, k = 0; t < end; t += 2 * S, k++) {
          const last = t + 2 * S >= end;
          add(t, Math.min(2 * S - 3, end - t), last ? (approach() ?? r) : r, k % 2 ? velocity * 0.8 : velocity);
        }
        break;
      }
      case 'tresillo': {
        // 3-3-2 per bar (steps 1, 7, 13): reggaeton, afrobeats, dancehall, moombah, pop.
        for (let bar = bc.start; bar < end; bar += 16 * S) {
          const lastBar = bar + 16 * S >= end;
          const hits: [number, number, number, number][] = [[0, 5, r, velocity], [6, 5, r, velocity * 0.85], [12, 3, lastBar ? (approach() ?? fifth) : fifth, velocity * 0.8]];
          for (const [st, len, m, vel] of hits) {
            const t = bar + st * S;
            if (t < end) add(t, Math.min(len * S - 3, end - t), m, vel);
          }
        }
        break;
      }
      case 'waltz': {
        for (let bar = bc.start; bar < end; bar += barTicks) {
          add(bar, Math.min(4 * S - 4, end - bar), r, velocity);
          if (bar + 4 * S < end) add(bar + 4 * S, Math.min(4 * S - 6, end - (bar + 4 * S)), fifth, velocity * 0.75);
          if (bar + 8 * S < end) add(bar + 8 * S, Math.min(4 * S - 6, end - (bar + 8 * S)), approach() ?? fifth, velocity * 0.78);
        }
        break;
      }
    }
  });
  if (avoidKick && kicks.length && style !== '808-glide') {
    const ks = [...kicks].sort((a, b) => a - b);
    for (const n of out) {
      const k = ks.find((t) => t > n.start && t < n.start + n.length);
      if (k !== undefined) n.length = Math.max(S / 2, k - n.start - 4);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

function removeFrom(list: NoteLike[], from: number, to: number) {
  for (let i = list.length - 1; i >= 0; i--) {
    const n = list[i];
    if (n.start >= from && n.start < to) list.splice(i, 1);
    else if (n.start < from && n.start + n.length > from) n.length = from - n.start;
  }
}

/** Moves notes outside [lo, hi] by octaves into the range; notes that still don't fit are dropped. */
export function foldIntoRange(notes: NoteLike[], lo: number, hi: number): { notes: NoteLike[]; transposed: number; dropped: number } {
  let transposed = 0, dropped = 0;
  const out: NoteLike[] = [];
  for (const n of notes) {
    if (n.midi >= lo && n.midi <= hi) { out.push(n); continue; }
    let m = n.midi;
    while (m > hi) m -= 12;
    while (m < lo) m += 12;
    if (m > hi) { dropped++; continue; }
    transposed++;
    out.push({ ...n, midi: m });
  }
  return { notes: out, transposed, dropped };
}
