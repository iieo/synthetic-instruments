'use client';

import { Maximize2, Minimize2, PanelBottom, X, type LucideIcon } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import IconButton from './IconButton';
import { MIN_H, MIN_W, useWindows } from './windows';

/** Floating window of an undocked editor, inside the work area overlay. */
export default function WindowFrame({ id, title, icon: Icon, children }: { id: string; title: string; icon?: LucideIcon; children: ReactNode }) {
  const w = useWindows((s) => s.windows[id]);
  const { focus, close, dock, setRect, toggleMaximized } = useWindows.getState();
  const frame = useRef<HTMLDivElement>(null);
  if (!w || w.place !== 'float') return null;

  // Pointer capture keeps the drag alive when the pointer leaves the title bar.
  const drag = (e: React.PointerEvent, mode: 'move' | 'resize') => {
    if (e.button !== 0 || w.maximized) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, start = { ...w };
    const parent = frame.current?.parentElement?.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (mode === 'move') {
        const maxX = parent ? parent.width - start.w : Infinity, maxY = parent ? parent.height - start.h : Infinity;
        setRect(id, { x: Math.max(0, Math.min(maxX, start.x + dx)), y: Math.max(0, Math.min(maxY, start.y + dy)) });
      } else {
        const maxW = parent ? parent.width - start.x : Infinity, maxH = parent ? parent.height - start.y : Infinity;
        setRect(id, { w: Math.max(MIN_W, Math.min(maxW, start.w + dx)), h: Math.max(MIN_H, Math.min(maxH, start.h + dy)) });
      }
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  };

  const style = w.maximized ? { left: 0, top: 0, right: 0, bottom: 0, zIndex: w.z } : { left: w.x, top: w.y, width: w.w, height: w.h, zIndex: w.z };
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <div
      ref={frame}
      data-window={id}
      className="pointer-events-auto absolute flex flex-col overflow-hidden rounded-md border border-border bg-card shadow-2xl shadow-black/50"
      style={style}
      onPointerDown={() => focus(id)}
    >
      <div
        className="flex h-8 shrink-0 cursor-grab items-center gap-1.5 border-b border-border bg-secondary pr-0.5 pl-2 active:cursor-grabbing"
        onPointerDown={(e) => drag(e, 'move')}
        onDoubleClick={() => toggleMaximized(id)}
      >
        {Icon && <Icon className="size-3.5 text-muted-foreground" />}
        <span className="flex-1 truncate text-xs font-medium text-foreground">{title}</span>
        <IconButton label="Andocken" size="icon-xs" onPointerDown={stop} onClick={() => dock(id)}>
          <PanelBottom />
        </IconButton>
        <IconButton label={w.maximized ? 'Wiederherstellen' : 'Maximieren'} size="icon-xs" onPointerDown={stop} onClick={() => toggleMaximized(id)}>
          {w.maximized ? <Minimize2 /> : <Maximize2 />}
        </IconButton>
        <IconButton label="Schließen" size="icon-xs" onPointerDown={stop} onClick={() => close(id)} className="hover:bg-destructive/20 hover:text-destructive">
          <X />
        </IconButton>
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto">{children}</div>
      {!w.maximized && (
        <div className="absolute right-0 bottom-0 h-3 w-3 cursor-nwse-resize" onPointerDown={(e) => drag(e, 'resize')} />
      )}
    </div>
  );
}
