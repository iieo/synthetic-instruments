'use client';

import { Check, ChevronsUpDown, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useStudio } from '@/lib/store';
import { useCurrentPatternId, useSession } from '@/lib/store/session';
import { cn } from '@/lib/utils';
import { addPattern, clonePattern } from '../shell/commands';
import { confirmAction } from '../shell/ConfirmDialog';

async function deletePattern(id: string) {
  const st = useStudio.getState();
  const pat = st.project.patterns.find((p) => p.id === id);
  if (!pat || st.project.patterns.length < 2) return;
  const uses = st.project.playlist.clips.filter((c) => c.kind === 'pattern' && c.patternId === id).length;
  if (uses && !(await confirmAction({
    title: `„${pat.name}“ löschen?`,
    description: `Das Pattern wird in ${uses === 1 ? 'einem Clip' : `${uses} Clips`} der Playlist gespielt. Die Clips verschwinden mit.`,
    confirmLabel: 'Löschen',
    destructive: true,
  }))) return;
  st.removePattern(id);
}

/** The pattern selector of the app (besides the list in the Playlist): choose, add, clone, rename. */
export default function PatternCombobox() {
  const patterns = useStudio((s) => s.project.patterns);
  const patternId = useCurrentPatternId();
  const current = patterns.find((p) => p.id === patternId);
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');

  const close = () => { setOpen(false); setRenaming(false); };
  const startRename = () => { setName(current?.name ?? ''); setRenaming(true); };
  const menuItem = 'h-7 text-xs';
  const commitRename = () => {
    const n = name.trim();
    if (n && current && n !== current.name) useStudio.getState().renamePattern(current.id, n);
    close();
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setRenaming(false); }}>
      <ContextMenu>
        <Tooltip>
          <ContextMenuTrigger asChild>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" role="combobox" aria-expanded={open} aria-label="Aktuelles Pattern" className="w-36 justify-between gap-1 px-2 text-xs font-normal">
                  <span className="truncate">{current?.name ?? 'Pattern'}</span>
                  <ChevronsUpDown className="text-muted-foreground" />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
          </ContextMenuTrigger>
          <TooltipContent side="bottom">Pattern wählen, anlegen, klonen oder umbenennen</TooltipContent>
        </Tooltip>
        <ContextMenuContent className="w-48" onCloseAutoFocus={(e) => e.preventDefault()}>
          <ContextMenuItem className={menuItem} onSelect={() => { startRename(); setOpen(true); }}><Pencil /> Umbenennen …</ContextMenuItem>
          <ContextMenuItem className={menuItem} onSelect={clonePattern}><Copy /> Klonen</ContextMenuItem>
          <ContextMenuItem className={menuItem} onSelect={addPattern}><Plus /> Neues Pattern</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            className={menuItem} variant="destructive" disabled={!current || patterns.length < 2}
            onSelect={() => { if (current) void deletePattern(current.id); }}
          >
            <Trash2 /> Löschen
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <PopoverContent align="start" className="w-60 p-0">
        {renaming ? (
          <form className="flex flex-col gap-2 p-2" onSubmit={(e) => { e.preventDefault(); commitRename(); }}>
            <label htmlFor="pattern-rename" className="text-xs text-muted-foreground">Pattern umbenennen</label>
            <Input
              id="pattern-rename"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              data-1p-ignore
              className="h-7 text-xs"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setRenaming(false); } }}
            />
            <div className="flex justify-end gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(false)}>Abbrechen</Button>
              <Button type="submit" size="sm">Umbenennen</Button>
            </div>
          </form>
        ) : (
          <Command>
            <CommandInput placeholder="Pattern suchen …" className="text-xs" />
            <CommandList className="max-h-64">
              <CommandGroup heading="Patterns">
                {patterns.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={`${p.name} ${p.id}`}
                    onSelect={() => { useSession.getState().setCurrentPattern(p.id); close(); }}
                    className="h-7 text-xs"
                  >
                    <Check className={cn('size-3.5', p.id === patternId ? 'opacity-100' : 'opacity-0')} />
                    <span className="truncate">{p.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup forceMount>
                <CommandItem forceMount value="__new" onSelect={() => { addPattern(); close(); }} className="h-7 text-xs">
                  <Plus /> Neues Pattern
                </CommandItem>
                <CommandItem forceMount value="__clone" onSelect={() => { clonePattern(); close(); }} className="h-7 text-xs">
                  <Copy /> Klonen
                </CommandItem>
                <CommandItem forceMount value="__rename" onSelect={startRename} className="h-7 text-xs">
                  <Pencil /> Umbenennen …
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}
