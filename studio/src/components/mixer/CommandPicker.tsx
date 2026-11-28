'use client';

import { useState, type ReactNode } from 'react';
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface PickerItem {
  value: string;
  label: string;
  /** Extra search words. */
  keywords?: string[];
  icon?: ReactNode;
  hint?: ReactNode;
}

export interface PickerGroup {
  heading?: string;
  items: PickerItem[];
}

/** Popover with a searchable, grouped command list. `trigger` must be a single element that forwards refs. */
export function CommandPicker({ trigger, groups, onPick, placeholder = 'Suchen …', empty = 'Nichts gefunden.', align = 'end', width = 260 }: {
  trigger: ReactNode;
  groups: PickerGroup[];
  onPick: (value: string) => void;
  placeholder?: string;
  empty?: string;
  align?: 'start' | 'center' | 'end';
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align={align} className="p-0" style={{ width }} onCloseAutoFocus={(e) => e.preventDefault()}>
        <Command>
          <CommandInput placeholder={placeholder} className="text-xs" />
          <CommandList className="max-h-72">
            <CommandEmpty className="py-4 text-xs text-muted-foreground">{empty}</CommandEmpty>
            {groups.filter((g) => g.items.length).map((g, i) => (
              <CommandGroup key={g.heading ?? i} heading={g.heading}>
                {g.items.map((it) => (
                  <CommandItem
                    key={it.value}
                    value={`${it.label} ${it.value}`}
                    keywords={[...(it.keywords ?? []), ...(g.heading ? [g.heading] : [])]}
                    className="h-7 text-xs"
                    onSelect={() => { setOpen(false); onPick(it.value); }}
                  >
                    {it.icon}
                    <span className="min-w-0 flex-1 truncate">{it.label}</span>
                    {it.hint && <span className="ml-2 shrink-0 text-2xs text-muted-foreground">{it.hint}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
