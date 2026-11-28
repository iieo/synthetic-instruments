'use client';

import { useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAiUi, type AiScope } from '@/lib/ai/ui';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Shared AI entry points of the editors (Piano Roll, Channel Rack, Mixer, Playlist). */

/** @deprecated The AI symbol is the lucide `Sparkles` icon now. */
export const SPARK = '✦';

export const aiKeyHint = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘I' : 'Strg+I';

export const isAiShortcut = (e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }) =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'i';

export interface Point { x: number; y: number }

/** Opens the inline prompt at `at`, or in the middle of the window. */
export function openInlineAt(scope: AiScope, label: string | undefined, at?: Point | null) {
  const x = at?.x ?? window.innerWidth / 2;
  const y = at?.y ?? window.innerHeight / 2;
  useAiUi.getState().openInline({ scope, x, y, label });
}

/** Remembers the last pointer position inside an editor (viewport coordinates). */
export function useLastPointer() {
  const last = useRef<Point | null>(null);
  const onPointerMove = (e: React.PointerEvent) => { last.current = { x: e.clientX, y: e.clientY }; };
  const onPointerLeave = () => { last.current = null; };
  return { last, onPointerMove, onPointerLeave };
}

export interface AiItem {
  label: string;
  /** `at`: where to open an inline prompt; null means the middle of the window. */
  run: (at: Point | null) => void;
  /** Shows the shortcut hint (the item the shortcut opens). */
  shortcut?: boolean;
  title?: string;
}

/** Menu entries: scope actions first, the shortcut item last as "Eigene Anweisung …". */
function AiMenuItems({ header, items, at }: { header?: string; items: AiItem[]; at: () => Point | null }) {
  const plain = items.filter((it) => !it.shortcut);
  const own = items.find((it) => it.shortcut);
  const hint = aiKeyHint();
  return (
    <>
      {header && <DropdownMenuLabel className="max-w-64 truncate text-2xs">{header}</DropdownMenuLabel>}
      {plain.map((it) => (
        <DropdownMenuItem key={it.label} className="h-7 text-xs" title={it.title} onSelect={() => it.run(at())}>
          <Sparkles className="text-primary" />
          <span className="min-w-0 flex-1 truncate">{it.label}</span>
        </DropdownMenuItem>
      ))}
      {own && (
        <>
          {plain.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem className="text-xs" title={own.title ?? own.label} onSelect={() => own.run(at())}>
            <Sparkles className="text-primary" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>Eigene Anweisung …</span>
              {own.label.replace(/\s*…$/, '') !== 'Eigene Anweisung' && (
                <span className="truncate text-2xs text-muted-foreground">{own.label}</span>
              )}
            </span>
            <Kbd className="ml-2 text-2xs">{hint}</Kbd>
          </DropdownMenuItem>
        </>
      )}
      {!items.length && <DropdownMenuItem disabled className="text-xs">Keine KI-Aktion verfügbar</DropdownMenuItem>}
    </>
  );
}

/** Context menu with AI actions at a fixed viewport position (anchored to an invisible trigger at x/y). */
export function AiMenu({ x, y, header, items, onClose }: {
  x: number; y: number; header?: string; items: AiItem[]; onClose: () => void;
  /** Kept for compatibility; Radix handles outside clicks itself. */
  anchor?: React.RefObject<HTMLElement | null>;
}) {
  return (
    <DropdownMenu open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: x, top: y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start" sideOffset={2} className="w-auto min-w-56 max-w-72"
        onCloseAutoFocus={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <AiMenuItems header={header} items={items} at={() => ({ x, y })} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Toolbar button "KI" that opens the AI menu below itself. `items` is evaluated when the menu opens. */
export function AiMenuButton({ items, header, className, title }: {
  items: () => AiItem[]; header?: () => string | undefined; className?: string; title?: string;
}) {
  const [menu, setMenu] = useState<{ items: AiItem[]; header?: string } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const at = (): Point | null => {
    const r = ref.current?.getBoundingClientRect();
    return r ? { x: r.left, y: r.bottom + 2 } : null;
  };
  return (
    <DropdownMenu
      open={!!menu}
      onOpenChange={(o) => setMenu(o ? { items: items(), header: header?.() } : null)}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              ref={ref} variant="outline" size="sm" className={cn('shrink-0 text-xs', className)}
              aria-label="KI-Aktionen"
            >
              <Sparkles className="text-primary" />
              KI
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>
          {title ?? 'Die KI auf die Auswahl ansetzen'} <Kbd>{aiKeyHint()}</Kbd>
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto min-w-56 max-w-72" onCloseAutoFocus={(e) => e.preventDefault()}>
        {menu && <AiMenuItems header={menu.header} items={menu.items} at={at} />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
