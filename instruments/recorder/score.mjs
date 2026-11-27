import { SR, mixInto } from '../../lib/audio.mjs';

// Adds a melodic line to `dst`, used by the demos. notes: [midi | null (rest), beats, velocity,
// options] in sequence, starting at beat `at`. Options go straight to render (preset, bend,
// vibrato, ...), except `stacc` (short note). articulation 'legato' slurs from the note before,
// which then lasts until this one starts plus 30 ms. Returns the beat after the last note.
export function playLine(dst, render, notes, { bpm, at = 0, start = 0.3, seed = 1, ...common }) {
  const beat = 60 / bpm;
  let b = at;
  notes.forEach(([midi, beats, velocity = 0.7, opts = {}], k) => {
    if (midi != null) {
      const next = notes[k + 1];
      const slur = next && next[0] != null && next[3] && next[3].articulation === 'legato';
      const legato = opts.articulation === 'legato';
      const { stacc, ...args } = opts;
      const duration = slur ? beats * beat + 0.03 : beats * beat * (stacc ? 0.45 : 0.9);
      const y = render({ midi, velocity, duration, seed: seed + k, articulation: 'tongue', ...common, ...args });
      mixInto(dst, y, Math.round((start + b * beat - (legato ? 0.03 : 0)) * SR));
    }
    b += beats;
  });
  return b;
}
