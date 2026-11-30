// Pitch, scales and chords. Pure functions, no project or audio imports.

/** German note names (H instead of B), sharps only. */
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'] as const;

/** 60 -> "C4". */
export const noteName = (midi: number): string => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const pitchClass = (midi: number): number => ((midi % 12) + 12) % 12;
export const isBlackKey = (midi: number): boolean => [1, 3, 6, 8, 10].includes(pitchClass(midi));

/** "C4", "f#3", "Bb2", "H3" -> MIDI number, or null. */
export function parseNote(name: string): number | null {
  const m = /^([A-Ha-h])([#b]?)(-?\d+)$/.exec(name.trim());
  if (!m) return null;
  const base: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };
  const pc = base[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return (Number(m[3]) + 1) * 12 + pc;
}

export interface ScaleDef { id: string; name: string; steps: number[] }

/** Intervals in semitones from the root. */
export const SCALES: ScaleDef[] = [
  { id: 'major', name: 'Dur', steps: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minor', name: 'Moll', steps: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'harmonicMinor', name: 'Harmonisch Moll', steps: [0, 2, 3, 5, 7, 8, 11] },
  { id: 'melodicMinor', name: 'Melodisch Moll', steps: [0, 2, 3, 5, 7, 9, 11] },
  { id: 'dorian', name: 'Dorisch', steps: [0, 2, 3, 5, 7, 9, 10] },
  { id: 'phrygian', name: 'Phrygisch', steps: [0, 1, 3, 5, 7, 8, 10] },
  { id: 'lydian', name: 'Lydisch', steps: [0, 2, 4, 6, 7, 9, 11] },
  { id: 'mixolydian', name: 'Mixolydisch', steps: [0, 2, 4, 5, 7, 9, 10] },
  { id: 'locrian', name: 'Lokrisch', steps: [0, 1, 3, 5, 6, 8, 10] },
  { id: 'majorPentatonic', name: 'Dur-Pentatonik', steps: [0, 2, 4, 7, 9] },
  { id: 'minorPentatonic', name: 'Moll-Pentatonik', steps: [0, 3, 5, 7, 10] },
  { id: 'blues', name: 'Blues', steps: [0, 3, 5, 6, 7, 10] },
  { id: 'phrygianDominant', name: 'Phrygisch-Dominant', steps: [0, 1, 4, 5, 7, 8, 10] },
  { id: 'chromatic', name: 'Chromatisch', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
];

const SCALE_ALIASES: Record<string, string> = {
  pentatonicMajor: 'majorPentatonic',
  pentatonicMinor: 'minorPentatonic',
};

export const getScale = (id: string): ScaleDef => {
  const canonical = SCALE_ALIASES[id] ?? id;
  return SCALES.find((s) => s.id === canonical) ?? SCALES[0];
};

/** Whether `midi` belongs to the scale with root pitch class `root` (0 = C). */
export function inScale(midi: number, root: number, scaleId: string): boolean {
  return getScale(scaleId).steps.includes(pitchClass(midi - root));
}

/** Nearest scale note; ties go down. */
export function snapMidiToScale(midi: number, root: number, scaleId: string): number {
  for (let d = 0; d < 12; d++) {
    if (inScale(midi - d, root, scaleId)) return midi - d;
    if (inScale(midi + d, root, scaleId)) return midi + d;
  }
  return midi;
}

/** Scale notes in [lo, hi]. */
export function scaleNotes(root: number, scaleId: string, lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (inScale(m, root, scaleId)) out.push(m);
  return out;
}

export interface ChordDef { id: string; name: string; intervals: number[] }

export const CHORDS: ChordDef[] = [
  { id: 'maj', name: 'Dur', intervals: [0, 4, 7] },
  { id: 'min', name: 'Moll', intervals: [0, 3, 7] },
  { id: 'dim', name: 'vermindert', intervals: [0, 3, 6] },
  { id: 'aug', name: 'übermäßig', intervals: [0, 4, 8] },
  { id: 'sus2', name: 'sus2', intervals: [0, 2, 7] },
  { id: 'sus4', name: 'sus4', intervals: [0, 5, 7] },
  { id: '5', name: 'Quinte (5)', intervals: [0, 7, 12] },
  { id: '6', name: '6', intervals: [0, 4, 7, 9] },
  { id: 'm6', name: 'm6', intervals: [0, 3, 7, 9] },
  { id: '7', name: '7', intervals: [0, 4, 7, 10] },
  { id: 'maj7', name: 'maj7', intervals: [0, 4, 7, 11] },
  { id: 'm7', name: 'm7', intervals: [0, 3, 7, 10] },
  { id: 'mMaj7', name: 'm(maj7)', intervals: [0, 3, 7, 11] },
  { id: 'm7b5', name: 'm7b5', intervals: [0, 3, 6, 10] },
  { id: 'dim7', name: 'dim7', intervals: [0, 3, 6, 9] },
  { id: '7sus4', name: '7sus4', intervals: [0, 5, 7, 10] },
  { id: 'add9', name: 'add9', intervals: [0, 4, 7, 14] },
  { id: 'madd9', name: 'm(add9)', intervals: [0, 3, 7, 14] },
  { id: '9', name: '9', intervals: [0, 4, 7, 10, 14] },
  { id: 'maj9', name: 'maj9', intervals: [0, 4, 7, 11, 14] },
  { id: 'm9', name: 'm9', intervals: [0, 3, 7, 10, 14] },
  { id: '11', name: '11', intervals: [0, 4, 7, 10, 14, 17] },
  { id: 'm11', name: 'm11', intervals: [0, 3, 7, 10, 14, 17] },
  { id: '13', name: '13', intervals: [0, 4, 7, 10, 14, 21] },
];

export const getChord = (id: string): ChordDef => CHORDS.find((c) => c.id === id) ?? CHORDS[0];

/**
 * Pitches of a chord. `inversion` n moves the n lowest notes up an octave (negative: highest down).
 * `topDown`: the given midi is the highest note instead of the root (FL chord stamp top-down).
 */
export function chordNotes(rootMidi: number, chordId: string, inversion = 0, topDown = false): number[] {
  let notes = getChord(chordId).intervals.map((i) => rootMidi + i);
  for (let k = 0; k < Math.abs(inversion); k++) {
    if (inversion > 0) { const n = notes.shift()!; notes.push(n + 12); }
    else { const n = notes.pop()!; notes.unshift(n - 12); }
  }
  if (topDown) {
    const shift = rootMidi - notes[notes.length - 1];
    notes = notes.map((n) => n + shift);
  }
  return notes;
}

/**
 * Chord built from scale degrees (diatonic triad, seventh ...). `degree` is 0-based (0 = I),
 * `size` notes stacked in thirds. Returns MIDI pitches starting in `octave` (4 = C4 octave).
 */
export function diatonicChord(root: number, scaleId: string, degree: number, size = 3, octave = 4): number[] {
  const steps = getScale(scaleId).steps;
  const n = steps.length;
  const base = (octave + 1) * 12 + root;
  return Array.from({ length: size }, (_, i) => {
    const d = degree + i * 2;
    return base + steps[((d % n) + n) % n] + 12 * Math.floor(d / n);
  });
}

/** Chord name for a set of pitches ("Am7"), or null if no template matches. */
export function detectChord(midis: number[]): string | null {
  const pcs = [...new Set(midis.map(pitchClass))];
  if (pcs.length < 2) return null;
  const lowest = pitchClass(Math.min(...midis));
  const candidates = [lowest, ...pcs.filter((p) => p !== lowest)];
  for (const root of candidates) {
    const set = new Set(pcs.map((p) => pitchClass(p - root)));
    for (const c of CHORDS) {
      const want = new Set(c.intervals.map(pitchClass));
      if (want.size === set.size && [...want].every((x) => set.has(x))) {
        const suffix = c.id === 'maj' ? '' : c.id === 'min' ? 'm' : c.id;
        return `${NOTE_NAMES[root]}${suffix}${root !== lowest ? `/${NOTE_NAMES[lowest]}` : ''}`;
      }
    }
  }
  return null;
}
