'use client';

import { useState } from 'react';
import { Check, Copy, FileAudio, Grid3x3, Paintbrush, Palette, Pencil, Piano, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuSub, ContextMenuSubContent,
  ContextMenuSubTrigger, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useStudio } from '@/lib/store';
import { useCurrentPatternId, useSession } from '@/lib/store/session';
import { PALETTE } from '@/lib/model/defaults';
import { cn } from '@/lib/utils';
import { confirmAction } from '../shell/ConfirmDialog';
import { openPattern, patternUses } from './edit';
import { AUDIO_DRAG_TYPE, PATTERN_DRAG_TYPE, usePlaylistView } from './view';

const row = 'mx-1 flex h-7 cursor-pointer items-center gap-2 rounded-md px-1.5 text-xs';

/** Pattern and audio list on the left (FL "Picker"): click selects, drag places a clip. */
export default function Picker() {
  const patterns = useStudio((s) => s.project.patterns);
  const assets = useStudio((s) => s.project.audioAssets);
  const currentId = useCurrentPatternId();
  const brush = usePlaylistView((s) => s.brush);
  const [editing, setEditing] = useState<string | null>(null);

  const choosePattern = (id: string) => {
    useSession.getState().setCurrentPattern(id);
    usePlaylistView.getState().set({ brush: { kind: 'pattern', patternId: id } });
  };
  const addPattern = () => choosePattern(useStudio.getState().addPattern());
  const clonePattern = (id: string) => {
    const copy = useStudio.getState().clonePattern(id);
    if (copy) choosePattern(copy);
  };
  const removePattern = async (id: string) => {
    const st = useStudio.getState();
    if (st.project.patterns.length <= 1) return;
    const uses = patternUses(id);
    const name = st.project.patterns.find((p) => p.id === id)?.name ?? '';
    if (uses && !(await confirmAction({
      title: `Pattern „${name}“ löschen?`,
      description: `${uses} ${uses === 1 ? 'Clip spielt' : 'Clips spielen'} es in der Playlist und ${uses === 1 ? 'wird' : 'werden'} mit gelöscht.`,
      confirmLabel: 'Löschen',
      destructive: true,
    }))) return;
    const fresh = useStudio.getState();
    if (fresh.project.patterns.length <= 1 || !fresh.project.patterns.some((p) => p.id === id)) return;
    const next = fresh.project.patterns.find((p) => p.id !== id)!.id;
    fresh.removePattern(id);
    if (id === currentId) choosePattern(next);
  };
  const assetList = Object.values(assets);

  return (
    <div className="flex w-44 shrink-0 flex-col border-r bg-card @max-[560px]:w-32">
      <div className="flex h-8 shrink-0 items-center gap-1 border-b px-2">
        <span className="flex-1 text-xs font-medium text-muted-foreground">Patterns</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-xs" aria-label="Neues Pattern" onClick={addPattern}><Plus /></Button>
          </TooltipTrigger>
          <TooltipContent className="text-xs">Neues Pattern</TooltipContent>
        </Tooltip>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-px py-1">
          {patterns.map((p) => {
            const active = p.id === currentId;
            const painting = brush?.kind === 'pattern' && brush.patternId === p.id;
            return (
              <ContextMenu key={p.id}>
                <ContextMenuTrigger asChild>
                  <div
                    draggable={editing !== p.id}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(PATTERN_DRAG_TYPE, p.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => choosePattern(p.id)}
                    onDoubleClick={() => setEditing(p.id)}
                    className={cn(row, active ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground')}
                    title="Klick wählt, Doppelklick benennt um, in die Playlist ziehen. Rechtsklick: Menü"
                  >
                    <span className={cn('size-2.5 shrink-0 rounded-full', painting && 'ring-2 ring-ring ring-offset-1 ring-offset-card')} style={{ background: p.color }} />
                    {editing === p.id ? (
                      <Input
                        autoFocus
                        defaultValue={p.name}
                        autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                        className="h-6 min-w-0 flex-1 px-1 text-xs md:text-xs"
                        onClick={(e) => e.stopPropagation()}
                        onBlur={(e) => {
                          const name = e.target.value.trim();
                          if (name && name !== p.name) useStudio.getState().renamePattern(p.id, name);
                          setEditing(null);
                        }}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') e.currentTarget.blur();
                          if (e.key === 'Escape') { e.currentTarget.value = p.name; e.currentTarget.blur(); }
                        }}
                      />
                    ) : (
                      <span className="truncate">{p.name}</span>
                    )}
                    {painting && editing !== p.id && <Paintbrush className="ml-auto size-3 shrink-0 text-muted-foreground" />}
                  </div>
                </ContextMenuTrigger>
                <ContextMenuContent className="min-w-44">
                  <ContextMenuItem className="h-7 text-xs" onSelect={() => setEditing(p.id)}><Pencil /> Umbenennen</ContextMenuItem>
                  <ContextMenuItem className="h-7 text-xs" onSelect={() => clonePattern(p.id)}><Copy /> Klonen</ContextMenuItem>
                  <ContextMenuSub>
                    <ContextMenuSubTrigger className="h-7 text-xs"><Palette /> Farbe</ContextMenuSubTrigger>
                    <ContextMenuSubContent className="grid grid-cols-5 gap-1 p-1.5">
                      {PALETTE.map((c) => (
                        <ContextMenuItem
                          key={c} aria-label={`Farbe ${c}`} className="grid size-6 place-items-center p-0" style={{ background: c }}
                          onSelect={() => useStudio.getState().updatePattern(p.id, { color: c })}
                        >
                          {c === p.color && <Check className="size-3.5 text-black" />}
                        </ContextMenuItem>
                      ))}
                    </ContextMenuSubContent>
                  </ContextMenuSub>
                  <ContextMenuSeparator />
                  <ContextMenuItem className="h-7 text-xs" onSelect={() => openPattern(p.id, 'pianoRoll')}><Piano /> In Piano Roll öffnen</ContextMenuItem>
                  <ContextMenuItem className="h-7 text-xs" onSelect={() => openPattern(p.id, 'channelRack')}><Grid3x3 /> Im Channel Rack öffnen</ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    variant="destructive"
                    className="h-7 text-xs"
                    disabled={patterns.length <= 1}
                    onSelect={() => removePattern(p.id)}
                  >
                    <Trash2 /> Löschen
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            );
          })}

          <Button variant="ghost" size="sm" className="mx-1 h-7 justify-start gap-2 px-1.5 text-xs text-muted-foreground" onClick={addPattern}>
            <Plus /> Neues Pattern
          </Button>

          {assetList.length > 0 && (
            <>
              <div className="mx-2 mt-2 border-t pt-2 pb-1 text-xs font-medium text-muted-foreground">Audio</div>
              {assetList.map((a) => {
                const painting = brush?.kind === 'audio' && brush.assetId === a.id;
                return (
                  <div
                    key={a.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(AUDIO_DRAG_TYPE, a.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => usePlaylistView.getState().set({ brush: { kind: 'audio', assetId: a.id } })}
                    className={cn(row, painting ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground')}
                    title={`${(a.frames / a.sampleRate).toFixed(1)} s, in die Playlist ziehen`}
                  >
                    <FileAudio className="size-3.5 shrink-0 text-chart-2" />
                    <span className="truncate">{a.name}</span>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
