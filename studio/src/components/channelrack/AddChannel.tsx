'use client';

import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { addInstrumentChannel } from '@/lib/engine/instrumentChannel';
import { useManifest } from '@/lib/engine/useManifest';
import { useSession } from '@/lib/store/session';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** "+ Channel": searchable instrument list (same data as the browser). `open`/`onOpenChange` make it controllable from outside. */
export default function AddChannel({ open: openProp, onOpenChange }: { open?: boolean; onOpenChange?: (open: boolean) => void } = {}) {
  const { manifest, error } = useManifest();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (o: boolean) => { setOpenState(o); onOpenChange?.(o); };

  const groups = useMemo(() => {
    if (!manifest) return [];
    const list = manifest.instruments.filter((i) => i.available);
    const cats = [...new Set([...manifest.categories, ...list.map((i) => i.category)])];
    return cats.map((c) => ({ category: c, items: list.filter((i) => i.category === c) })).filter((g) => g.items.length);
  }, [manifest]);

  const add = (instrumentId: string, pad?: string) => {
    setOpen(false);
    addInstrumentChannel({ instrumentId, pad })
      .then((id) => useSession.getState().selectChannel(id))
      .catch((e) => toast.error('Channel konnte nicht angelegt werden', { description: String(e?.message ?? e) }));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="shrink-0 text-xs" aria-label="Channel hinzufügen">
              <Plus /> <span className="@max-[520px]:hidden">Channel</span>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Instrument suchen und als Channel anlegen. Ziehen aus dem Browser geht weiterhin.</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-72 p-0">
        <Command>
          <CommandInput placeholder="Instrument suchen …" className="text-xs" onKeyDown={(e) => e.stopPropagation()} />
          <CommandList className="max-h-80">
            <CommandEmpty className="py-4 text-xs text-muted-foreground">
              {error ? 'Instrumente konnten nicht geladen werden.' : manifest ? 'Kein Instrument gefunden.' : 'Lade Instrumente …'}
            </CommandEmpty>
            {groups.map(({ category, items }) => (
              <CommandGroup key={category} heading={category}>
                {items.map((inst) => [
                  <CommandItem
                    key={inst.id} value={`${inst.name} ${inst.id} ${category}`} className="text-xs"
                    onSelect={() => add(inst.id)} title={inst.description}
                  >
                    <span className="min-w-0 flex-1 truncate">{inst.name}</span>
                    {inst.pads?.length ? <span className="text-2xs text-muted-foreground">{inst.pads.length} Pads</span> : null}
                  </CommandItem>,
                  ...(inst.pads ?? []).map((pad) => (
                    <CommandItem
                      key={`${inst.id}:${pad.id}`} value={`${inst.name} ${pad.label} ${inst.id}:${pad.id}`}
                      className="pl-6 text-xs text-muted-foreground" onSelect={() => add(inst.id, pad.id)}
                    >
                      {pad.label}
                    </CommandItem>
                  )),
                ])}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
