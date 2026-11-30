'use client';

import { useRef, useState } from 'react';
import { Piano } from 'lucide-react';
import { getInstrument, isPadInstrument, rangeFor, resolveOptions } from '@/lib/engine/manifest';
import { TICKS_PER_STEP, type Channel, type Note, type Step } from '@/lib/model/types';
import { noteName } from '@/lib/music/theory';
import { useStudio } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { STEP_PITCH } from './layout';
import { openInPianoRoll } from './nav';

export type GraphParam = 'velocity' | 'pan' | 'midi' | 'fine';

export const GRAPH_PARAMS: { id: GraphParam; label: string }[] = [
  { id: 'velocity', label: 'Velocity' },
  { id: 'pan', label: 'Pan' },
  { id: 'midi', label: 'Tonhöhe' },
  { id: 'fine', label: 'Fein' },
];

const HEIGHT = 72;
const GRAPH_LABEL = Object.fromEntries(GRAPH_PARAMS.map((g) => [g.id, g.label])) as Record<GraphParam, string>;

interface Spec { min: number; max: number; def: number; center: boolean; fmt: (v: number) => string; step: number }

function specFor(param: GraphParam, ch: Channel): Spec {
  switch (param) {
    case 'velocity': return { min: 0, max: 1, def: 0.8, center: false, step: 0.01, fmt: (v) => `${Math.round(v * 100)} %` };
    case 'pan': return { min: -1, max: 1, def: 0, center: true, step: 0.01, fmt: (v) => (v === 0 ? 'Mitte' : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? 'L' : 'R'}`) };
    case 'fine': return { min: -100, max: 100, def: 0, center: true, step: 1, fmt: (v) => `${v > 0 ? '+' : ''}${Math.round(v)} Cent` };
    case 'midi': {
      const inst = getInstrument(ch.instrumentId);
      const [lo, hi] = inst ? rangeFor(inst, resolveOptions(inst, ch.pad, ch.options)) : [36, 84];
      return { min: lo, max: hi, def: ch.rootMidi, center: false, step: 1, fmt: (v) => noteName(Math.round(v)) };
    }
  }
}

const octaveLines = (spec: Spec) => {
  const out: number[] = [];
  for (let m = Math.ceil(spec.min / 12) * 12; m <= spec.max; m += 12) if (m > spec.min) out.push(m);
  return out;
};

const valueOf = (s: Step, param: GraphParam, spec: Spec): number => {
  const v = param === 'velocity' ? s.velocity : param === 'pan' ? s.pan : param === 'midi' ? s.midi : s.fine;
  return v ?? spec.def;
};

/** FL graph editor: one bar per step for velocity, pan, pitch or fine pitch. Drag paints, Alt resets. */
export default function StepGraph({ channel: ch, patternId, steps, param, offsetLeft }: {
  channel: Channel; patternId: string; steps: Step[]; param: GraphParam; offsetLeft: number;
}) {
  const spec = specFor(param, ch);
  const [draft, setDraft] = useState<Step[] | null>(null);
  const draftRef = useRef<Step[] | null>(null);
  const [hover, setHover] = useState<{ i: number; v: number } | null>(null);
  const last = useRef<{ i: number; v: number } | null>(null);
  const shown = draft ?? steps;
  const pads = !!getInstrument(ch.instrumentId) && isPadInstrument(getInstrument(ch.instrumentId)!);

  const at = (e: React.PointerEvent) => {
    if (!steps.length) return null;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (r.height <= 0) return null;
    const i = Math.max(0, Math.min(steps.length - 1, Math.floor((e.clientX - r.left) / STEP_PITCH)));
    const y = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    let v = spec.min + y * (spec.max - spec.min);
    v = Math.round(v / spec.step) * spec.step;
    if (e.altKey) v = spec.def;
    return { i, v };
  };

  const write = (arr: Step[], i: number, v: number) => {
    const s = { ...arr[i] };
    if (param === 'velocity') s.velocity = v;
    else if (param === 'pan') s.pan = v === 0 ? undefined : v;
    else if (param === 'midi') s.midi = v === ch.rootMidi ? undefined : v;
    else s.fine = v === 0 ? undefined : v;
    arr[i] = s;
  };

  const paint = (e: React.PointerEvent, arr: Step[]) => {
    const p = at(e);
    if (!p) return;
    const prev = last.current;
    // Fill the steps skipped between two pointer events.
    if (prev && prev.i !== p.i) {
      const dir = Math.sign(p.i - prev.i);
      for (let i = prev.i + dir; i !== p.i; i += dir) {
        const t = (i - prev.i) / (p.i - prev.i);
        write(arr, i, Math.round((prev.v + (p.v - prev.v) * t) / spec.step) * spec.step);
      }
    }
    write(arr, p.i, p.v);
    last.current = p;
    setHover(p);
  };

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !steps.length) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    last.current = null;
    const arr = steps.map((s) => ({ ...s }));
    paint(e, arr);
    draftRef.current = arr;
    setDraft([...arr]);
  };
  const move = (e: React.PointerEvent) => {
    const arr = draftRef.current;
    if (!arr) { setHover(at(e)); return; }
    paint(e, arr);
    setDraft([...arr]);
  };
  const up = () => {
    const arr = draftRef.current;
    draftRef.current = null;
    if (arr) useStudio.getState().setSteps(patternId, ch.id, arr);
    setDraft(null);
    last.current = null;
  };
  const cancel = () => {
    draftRef.current = null;
    setDraft(null);
    last.current = null;
  };

  if (param === 'midi' && pads) {
    return <div className="py-2 text-xs text-muted-foreground" style={{ marginLeft: offsetLeft }}>Pad-Instrumente haben keine Tonhöhe pro Step.</div>;
  }

  const norm = (v: number) => (v - spec.min) / (spec.max - spec.min || 1);
  const zero = spec.center ? norm(0) : 0;
  const hoveredStep = hover ? shown[hover.i] : undefined;

  return (
    <div className="mb-1 flex flex-col-reverse items-start gap-0.5" style={{ marginLeft: offsetLeft }}>
      <div
        className="relative cursor-crosshair rounded-sm bg-black/30"
        style={{ width: steps.length * STEP_PITCH, height: HEIGHT }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onPointerLeave={() => { if (!draft) setHover(null); }}
      >
        {spec.center && <div className="absolute inset-x-0 h-px bg-border" style={{ bottom: zero * HEIGHT }} />}
        {param === 'midi' && octaveLines(spec).map((m) => (
          <div key={m} className="pointer-events-none absolute inset-x-0 h-px bg-border/60" style={{ bottom: norm(m) * HEIGHT }}>
            <span className="absolute right-0.5 -translate-y-full text-[8px] leading-none text-muted-foreground/70">{noteName(m)}</span>
          </div>
        ))}
        {shown.map((s, i) => {
          const v = valueOf(s, param, spec);
          const n = norm(v);
          const lo = Math.min(n, zero), hi = Math.max(n, zero);
          return (
            <div key={i}>
              <div
                className={`absolute rounded-[1px] ${s.on ? 'bg-primary' : 'bg-muted-foreground/40'}`}
                style={{
                  left: i * STEP_PITCH + 2, width: STEP_PITCH - 7,
                  bottom: lo * HEIGHT, height: Math.max(2, (hi - lo) * HEIGHT),
                }}
              />
              {param === 'midi' && s.on && (
                <span
                  className="pointer-events-none absolute text-center font-mono text-[8px] leading-none text-foreground"
                  style={{ left: i * STEP_PITCH - 1, width: STEP_PITCH - 1, bottom: Math.min(hi * HEIGHT + 1, HEIGHT - 8) }}
                >
                  {noteName(Math.round(v))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="h-4 text-[11px] whitespace-nowrap text-muted-foreground">
        {hover && hoveredStep
          ? <>Step {hover.i + 1}: <span className="text-foreground">{spec.fmt(valueOf(hoveredStep, param, spec))}</span></>
          : param === 'midi'
            ? <>{GRAPH_LABEL[param]} der Steps von „{ch.name}“. Höher ziehen spielt den Step höher, Alt: Grundton {noteName(ch.rootMidi)}</>
            : <>{GRAPH_LABEL[param]} der Steps von „{ch.name}“. Ziehen malt, Alt setzt zurück.</>}
      </div>
    </div>
  );
}

type NoteParam = Exclude<GraphParam, 'midi'>;

const noteValue = (n: Note, param: NoteParam): number =>
  param === 'velocity' ? n.velocity : param === 'pan' ? n.pan ?? 0 : n.fine ?? 0;

/** Steps the notes of a channel span, at least the pattern's step count. */
export const noteSteps = (notes: readonly Note[], stepCount: number) =>
  notes.reduce((m, n) => Math.max(m, Math.ceil((n.start + n.length) / TICKS_PER_STEP)), stepCount);

/**
 * Graph editor for a channel that plays piano roll notes: one bar per note at its start. Dragging sets the
 * value of every note that starts in the step under the pointer; chords move together. Alt resets.
 */
export function NoteGraph({ channel: ch, patternId, notes, stepCount, param, offsetLeft }: {
  channel: Channel; patternId: string; notes: Note[]; stepCount: number; param: GraphParam; offsetLeft: number;
}) {
  const spec = specFor(param, ch);
  const [draft, setDraft] = useState<Map<string, number> | null>(null);
  const draftRef = useRef<Map<string, number> | null>(null);
  const [hover, setHover] = useState<{ i: number; v: number } | null>(null);
  const last = useRef<{ i: number; v: number } | null>(null);
  const steps = noteSteps(notes, stepCount);

  if (param === 'midi') {
    return (
      <div className="mb-1 flex items-center gap-2 py-1 text-xs text-muted-foreground" style={{ marginLeft: offsetLeft }}>
        <span>„{ch.name}“ spielt Noten. Ihre Tonhöhe änderst du in der Piano Roll.</span>
        <Button variant="outline" size="xs" onClick={() => openInPianoRoll(ch.id)}><Piano data-icon="inline-start" />Im Piano Roll bearbeiten</Button>
      </div>
    );
  }
  const p: NoteParam = param;
  const col = (n: Note) => Math.floor(n.start / TICKS_PER_STEP);
  const valueAt = (n: Note) => draft?.get(n.id) ?? noteValue(n, p);

  const at = (e: React.PointerEvent) => {
    if (steps <= 0) return null;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (r.height <= 0) return null;
    const i = Math.max(0, Math.min(steps - 1, Math.floor((e.clientX - r.left) / STEP_PITCH)));
    const y = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    let v = Math.round((spec.min + y * (spec.max - spec.min)) / spec.step) * spec.step;
    if (e.altKey) v = spec.def;
    return { i, v };
  };
  const writeCol = (map: Map<string, number>, i: number, v: number) => {
    for (const n of notes) if (col(n) === i) map.set(n.id, v);
  };
  const paint = (e: React.PointerEvent, map: Map<string, number>) => {
    const q = at(e);
    if (!q) return;
    const prev = last.current;
    if (prev && prev.i !== q.i) {
      const dir = Math.sign(q.i - prev.i);
      for (let i = prev.i + dir; i !== q.i; i += dir) {
        const t = (i - prev.i) / (q.i - prev.i);
        writeCol(map, i, Math.round((prev.v + (q.v - prev.v) * t) / spec.step) * spec.step);
      }
    }
    writeCol(map, q.i, q.v);
    last.current = q;
    setHover(q);
  };
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || steps <= 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    last.current = null;
    const map = new Map<string, number>();
    paint(e, map);
    draftRef.current = map;
    setDraft(new Map(map));
  };
  const move = (e: React.PointerEvent) => {
    const map = draftRef.current;
    if (!map) { setHover(at(e)); return; }
    paint(e, map);
    setDraft(new Map(map));
  };
  const up = () => {
    const map = draftRef.current;
    draftRef.current = null;
    if (map?.size) {
      useStudio.getState().updateNotes(patternId, ch.id, [...map].map(([id, v]) => (
        p === 'velocity' ? { id, velocity: v } : p === 'pan' ? { id, pan: v } : { id, fine: v === 0 ? undefined : v }
      )));
    }
    setDraft(null);
    last.current = null;
  };
  const cancel = () => {
    draftRef.current = null;
    setDraft(null);
    last.current = null;
  };

  const norm = (v: number) => (v - spec.min) / (spec.max - spec.min || 1);
  const zero = spec.center ? norm(0) : 0;
  const hovered = hover ? notes.filter((n) => col(n) === hover.i) : [];

  return (
    <div className="mb-1 flex flex-col-reverse items-start gap-0.5" style={{ marginLeft: offsetLeft }}>
      <div
        className="relative cursor-crosshair rounded-sm bg-black/30"
        style={{ width: steps * STEP_PITCH, height: HEIGHT }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onPointerLeave={() => { if (!draft) setHover(null); }}
      >
        {spec.center && <div className="absolute inset-x-0 h-px bg-border" style={{ bottom: zero * HEIGHT }} />}
        {Array.from({ length: Math.ceil(steps / 4) }, (_, b) => b % 2 === 1 && (
          <div key={b} className="pointer-events-none absolute inset-y-0 bg-white/[0.03]" style={{ left: b * 4 * STEP_PITCH, width: 4 * STEP_PITCH }} />
        ))}
        {notes.map((n) => {
          const nv = norm(valueAt(n));
          const lo = Math.min(nv, zero), hi = Math.max(nv, zero);
          const x = (n.start / TICKS_PER_STEP) * STEP_PITCH;
          return (
            <div key={n.id} className="pointer-events-none absolute" style={{ left: x, bottom: lo * HEIGHT, height: Math.max(2, (hi - lo) * HEIGHT), width: 3 }}>
              <div className="absolute inset-0 rounded-[1px]" style={{ background: ch.color, opacity: n.mute ? 0.35 : 0.9 }} />
              <div
                className="absolute -left-[2px] size-[7px] rounded-full border border-black/50"
                style={{ background: ch.color, [nv >= zero ? 'top' : 'bottom']: -3 }}
              />
            </div>
          );
        })}
      </div>
      <div className="h-4 text-[11px] whitespace-nowrap text-muted-foreground">
        {hover && hovered.length
          ? <>Step {hover.i + 1}, {hovered.length === 1 ? '1 Note' : `${hovered.length} Noten`}: <span className="text-foreground">{spec.fmt(valueAt(hovered[0]))}</span></>
          : <>{GRAPH_LABEL[param]} der {notes.length} Noten von „{ch.name}“, ein Balken pro Note. Ziehen ändert die Noten am Step, Alt setzt zurück.</>}
      </div>
    </div>
  );
}
