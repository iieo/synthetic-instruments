'use client';

import { useState } from 'react';
import { useAiUi } from '@/lib/ai/ui';
import AiPanel from '../ai/AiPanel';

const WIDTH_KEY = 'synth-studio:ai-sidebar-width';
const MIN_W = 320, MAX_W = 640, DEFAULT_W = 380;

const clampW = (w: number) => Math.round(Math.max(MIN_W, Math.min(MAX_W, w)));

function loadWidth(): number {
  try { const v = Number(localStorage.getItem(WIDTH_KEY)); return Number.isFinite(v) && v > 0 ? clampW(v) : DEFAULT_W; } catch { return DEFAULT_W; }
}

/** Docked AI sidebar on the right edge of the workspace. */
export default function AiSidebar() {
  const open = useAiUi((s) => s.sidebarOpen);
  const [width, setWidth] = useState(loadWidth);
  const [dragging, setDragging] = useState(false);
  if (!open) return null;

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const sx = e.clientX, start = width;
    let last = start;
    setDragging(true);
    const move = (ev: PointerEvent) => { last = clampW(start + sx - ev.clientX); setWidth(last); };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
      setDragging(false);
      try { localStorage.setItem(WIDTH_KEY, String(last)); } catch { /* storage blocked */ }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  };

  return (
    <aside data-ai-sidebar className="relative flex shrink-0 border-l border-fl-line bg-fl-panel" style={{ width }}>
      <div
        className={`absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize ${dragging ? 'bg-fl-accent/40' : 'hover:bg-fl-accent/25'}`}
        onPointerDown={startDrag}
        onDoubleClick={() => { setWidth(DEFAULT_W); try { localStorage.setItem(WIDTH_KEY, String(DEFAULT_W)); } catch { /* storage blocked */ } }}
        title="Breite ziehen, Doppelklick setzt zurück"
      />
      <div className="min-w-0 flex-1">
        <AiPanel />
      </div>
    </aside>
  );
}
