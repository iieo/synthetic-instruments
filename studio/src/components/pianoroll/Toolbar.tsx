'use client';

import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Shared toolbar layout of the editors: one line, never wraps, scrolls sideways without a visible bar as the last resort. */
export const TOOLBAR_ROW =
  'flex shrink-0 items-center gap-1 whitespace-nowrap overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

/** Lets the mouse wheel scroll an overflowing toolbar sideways. */
export function onToolbarWheel(e: React.WheelEvent<HTMLElement>) {
  const el = e.currentTarget;
  if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY;
}

/** Viewport-clamped position for a popover below `anchor`. */
export function usePopoverPosition(anchor: React.RefObject<HTMLElement | null>, open: boolean, width: number) {
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !anchor.current) { setPos(null); return; }
    const r = anchor.current.getBoundingClientRect();
    const left = Math.max(4, Math.min(r.left, window.innerWidth - width - 4));
    const top = r.bottom + 2;
    setPos({ left, top, maxHeight: Math.max(120, window.innerHeight - top - 6) });
  }, [open, anchor, width]);
  return pos;
}

/** Closes on a pointerdown outside `refs` and on Escape. */
export function useDismiss(open: boolean, refs: React.RefObject<HTMLElement | null>[], onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!refs.some((r) => r.current?.contains(t))) onClose();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key); };
  }, [open, refs, onClose]);
}

/** Ellipsis button with a popover for rarely used toolbar controls. */
export function MoreMenu({ children, className, title = 'Weitere Einstellungen', width = 240 }: {
  children: ReactNode; className?: string; title?: string; width?: number;
}) {
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" className={cn('shrink-0', className)} aria-label={title}>
              <Ellipsis />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{title}</TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end"
        className="max-h-(--radix-popover-content-available-height) gap-2 overflow-y-auto p-2 text-xs whitespace-nowrap"
        style={{ width }}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
