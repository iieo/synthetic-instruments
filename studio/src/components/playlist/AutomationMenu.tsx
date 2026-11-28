'use client';

import { useMemo, useState } from 'react';
import { Activity, AudioLines, Gauge, SlidersVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useTransport } from '@/lib/audio/Transport';
import { ticksPerBar } from '@/lib/model/time';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';
import { listTargets, type ParamInfo } from './automationTargets';
import { usePlaylistView } from './view';

/** Places a 4-bar automation clip for `info` at the playhead, starting at the current value. */
export function createAutomationClip(info: ParamInfo) {
  const st = useStudio.getState();
  const { project } = st;
  const bar = ticksPerBar(project.timeSig);
  const start = Math.floor(Math.max(0, useTransport.getState().position) / bar) * bar;
  const length = bar * 4;
  const view = usePlaylistView.getState();
  let trackId = project.playlist.tracks.find((t) => t.id === view.selTrackId)?.id;
  trackId ??= project.playlist.tracks.find((t) =>
    !project.playlist.clips.some((c) => c.trackId === t.id && c.start < start + length && c.start + c.length > start))?.id;
  trackId ??= st.addPlaylistTrack();
  const { clipId } = st.addAutomationClip({ target: info.path, trackId, start, length, name: info.label, value: info.value });
  view.set({ selTrackId: trackId, selection: new Set([clipId]) });
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

/** Searchable target list for a new automation clip. `compact` shows only the icon. */
export default function AutomationMenu({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const project = useStudio((s) => (open ? s.project : null));
  const groups = useMemo(() => (project ? listTargets(project) : []), [project]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size={compact ? 'icon-sm' : 'sm'}
              className={cn('shrink-0 gap-1 text-xs', className)}
              aria-label="Automation-Clip anlegen"
            >
              <Activity />
              {!compact && 'Automation'}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent className="text-xs">Automation-Clip am Abspielkopf anlegen</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" className="w-80 p-0" onCloseAutoFocus={(e) => e.preventDefault()}>
        <Command>
          <CommandInput placeholder="Ziel suchen, z. B. Master Lautstärke" className="text-xs" />
          <CommandList className="max-h-80">
            <CommandEmpty className="py-4 text-xs text-muted-foreground">Kein Ziel gefunden.</CommandEmpty>
            {groups.map((g) => {
              const Icon = g.title.startsWith('Mixer') ? SlidersVertical : AudioLines;
              return (
                <CommandGroup key={g.title} heading={g.title}>
                  {g.items.map((i) => (
                    <CommandItem
                      key={i.path}
                      value={`${g.title} ${i.label} ${i.path}`}
                      className="h-7 text-xs"
                      onSelect={() => { createAutomationClip(i); setOpen(false); }}
                    >
                      {i.path === 'project/bpm' ? <Gauge /> : <Icon />}
                      <span className="min-w-0 flex-1 truncate">{i.label}</span>
                      <span className="shrink-0 font-mono text-2xs text-muted-foreground tabular-nums">{fmt(i.min)} bis {fmt(i.max)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
