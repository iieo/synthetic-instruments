import { KEY_SCALES, type KeyScale, type ProjectKey } from '../model/types';

export const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const KEY_SCALE_NAMES: Record<KeyScale, string> = {
  major: 'Dur', minor: 'Moll', harmonicMinor: 'Harmonisch Moll', melodicMinor: 'Melodisch Moll',
  dorian: 'Dorisch', phrygian: 'Phrygisch', phrygianDominant: 'Phrygisch-Dominant', lydian: 'Lydisch', mixolydian: 'Mixolydisch',
  pentatonicMajor: 'Dur-Pentatonik', pentatonicMinor: 'Moll-Pentatonik', blues: 'Blues', chromatic: 'Chromatisch',
};

export const KEY_SCALE_STEPS: Record<KeyScale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], pentatonicMajor: [0, 2, 4, 7, 9],
  pentatonicMinor: [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10], chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export const keyLabel = (key: ProjectKey | null | undefined): string =>
  key ? `${KEY_NAMES[key.root]} ${KEY_SCALE_NAMES[key.scale]}` : 'keine Tonart';

export const isKeyScale = (s: unknown): s is KeyScale => (KEY_SCALES as readonly unknown[]).includes(s);
