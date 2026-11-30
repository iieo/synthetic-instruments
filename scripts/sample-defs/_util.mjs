// Helpers shared by the instrument definitions in scripts/sample-defs/.

const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** 'C#4' -> 61 with c4 = 60. `c4` is the MIDI number of the note the library calls C4. */
export function noteToMidi(name, c4 = 60) {
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(name);
  if (!m) return null;
  return PC[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12 + c4;
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const midiName = (m) => `${NAMES[((m % 12) + 12) % 12].replace('#', 's')}${Math.floor(m / 12) - 1}`;

/**
 * Melodic pick() by file name: every file under `dir` whose remaining path matches `re` with the
 * named groups `note` (required), `layer` and `rr` (both default '1').
 */
export function notes(files, dir, re, c4) {
  const out = [];
  for (const f of files) {
    if (!f.startsWith(dir)) continue;
    const m = re.exec(f.slice(dir.length));
    if (!m) continue;
    const midi = noteToMidi(m.groups.note, c4);
    if (midi == null) continue;
    out.push({ path: f, midi, layer: m.groups.layer ?? '1', rr: m.groups.rr ?? '1' });
  }
  return out;
}
