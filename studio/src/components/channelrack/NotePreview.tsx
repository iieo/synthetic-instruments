'use client';

import { memo } from 'react';
import { TICKS_PER_STEP, type Note, type Step } from '@/lib/model/types';
import { noteName } from '@/lib/music/theory';
import { STEP_GAP, STEP_PITCH } from './layout';
import { noteSteps } from './StepGraph';

const H = 24;
const PAD = 3;

/**
 * FL-style mini piano roll in a Channel Rack row: the channel's notes in this pattern, pitch mapped to
 * height, in the channel color. One SVG per row, recomputed only when the notes change (immer keeps refs).
 */
const NotePreview = memo(function NotePreview({ notes, steps, stepCount, color, name, onOpen }: {
  notes: Note[]; steps: Step[] | undefined; stepCount: number; color: string; name: string; onOpen: () => void;
}) {
  const total = noteSteps(notes, stepCount);
  const width = total * STEP_PITCH - STEP_GAP;
  let lo = 127, hi = 0;
  for (const n of notes) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); }
  // At least an octave of height, so a few close notes do not fill the row as bars.
  const span = Math.max(12, hi - lo + 1);
  const top = hi + Math.floor((span - (hi - lo + 1)) / 2);
  const rowH = (H - 2 * PAD) / span;
  const px = (ticks: number) => (ticks / TICKS_PER_STEP) * STEP_PITCH;
  const activeSteps = steps ? steps.slice(0, stepCount).flatMap((s, i) => (s.on ? [i] : [])) : [];

  return (
    <button
      type="button"
      className="relative h-6 shrink-0 overflow-hidden rounded-sm border border-black/40 bg-accent/60 transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      style={{ width }}
      aria-label={`${notes.length} Noten von ${name}, ${noteName(lo)} bis ${noteName(hi)}. Klick öffnet die Piano Roll`}
      title={`${notes.length} ${notes.length === 1 ? 'Note' : 'Noten'} (${noteName(lo)} bis ${noteName(hi)}). Klick öffnet die Piano Roll.`}
      onClick={onOpen}
    >
      <svg width={width} height={H} className="pointer-events-none absolute -top-px -left-px block" aria-hidden>
        {Array.from({ length: Math.ceil(total / 4) }, (_, b) => b % 2 === 1 && (
          <rect key={b} x={b * 4 * STEP_PITCH - STEP_GAP / 2} y={0} width={4 * STEP_PITCH} height={H} className="fill-chart-5/15" />
        ))}
        {Array.from({ length: Math.floor((total - 1) / 16) }, (_, b) => (
          <rect key={`bar${b}`} x={(b + 1) * 16 * STEP_PITCH - STEP_GAP / 2 - 0.5} y={0} width={1} height={H} className="fill-foreground/20" />
        ))}
        {notes.map((n) => (
          <rect
            key={n.id}
            x={px(n.start)} y={PAD + (top - n.midi) * rowH - Math.max(0, 3 - rowH) / 2}
            width={Math.max(2, px(n.length) - 1)} height={Math.max(3, rowH)}
            rx={1} fill={color} opacity={n.mute ? 0.3 : 0.55 + 0.45 * n.velocity}
          />
        ))}
        {activeSteps.map((i) => (
          <rect key={`s${i}`} x={i * STEP_PITCH + 2} y={H - 3} width={STEP_PITCH - STEP_GAP - 4} height={2} className="fill-primary" />
        ))}
      </svg>
      {/* Playhead, moved by usePlayHighlight in ChannelRack without a React render. */}
      <div data-note-head aria-hidden className="pointer-events-none absolute inset-y-0 -left-px w-px bg-primary" style={{ display: 'none' }} />
    </button>
  );
});

export default NotePreview;
