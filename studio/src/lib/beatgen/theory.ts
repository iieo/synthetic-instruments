// Small, pure music theory helpers for the beat generator: keys, scales, diatonic chords, voicings.
import type { KeyName, ScaleId } from './types';

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Keys offered in the UI, spelled the way producers usually write them. */
export const KEYS: KeyName[] = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const SCALE_STEPS: Record<ScaleId, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  pentatonicMajor: [0, 2, 4, 7, 9],
  pentatonicMinor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
};

export const SCALES: { id: ScaleId; name: string }[] = [
  { id: 'minor', name: 'Moll' },
  { id: 'major', name: 'Dur' },
  { id: 'dorian', name: 'Dorisch' },
  { id: 'phrygian', name: 'Phrygisch' },
  { id: 'mixolydian', name: 'Mixolydisch' },
  { id: 'lydian', name: 'Lydisch' },
  { id: 'harmonicMinor', name: 'Harmonisch Moll' },
  { id: 'pentatonicMinor', name: 'Moll-Pentatonik' },
  { id: 'pentatonicMajor', name: 'Dur-Pentatonik' },
  { id: 'blues', name: 'Blues' },
];

/** Five- and six-note scales borrow their chords from a seven-note parent scale. */
const PARENT: Partial<Record<ScaleId, ScaleId>> = { pentatonicMajor: 'major', pentatonicMinor: 'minor', blues: 'minor' };
export const harmonyScale = (scale: ScaleId): ScaleId => PARENT[scale] ?? scale;
export const isMinorish = (scale: ScaleId) => SCALE_STEPS[harmonyScale(scale)][2] === 3;

export const pc = (midi: number) => ((midi % 12) + 12) % 12;

/** 'C', 'F#', 'Bb', 'H', 'c#' -> pitch class 0..11. Throws on garbage. */
export function keyToPc(key: KeyName): number {
  const m = /^\s*([A-Ha-h])([#b♯♭]?)\s*$/.exec(key);
  if (!m) throw new Error(`Unbekannte Tonart: ${key}`);
  const base: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };
  const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  return (base[m[1].toLowerCase()] + acc + 12) % 12;
}

/** Spelling for chord names: flats in flat keys. */
export function useFlats(key: KeyName, scale: ScaleId): boolean {
  if (/b|♭/.test(key.slice(1))) return true;
  if (/#|♯/.test(key)) return false;
  const k = keyToPc(key);
  // Natural keys whose signature has flats: F major, D/G/C/F minor …
  return isMinorish(scale) ? [0, 2, 5, 7].includes(k) : k === 5;
}

export const pcName = (p: number, flats: boolean) => (flats ? FLAT : SHARP)[pc(p)];
export const midiName = (midi: number, flats = false) => `${pcName(midi, flats)}${Math.floor(midi / 12) - 1}`;

export const scalePcs = (rootPc: number, scale: ScaleId) => SCALE_STEPS[scale].map((s) => (rootPc + s) % 12);
export const inScale = (midi: number, rootPc: number, scale: ScaleId) => scalePcs(rootPc, scale).includes(pc(midi));

/** All scale notes in [lo, hi], ascending. */
export function scaleNotesIn(rootPc: number, scale: ScaleId, lo: number, hi: number): number[] {
  const set = new Set(scalePcs(rootPc, scale));
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (set.has(pc(m))) out.push(m);
  return out;
}

export interface Chord {
  /** 0-based scale degree in the harmony scale. */
  degree: number;
  rootPc: number;
  /** Pitch classes, root first, stacked in thirds. */
  pcs: number[];
  quality: 'maj' | 'min' | 'dim' | 'aug';
  symbol: string;
  roman: string;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Diatonic chord on `degree` (0 = I) with `size` notes (3 = triad, 4 = seventh, 5 = ninth). */
export function diatonicChord(rootPc: number, scale: ScaleId, degree: number, size: number, flats: boolean): Chord {
  const steps = SCALE_STEPS[harmonyScale(scale)];
  const n = steps.length;
  const d = ((degree % n) + n) % n;
  const tone = (i: number) => (rootPc + steps[(d + i * 2) % n]) % 12;
  const pcs = Array.from({ length: size }, (_, i) => tone(i));
  const iv = (k: number) => pc(pcs[k] - pcs[0]);
  const third = iv(1);
  const fifth = iv(2);
  const quality = third === 4 ? (fifth === 8 ? 'aug' : 'maj') : fifth === 6 ? 'dim' : 'min';
  let suffix = quality === 'maj' ? '' : quality === 'min' ? 'm' : quality === 'dim' ? 'dim' : 'aug';
  if (size >= 4) {
    const sev = iv(3);
    suffix =
      quality === 'maj' ? (sev === 11 ? 'maj7' : '7')
        : quality === 'min' ? (sev === 11 ? 'm(maj7)' : 'm7')
          : quality === 'dim' ? (sev === 9 ? 'dim7' : 'm7b5')
            : (sev === 11 ? 'maj7#5' : 'aug7');
    if (size >= 5) suffix = suffix.replace(/7/, '9');
  }
  const roman = quality === 'maj' || quality === 'aug' ? ROMAN[d] : ROMAN[d].toLowerCase();
  return {
    degree: d, rootPc: pcs[0], pcs, quality,
    symbol: `${pcName(pcs[0], flats)}${suffix}`,
    roman: `${roman}${quality === 'dim' ? '°' : quality === 'aug' ? '+' : ''}`,
  };
}

/** Roman numeral -> 0-based degree ('i', 'bVII', 'VI' …; accidentals and case are ignored). */
export function romanDegree(r: string): number {
  const core = r.replace(/[^ivIV]/g, '').toUpperCase();
  const i = ROMAN.indexOf(core);
  if (i < 0) throw new Error(`Unbekannte Stufe: ${r}`);
  return i;
}

/** Builds a chord from a Roman numeral, supporting borrowed accidentals like `bVII` or `bVI`. */
export function romanChord(keyPc: number, scale: ScaleId, r: string, size = 3, flats = false): Chord {
  const m = /^([b#])([ivIV]+)$/.exec(r.trim());
  if (!m) return diatonicChord(keyPc, scale, romanDegree(r), size, flats);
  const acc = m[1] === 'b' ? -1 : 1;
  const raw = m[2];
  const d = romanDegree(raw);
  const steps = SCALE_STEPS[harmonyScale(scale)];
  const rootPc = pc(keyPc + steps[d % steps.length] + acc);
  const upper = raw === raw.toUpperCase();
  const quality: Chord['quality'] = upper ? 'maj' : 'min';
  const third = upper ? 4 : 3;
  const pcs = [rootPc, pc(rootPc + third), pc(rootPc + 7)];
  if (size >= 4) pcs.push(pc(rootPc + (upper ? 10 : 10)));
  if (size >= 5) pcs.push(pc(rootPc + 14));
  const suffix = size <= 3 ? (upper ? '' : 'm') : (upper ? (size >= 5 ? '9' : '7') : (size >= 5 ? 'm9' : 'm7'));
  return {
    degree: d,
    rootPc,
    pcs,
    quality,
    symbol: `${pcName(rootPc, flats || acc < 0)}${suffix}`,
    roman: `${m[1]}${upper ? ROMAN[d] : ROMAN[d].toLowerCase()}`,
  };
}

/** The octave of `p` nearest to `target`. */
export function nearestOctave(p: number, target: number): number {
  const base = target - pc(target) + pc(p);
  const cands = [base - 12, base, base + 12];
  return cands.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
}

/** Moves a note by octaves into [lo, hi]; if the range is narrower than an octave, clamps. */
export function fitRange(midi: number, lo: number, hi: number): number {
  let m = midi;
  while (m < lo) m += 12;
  while (m > hi) m -= 12;
  return m < lo ? lo : m;
}

/**
 * Close voicing of `pcs` near `center`, inside [lo, hi]. With `prev`, the inversion with the
 * smallest total voice movement wins (rough voice leading).
 */
export function voiceChord(pcs: number[], center: number, lo: number, hi: number, prev?: number[]): number[] {
  const n = pcs.length;
  let best: number[] | null = null;
  let bestCost = Infinity;
  for (let inv = 0; inv < n; inv++) {
    const order = [...pcs.slice(inv), ...pcs.slice(0, inv)];
    for (let oct = -1; oct <= 1; oct++) {
      const notes: number[] = [];
      let m = nearestOctave(order[0], center - 5) + oct * 12;
      notes.push(m);
      for (let k = 1; k < n; k++) {
        m += pc(order[k] - m) || 12;
        notes.push(m);
      }
      if (notes[0] < lo || notes[n - 1] > hi) continue;
      const mid = (notes[0] + notes[n - 1]) / 2;
      let cost = Math.abs(mid - center) * 0.6;
      if (prev && prev.length === n) cost = notes.reduce((s, x, i) => s + Math.abs(x - prev[i]), 0) + Math.abs(mid - center) * 0.25;
      if (cost < bestCost) { bestCost = cost; best = notes; }
    }
  }
  if (best) return best;
  // Range narrower than the chord: fold every tone into the range.
  return pcs.map((p) => fitRange(nearestOctave(p, center), lo, hi)).sort((a, b) => a - b);
}
