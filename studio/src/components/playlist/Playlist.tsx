'use client';

import { ChevronsDownUp, ChevronsUpDown, Eraser, MousePointer2, Pencil, Repeat, VolumeX, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { askAi } from '@/lib/ai/ask';
import type { AiScope } from '@/lib/ai/ui';
import { getEngine } from '@/lib/audio/engine';
import { useTransport } from '@/lib/audio/Transport';
import { GRIDS } from '@/lib/music/grid';
import { useStudio } from '@/lib/store';
import Arrangement from './Arrangement';
import { AiMenuButton, isAiShortcut, openInlineAt, useLastPointer, type AiItem } from '../pianoroll/AiMenu';
import { MoreMenu, TOOLBAR_ROW, onToolbarWheel } from '../pianoroll/Toolbar';
import AutomationMenu from './AutomationMenu';
import Picker from './Picker';
import { clampTrackH, clampZoom, isTypingTarget, usePlaylistView, type PlaylistTool } from './view';

const TOOLS: { id: PlaylistTool; label: string; key: string; title: string; icon: LucideIcon }[] = [
  { id: 'draw', label: 'Zeichnen', key: 'p', title: 'Klick auf leere Fläche malt einen Clip', icon: Pencil },
  { id: 'select', label: 'Auswahl', key: 'e', title: 'Rechteck ziehen wählt Clips aus', icon: MousePointer2 },
  { id: 'mute', label: 'Stumm', key: 't', title: 'Klick schaltet Clips stumm', icon: VolumeX },
  { id: 'delete', label: 'Löschen', key: 'd', title: 'Klick löscht Clips', icon: Eraser },
];

const clipLabel = (n: number) => `${n} ${n === 1 ? 'Clip' : 'Clips'}`;

/** AI actions for the clip selection, or the whole song without one. The first item is what Strg/Cmd+I opens. */
function aiItems(): AiItem[] {
  const ids = [...usePlaylistView.getState().selection];
  if (ids.length) {
    const scope: AiScope = { kind: 'clips', clipIds: ids };
    return [
      { label: 'Mit KI bearbeiten …', shortcut: true, run: (at) => openInlineAt(scope, clipLabel(ids.length), at) },
      {
        label: 'Arrangement fortsetzen',
        run: () => askAi('Setze das Arrangement nach den ausgewählten Clips fort, mit passenden Patterns und einer sinnvollen Steigerung.', scope),
      },
    ];
  }
  const scope: AiScope = { kind: 'project' };
  return [
    { label: 'Mit KI bearbeiten …', shortcut: true, run: (at) => openInlineAt(scope, 'Song', at) },
    {
      label: 'Arrangement aus den Patterns bauen',
      run: () => askAi('Baue aus den vorhandenen Patterns ein vollständiges Arrangement in der Playlist, mit Intro, Aufbau, Höhepunkt und Outro.', scope),
    },
    {
      label: 'Arrangement fortsetzen',
      run: () => askAi('Setze das Arrangement in der Playlist nach dem letzten Clip fort, mit passenden Patterns und einer sinnvollen Steigerung.', scope),
    },
  ];
}

const aiHeader = () => {
  const n = usePlaylistView.getState().selection.size;
  return n ? clipLabel(n) : 'Ganzer Song';
};

function onKeyDown(e: React.KeyboardEvent, pointer: { x: number; y: number } | null) {
  if (isTypingTarget(e.target)) return;
  if (isAiShortcut(e)) {
    e.preventDefault();
    e.stopPropagation();
    aiItems()[0].run(pointer);
    return;
  }
  const st = useStudio.getState();
  const pv = usePlaylistView.getState();
  const mod = e.metaKey || e.ctrlKey;
  const key = e.key.toLowerCase();
  const sel = [...pv.selection];

  if ((key === 'delete' || key === 'backspace') && !mod) {
    if (!sel.length) return;
    e.preventDefault();
    st.removeClips(sel);
    pv.select([]);
  } else if (mod && key === 'b') {
    e.preventDefault();
    if (sel.length) pv.select(st.duplicateClips(sel));
  } else if (mod && key === 'a') {
    e.preventDefault();
    pv.select(st.project.playlist.clips.map((c) => c.id));
  } else if (!mod && !e.altKey && key === 'm') {
    const clips = st.project.playlist.clips.filter((c) => pv.selection.has(c.id));
    if (!clips.length) return;
    e.preventDefault();
    // Mixed selection: mute all; otherwise toggle.
    const mute = clips.some((c) => !c.mute);
    st.updateClips(clips.map((c) => ({ id: c.id, mute })));
  } else if (key === 'escape') {
    pv.select([]);
  } else if (!mod && !e.altKey) {
    const tool = TOOLS.find((t) => t.key === key);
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

  const stepper = (label: string, hint: string, minus: () => void, plus: () => void, icons: [LucideIcon, LucideIcon]) => {
    const [Minus, PlusIcon] = icons;
    return (
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label} <span className="text-2xs">({hint})</span></span>
        <div className="flex items-center gap-0.5">
          <Button variant="outline" size="icon-xs" aria-label={`${label} verringern`} onClick={minus}><Minus /></Button>
          <Button variant="outline" size="icon-xs" aria-label={`${label} erhöhen`} onClick={plus}><PlusIcon /></Button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="@container flex h-full flex-col text-xs outline-none" tabIndex={0} onKeyDown={(e) => onKeyDown(e, pointer.last.current)}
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
                  {t.label}: {t.title} <Kbd className="ml-1 text-2xs">{t.key.toUpperCase()}</Kbd>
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
            {stepper('Zoom', 'Strg+Mausrad', () => zoom(1 / 1.4), () => zoom(1.4), [ZoomOut, ZoomIn])}
            {stepper('Spurhöhe', 'Alt+Mausrad', () => height(-8), () => height(8), [ChevronsDownUp, ChevronsUpDown])}
            <Button
              variant="ghost" size="sm" className="justify-start gap-2 text-xs"
              disabled={!loop}
              title="Auch per Rechtsklick ins Lineal"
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
