// Piano roll clipboard, shared by all piano roll instances. Starts are relative to the first copied note.
import type { NoteLike } from '@/lib/music';

let clip: NoteLike[] = [];

export function copyToClipboard(notes: NoteLike[]) {
  if (!notes.length) return;
  const first = Math.min(...notes.map((n) => n.start));
  clip = notes.map((n) => {
    const { id: _id, ...rest } = n;
    return { ...rest, start: n.start - first };
  });
}

export const clipboardNotes = (): NoteLike[] => clip;
