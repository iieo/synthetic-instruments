'use client';

import type { ReactNode } from 'react';
import { CopyIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu';

function copy(text: string) {
  if (!text) return;
  navigator.clipboard.writeText(text).then(
    () => toast('Nachricht kopiert'),
    () => toast.error('Kopieren hat nicht geklappt'),
  );
}

/** Right-click menu of a chat message: "Kopieren" (the whole message) plus `items` (more ContextMenuItems). */
export default function MessageMenu({ text, items, children }: { text: () => string; items?: ReactNode; children: ReactNode }) {
  return (
    <ContextMenu modal={false}>
      {/* The trigger sets select-none; chat text must stay selectable. */}
      <ContextMenuTrigger asChild>
        <div style={{ userSelect: 'text', WebkitUserSelect: 'text' }}>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-44" onCloseAutoFocus={(e) => e.preventDefault()}>
        <ContextMenuItem className="h-7 text-xs" onSelect={() => copy(text())}>
          <CopyIcon /> Kopieren
        </ContextMenuItem>
        {items}
      </ContextMenuContent>
    </ContextMenu>
  );
}
