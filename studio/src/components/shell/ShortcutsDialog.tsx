'use client';

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Kbd } from '@/components/ui/kbd';
import { ScrollArea } from '@/components/ui/scroll-area';
import { kbdAll, SHORTCUT_GROUPS, SHORTCUTS } from './shortcuts';

export const useShortcutsUi = create<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

const SCOPE_HINT: Record<string, string> = {
  'Piano Roll': 'wenn die Piano Roll den Fokus hat',
  Playlist: 'wenn die Playlist den Fokus hat',
  'Channel Rack': 'wenn das Channel Rack den Fokus hat',
  Mixer: 'wenn der Mixer den Fokus hat',
};

/** Overview of every shortcut from the registry, grouped, with search. Cmd/Ctrl+/ or "?". */
export default function ShortcutsDialog() {
  const open = useShortcutsUi((s) => s.open);
  return (
    <Dialog open={open} onOpenChange={(o) => useShortcutsUi.getState().setOpen(o)}>
      <DialogContent className="flex max-h-[min(680px,88vh)] flex-col gap-3 overflow-hidden sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Tastenkürzel</DialogTitle>
          <DialogDescription className="text-[13px]">
            Editor-Kürzel wirken, wenn der Editor den Fokus hat. In Textfeldern gelten nur Speichern, Kommandozeile und Esc.
          </DialogDescription>
        </DialogHeader>
        {open && <Overview />}
      </DialogContent>
    </Dialog>
  );
}

function Overview() {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const groups = useMemo(() => SHORTCUT_GROUPS.map((group) => ({
    group,
    items: SHORTCUTS.filter((s) => s.group === group).map((s) => ({ s, keys: kbdAll(s.id) })).filter(({ s, keys }) =>
      !q || `${s.label} ${s.group} ${s.note ?? ''} ${keys.join(' ')}`.toLowerCase().includes(q)),
  })).filter((g) => g.items.length), [q]);

  return (
    <>
      <InputGroup className="h-8">
        <InputGroupAddon><Search /></InputGroupAddon>
        <InputGroupInput
          autoFocus placeholder="Kürzel suchen …" value={query} onChange={(e) => setQuery(e.target.value)}
          aria-label="Kürzel suchen" autoComplete="off" spellCheck={false} data-1p-ignore className="text-[13px]"
        />
      </InputGroup>
      <ScrollArea className="min-h-0 flex-1 pr-3">
        <div className="flex flex-col gap-4 pb-1">
          {groups.map(({ group, items }) => (
            <section key={group} aria-label={group}>
              <h3 className="mb-1 text-xs font-semibold">
                {group}
                {SCOPE_HINT[group] && <span className="ml-1.5 font-normal text-muted-foreground">({SCOPE_HINT[group]})</span>}
              </h3>
              <ul className="flex flex-col">
                {items.map(({ s, keys }) => (
                  <li key={s.id} className="flex min-h-7 items-center gap-3 border-b border-border/50 py-1 text-xs last:border-0">
                    <span className="min-w-0 flex-1">
                      {s.label}
                      {s.note && <span className="block text-2xs text-muted-foreground">{s.note}</span>}
                    </span>
                    <span className="flex shrink-0 flex-wrap justify-end gap-1">
                      {keys.map((k) => <Kbd key={k}>{k}</Kbd>)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!groups.length && <p className="py-6 text-center text-xs text-muted-foreground">Kein Kürzel gefunden.</p>}
        </div>
      </ScrollArea>
    </>
  );
}
