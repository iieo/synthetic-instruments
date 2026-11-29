'use client';

import { useRef, useState } from 'react';
import { getInstrument, isPadInstrument, rangeFor, resolveOptions } from '@/lib/engine/manifest';
import type { Channel, Step } from '@/lib/model/types';
import { noteName } from '@/lib/music/theory';
import { useStudio } from '@/lib/store';
import { STEP_PITCH } from './layout';

export type GraphParam = 'velocity' | 'pan' | 'midi' | 'fine';

export const GRAPH_PARAMS: { id: GraphParam; label: string }[] = [
  { id: 'velocity', label: 'Velocity' },
  { id: 'pan', label: 'Pan' },
  { id: 'midi', label: 'Tonhöhe' },
  { id: 'fine', label: 'Fein' },
];

const HEIGHT = 72;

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
  const [hover, setHover] = useState<{ i: number; v: number } | null>(null);
  const last = useRef<{ i: number; v: number } | null>(null);
  const shown = draft ?? steps;
  const pads = !!getInstrument(ch.instrumentId) && isPadInstrument(getInstrument(ch.instrumentId)!);

  const at = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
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
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    last.current = null;
    const arr = steps.map((s) => ({ ...s }));
    paint(e, arr);
    setDraft(arr);
  };
  const move = (e: React.PointerEvent) => {
    if (!draft) { setHover(at(e)); return; }
    const arr = [...draft];
    paint(e, arr);
    setDraft(arr);
  };
  const up = () => {
    if (draft) useStudio.getState().setSteps(patternId, ch.id, draft);
    setDraft(null);
    last.current = null;
  };

  if (param === 'midi' && pads) {
    return <div className="py-2 text-xs text-muted-foreground" style={{ marginLeft: offsetLeft }}>Pad-Instrumente haben keine Tonhöhe pro Step.</div>;
  }

  const norm = (v: number) => (v - spec.min) / (spec.max - spec.min);
  const zero = spec.center ? norm(0) : 0;

  return (
    <div className="mb-1 flex items-end gap-2" style={{ marginLeft: offsetLeft }}>
      <div
        className="relative cursor-crosshair rounded-sm bg-black/30"
        style={{ width: steps.length * STEP_PITCH, height: HEIGHT }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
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
      <div className="w-32 pb-1 text-[11px] text-muted-foreground">
        {hover
          ? <>Step {hover.i + 1}<br /><span className="text-foreground">{spec.fmt(valueOf(shown[hover.i], param, spec))}</span></>
          : param === 'midi'
            ? <>Höher ziehen spielt den Step höher. Alt: Grundton {noteName(ch.rootMidi)}</>
            : 'Alt setzt zurück'}
      </div>
    </div>
  );
}
