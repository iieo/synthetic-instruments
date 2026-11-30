'use client';

import { useRef } from 'react';
import { getEngine } from '@/lib/audio/engine';
import type { FxDefinition } from '@/lib/audio/fx/types';
import type { FxSlot, Id } from '@/lib/model/types';
import { themeColor, useFrame } from '../frame';
import { setParam } from '../ParamEditor';
import { AUTOTUNE_SCALES } from '@/lib/audio/fx/builtin/autotune';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
const BLACK = new Set([1, 3, 6, 8, 10]);
const H = 150;
const HISTORY = 360;
const SPAN = 24; // semitones visible

const hzToMidi = (hz: number, ref = 440) => 69 + 12 * Math.log2(hz / ref);

function scaleClasses(_def: FxDefinition, p: Record<string, number>): Set<number> {
  const key = Math.round(p.key ?? 0);
  const steps = AUTOTUNE_SCALES[Math.round(p.scale ?? 1)] ?? AUTOTUNE_SCALES[1];
  return new Set(steps.map((s) => (s + key) % 12));
}

/** Active notes: n0..n11 = 0 follows the scale, 1 forces on, 2 forces off. */
function activeClasses(def: FxDefinition, p: Record<string, number>): boolean[] {
  const scale = scaleClasses(def, p);
  return Array.from({ length: 12 }, (_, i) => {
    const n = Math.round(p[`n${i}`] ?? 0);
    return n === 1 || (n === 0 && scale.has(i));
  });
}

export default function AutotuneView({ def, slot, trackId }: { def: FxDefinition; slot: FxSlot; trackId: Id }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hist = useRef({ inM: new Float32Array(HISTORY).fill(NaN), outM: new Float32Array(HISTORY).fill(NaN), pos: 0, center: 60 });
  const p = slot.params;
  const active = activeClasses(def, p);
  const ref = p.ref && p.ref > 300 ? p.ref : 440;

  useFrame(() => {
    const h = hist.current;
    const probe = getEngine().mixer.fxInstance(trackId, slot.id)?.probe?.();
    const voiced = !!probe && (probe.voiced ?? 0) > 0 && probe.inHz > 0;
    h.inM[h.pos] = voiced ? hzToMidi(probe!.inHz, ref) : NaN;
    h.outM[h.pos] = voiced && probe!.outHz > 0 ? hzToMidi(probe!.outHz, ref) : NaN;
    h.pos = (h.pos + 1) % HISTORY;
    if (voiced) h.center += (h.inM[(h.pos + HISTORY - 1) % HISTORY] - h.center) * 0.02;

    const cv = canvas.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    const w = cv.clientWidth, dpr = window.devicePixelRatio || 1;
    if (w <= 0) return;
    const pw = Math.round(w * dpr), ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lo = Math.round(h.center) - SPAN / 2;
    const row = H / SPAN;
    const yOf = (m: number) => H - (m - lo + 0.5) * row;
    for (let m = lo; m < lo + SPAN; m++) {
      const pc = ((m % 12) + 12) % 12;
      g.fillStyle = themeColor(BLACK.has(pc) ? '--background' : '--card');
      g.fillRect(0, yOf(m) - row / 2, w, row);
      if (active[pc]) {
        g.fillStyle = themeColor('--chart-3');
        g.globalAlpha = 0.12;
        g.fillRect(0, yOf(m) - row / 2, w, row);
        g.globalAlpha = 1;
      }
      if (pc === 0) {
        g.fillStyle = themeColor('--muted-foreground');
        g.font = '11px ui-monospace, monospace';
        g.fillText(`C${Math.floor(m / 12) - 1}`, 2, yOf(m) + 3);
      }
    }
    if (probe && Number.isFinite(probe.targetMidi) && probe.targetMidi > 0) {
      g.fillStyle = themeColor('--chart-1');
      g.globalAlpha = 0.18;
      g.fillRect(0, yOf(probe.targetMidi) - row / 2, w, row);
      g.globalAlpha = 1;
    }
    const line = (arr: Float32Array, color: string, width: number) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      let pen = false;
      for (let i = 0; i < HISTORY; i++) {
        const v = arr[(h.pos + i) % HISTORY];
        const x = (i / (HISTORY - 1)) * w;
        if (!Number.isFinite(v)) { pen = false; continue; }
        const y = yOf(v);
        if (pen) g.lineTo(x, y); else g.moveTo(x, y);
        pen = true;
      }
      g.stroke();
    };
    line(h.inM, themeColor('--muted-foreground'), 1.5);
    line(h.outM, themeColor('--chart-1'), 2);
  });

  return (
    <div className="flex flex-col gap-1.5">
      <canvas
        ref={canvas}
        className="block w-full rounded-md border"
        style={{ height: H }}
        title="Tonhöhe: grau der Eingang, farbig der korrigierte Ausgang. Hervorgehobene Zeilen sind aktive Noten"
      />
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="inline-block h-0.5 w-4 bg-muted-foreground" /> Eingang
        <span className="inline-block h-0.5 w-4 bg-chart-1" /> Ausgang
      </div>
      <div className="relative flex h-12 select-none" title="Notenschalter. Klick wechselt: Skala, An, Aus">
        {NAMES.map((name, i) => {
          const n = Math.round(p[`n${i}`] ?? 0);
          const black = BLACK.has(i);
          const on = active[i];
          const mark = n === 1 ? 'An' : n === 2 ? 'Aus' : '';
          return (
            <button
              key={name}
              type="button"
              className={`relative flex-1 rounded-b-sm border border-background text-2xs font-semibold ${black ? 'mt-0 h-8 self-start' : 'h-12'} ${
                on ? (black ? 'bg-chart-3/60 text-foreground' : 'bg-chart-3 text-background') : black ? 'bg-background text-muted-foreground' : 'bg-muted-foreground/70 text-background'
              }`}
              title={`${name}: ${n === 0 ? 'folgt der Skala' : n === 1 ? 'immer an' : 'immer aus'}`}
              onClick={() => setParam(trackId, slot.id, `n${i}`, (n + 1) % 3)}
            >
              <span className="absolute inset-x-0 bottom-0.5">{name}</span>
              {mark && <span className={`absolute inset-x-0 top-0.5 text-2xs ${n === 2 ? 'text-destructive' : 'text-primary'}`}>{mark}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
