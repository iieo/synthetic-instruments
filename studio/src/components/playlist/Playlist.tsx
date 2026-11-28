'use client';

import { useEffect } from 'react';
import { ChevronsDownUp, ChevronsUpDown, Eraser, MousePointer2, Pencil, Repeat, VolumeX, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { getEngine } from '@/lib/audio/engine';
import { useTransport } from '@/lib/audio/Transport';
import { GRIDS } from '@/lib/music/grid';
import Arrangement from './Arrangement';
import { AiMenuButton, isAiShortcut, useLastPointer } from '../pianoroll/AiMenu';
import { MoreMenu, TOOLBAR_ROW, onToolbarWheel } from '../pianoroll/Toolbar';
import { kbd, matches, registerEditorZoom } from '../shell/shortcuts';
import { aiHeader, aiItems } from './ai';
import AutomationMenu from './AutomationMenu';
import {
  barTicks, copySelection, cutSelection, deleteSelection, duplicateSelection, gridStep, moveTracks, paste, selectAll,
  shiftSelection, toggleMute,
} from './edit';
import Picker from './Picker';
import { ZOOM_DEFAULT, clampTrackH, clampZoom, isTypingTarget, usePlaylistView, type PlaylistTool } from './view';

const TOOLS: { id: PlaylistTool; label: string; title: string; icon: LucideIcon }[] = [
  { id: 'draw', label: 'Zeichnen', title: 'Klick auf leere Fläche malt einen Clip', icon: Pencil },
  { id: 'select', label: 'Auswahl', title: 'Rechteck ziehen wählt Clips aus', icon: MousePointer2 },
  { id: 'mute', label: 'Stumm', title: 'Klick schaltet Clips stumm', icon: VolumeX },
  { id: 'delete', label: 'Löschen', title: 'Klick löscht Clips', icon: Eraser },
];

const arrowDir = (e: React.KeyboardEvent) => (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);

function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>, pointer: { x: number; y: number } | null) {
  // Keys from portalled menus and dialogs bubble here through React; only the editor's own DOM counts.
  if (isTypingTarget(e.target) || !e.currentTarget.contains(e.target as Node)) return;
  if (isAiShortcut(e)) {
    e.preventDefault();
    e.stopPropagation();
    aiItems()[0].run(pointer);
    return;
  }
  const pv = usePlaylistView.getState();
  const take = (done: boolean) => { if (done) e.preventDefault(); };

  if (matches(e, 'pl:delete')) take(deleteSelection());
  else if (matches(e, 'pl:duplicate')) { e.preventDefault(); duplicateSelection(); }
  else if (matches(e, 'pl:selectAll')) { e.preventDefault(); selectAll(); }
  else if (matches(e, 'pl:copy')) take(copySelection());
  else if (matches(e, 'pl:cut')) take(cutSelection());
  else if (matches(e, 'pl:paste')) { e.preventDefault(); paste(); }
  else if (matches(e, 'pl:deselect')) pv.select([]);
  else if (matches(e, 'pl:mute')) take(toggleMute());
  else if (matches(e, 'pl:shift')) take(shiftSelection(arrowDir(e) * gridStep()));
  else if (matches(e, 'pl:shiftBar')) take(shiftSelection(arrowDir(e) * barTicks()));
  else if (matches(e, 'pl:track')) { e.preventDefault(); moveTracks(arrowDir(e)); }
  else {
    const tool = TOOLS.find((t) => matches(e, `pl:tool:${t.id}`));
    if (tool) { e.preventDefault(); pv.set({ tool: tool.id }); }
  }
}

export default function Playlist() {
  const tool = usePlaylistView((s) => s.tool);
  const snapId = usePlaylistView((s) => s.snapId);
  const mode = useTransport((s) => s.mode);
  const loop = useTransport((s) => s.loop);
  const { set } = usePlaylistView.getState();
  const zoom = (f: number) => set({ pxPerQuarter: clampZoom(usePlaylistView.getState().pxPerQuarter * f) });
  const height = (d: number) => set({ trackH: clampTrackH(usePlaylistView.getState().trackH + d) });
  const pointer = useLastPointer();

  useEffect(() => registerEditorZoom('playlist', (dir) => {
    const pv = usePlaylistView.getState();
    pv.set({ pxPerQuarter: dir === 0 ? ZOOM_DEFAULT : clampZoom(pv.pxPerQuarter * (dir > 0 ? 1.4 : 1 / 1.4)) });
  }), []);

  const stepper = (label: string, hint: string, minus: () => void, plus: () => void, icons: [LucideIcon, LucideIcon], keys?: [string, string]) => {
    const [Minus, PlusIcon] = icons;
    return (
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label} <span className="text-2xs">({hint})</span></span>
        <div className="flex items-center gap-0.5">
          <Button variant="outline" size="icon-xs" aria-label={`${label} verringern`} title={keys?.[0]} onClick={minus}><Minus /></Button>
          <Button variant="outline" size="icon-xs" aria-label={`${label} erhöhen`} title={keys?.[1]} onClick={plus}><PlusIcon /></Button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="@container flex h-full flex-col text-xs outline-none" tabIndex={0} data-editor="playlist"
      onKeyDown={(e) => onKeyDown(e, pointer.last.current)}
      onPointerMove={pointer.onPointerMove} onPointerLeave={pointer.onPointerLeave}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b px-2 whitespace-nowrap">
        <div className={`${TOOLBAR_ROW} min-w-0 flex-1 gap-2`} onWheel={onToolbarWheel}>
          <ToggleGroup
            type="single" size="sm" variant="outline"
            value={tool}
            onValueChange={(v) => { if (v) set({ tool: v as PlaylistTool }); }}
            aria-label="Werkzeug"
          >
            {TOOLS.map((t) => (
              <Tooltip key={t.id}>
                <TooltipTrigger asChild>
                  <ToggleGroupItem value={t.id} aria-label={t.label} className="w-7 px-0">
                    <t.icon />
                  </ToggleGroupItem>
                </TooltipTrigger>
                <TooltipContent className="text-xs">
                  {t.label}: {t.title} <Kbd className="ml-1 text-2xs">{kbd(`pl:tool:${t.id}`)}</Kbd>
                </TooltipContent>
              </Tooltip>
            ))}
          </ToggleGroup>

          <Tooltip>
            <TooltipTrigger asChild>
              <div className="shrink-0">
                <Select value={snapId} onValueChange={(v) => set({ snapId: v })}>
                  <SelectTrigger size="sm" className="h-7 w-24 text-xs" aria-label="Raster">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GRIDS.map((g) => <SelectItem key={g.id} value={g.id} className="text-xs">{g.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </TooltipTrigger>
            <TooltipContent className="text-xs">Raster</TooltipContent>
          </Tooltip>

          <AutomationMenu className="@max-[620px]:hidden" />
          <AutomationMenu compact className="@min-[620px]:hidden" />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <AiMenuButton items={aiItems} header={aiHeader} />
          <MoreMenu title="Zoom, Spurhöhe, Loop" width={232}>
            {stepper(
              'Zoom', `${kbd('view:zoomIn')} / ${kbd('view:zoomOut')}`, () => zoom(1 / 1.4), () => zoom(1.4), [ZoomOut, ZoomIn],
              [`Verkleinern ${kbd('view:zoomOut')}, Standard ${kbd('view:zoomReset')}`, `Vergrößern ${kbd('view:zoomIn')}, auch Strg+Mausrad`],
            )}
            {stepper('Spurhöhe', 'Alt+Mausrad', () => height(-8), () => height(8), [ChevronsDownUp, ChevronsUpDown])}
            <Button
              variant="ghost" size="sm" className="justify-start gap-2 text-xs"
              disabled={!loop}
              title="Auch im Menü per Rechtsklick ins Lineal"
              onClick={() => getEngine().transport.setLoop(null)}
            >
              <Repeat /> {loop ? 'Loop aufheben' : 'Kein Loop gesetzt'}
            </Button>
          </MoreMenu>
          {mode !== 'song' && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="outline" className="text-2xs text-muted-foreground @max-[640px]:hidden">Pattern-Modus</Badge>
              </TooltipTrigger>
              <TooltipContent className="text-xs">Pattern-Modus: die Playlist ist nicht zu hören. „Song“ schaltet sie hörbar.</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant={mode === 'song' ? 'default' : 'outline'}
                className={cn('h-7 text-xs', mode !== 'song' && 'border-primary text-primary')}
                aria-pressed={mode === 'song'}
                onClick={() => { if (mode !== 'song') getEngine().transport.setMode('song'); }}
              >
                Song
              </Button>
            </TooltipTrigger>
            <TooltipContent className="text-xs">
              {mode === 'song' ? 'Song-Modus ist aktiv' : 'Pattern-Modus: die Playlist ist nicht zu hören. Klick wechselt in den Song-Modus'}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <Picker />
        <Arrangement />
      </div>
    </div>
  );
}
