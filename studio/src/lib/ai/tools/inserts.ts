import { useStudio } from '../../store';

/** Highest insert number the AI may create by naming it. */
export const MAX_INSERTS = 32;

/** Creates missing numbered inserts ("9", "10" …) up to the highest one referenced, so naming the next free insert just works. */
export function ensureInserts(refs: (string | null | undefined)[]): void {
  const want = Math.max(0, ...refs.map((r) => (r && /^\d+$/.test(r.trim()) ? Number(r.trim()) : 0)));
  if (want > MAX_INSERTS) throw new Error(`Höchstens ${MAX_INSERTS} Mixer-Inserts`);
  while (useStudio.getState().project.mixer.tracks.length - 1 < want) useStudio.getState().addMixerTrack();
}
