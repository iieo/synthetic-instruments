'use client';

import { ChevronDown, ChevronUp, Ellipsis, PanelBottom, PictureInPicture2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { PanelImperativeHandle } from 'react-resizable-panels';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import IconButton from './IconButton';
import { panelById, PANELS } from './panels';
import WindowFrame from './WindowFrame';
import { DOCK_TABS, MAIN_TABS, useWindows, type DockTab, type MainTab } from './windows';

/** Height of the dock header; the collapsed dock shows only this bar. */
const DOCK_BAR = 32;

/**
 * Work area: main tabs on top, collapsible dock below (vertical resizable group), floating
 * (undocked) windows in an overlay above both.
 */
export default function Workspace() {
  const dockOpen = useWindows((s) => s.dockOpen);
  const dockRef = useRef<PanelImperativeHandle | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const initial = useRef({ open: useWindows.getState().dockOpen, size: useWindows.getState().dockSize });

  // Floating windows stay inside the work area when the app window, the sidebars or the dock change size.
  useEffect(() => {
    const el = overlay.current;
    if (!el) return;
    const measure = () => useWindows.getState().setBounds({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const p = dockRef.current;
    if (!p) return;
    if (dockOpen && p.isCollapsed()) p.resize(`${useWindows.getState().dockSize}%`);
    else if (!dockOpen && !p.isCollapsed()) p.collapse();
  }, [dockOpen]);

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <ResizablePanelGroup
        orientation="vertical"
        className="min-h-0 flex-1"
        onLayoutChanged={(layout, meta) => {
          if (meta.isUserInteraction && dockRef.current && !dockRef.current.isCollapsed() && layout.dock) useWindows.getState().setDockSize(layout.dock);
        }}
      >
        <ResizablePanel id="main" minSize={120}>
          <MainArea />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel
          id="dock"
          panelRef={dockRef}
          collapsible
          collapsedSize={DOCK_BAR}
          minSize={140}
          defaultSize={initial.current.open ? `${initial.current.size}%` : DOCK_BAR}
          onResize={(size, _id, prev) => {
            if (!prev) return;
            const open = size.inPixels > DOCK_BAR + 1;
            if (open !== useWindows.getState().dockOpen) useWindows.getState().setDockOpen(open);
          }}
        >
          <DockArea />
        </ResizablePanel>
      </ResizablePanelGroup>
      <div ref={overlay} className="pointer-events-none absolute inset-0 isolate z-10">
        {PANELS.filter((p) => p.id !== 'beatgen').map((p) => (
          <WindowFrame key={p.id} id={p.id} title={p.title} icon={p.icon}>
            <p.component />
          </WindowFrame>
        ))}
      </div>
    </div>
  );
}

function MainArea() {
  const mainTab = useWindows((s) => s.mainTab);
  const floating = useWindows((s) => s.floating);
  return (
    <section
      aria-label="Arbeitsbereich"
      className="flex h-full min-h-0 flex-col bg-background"
      onPointerDownCapture={() => useWindows.getState().focus(mainTab)}
    >
      <Tabs value={mainTab} onValueChange={(v) => useWindows.getState().showMain(v as MainTab)} className="flex h-full min-h-0 flex-col gap-0">
        <PaneBar>
          <TabsList variant="line" className="h-8 gap-0 px-1">
            {MAIN_TABS.map((id) => <PaneTab key={id} id={id} floating={floating.includes(id)} />)}
          </TabsList>
          <div className="ml-auto flex items-center gap-0.5">
            <PaneMenu id={mainTab} where="main" />
          </div>
        </PaneBar>
        {MAIN_TABS.map((id) => (
          <TabsContent key={id} value={id} className="relative min-h-0 flex-1">
            <EditorSlot id={id} slot="main" />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}

function DockArea() {
  const dockTab = useWindows((s) => s.dockTab);
  const dockOpen = useWindows((s) => s.dockOpen);
  const floating = useWindows((s) => s.floating);
  return (
    <section
      aria-label="Dock"
      className="flex h-full min-h-0 flex-col bg-background"
      onPointerDownCapture={() => { if (dockOpen) useWindows.getState().focus(dockTab); }}
    >
      <Tabs value={dockTab} onValueChange={(v) => useWindows.getState().showDock(v as DockTab)} className="flex h-full min-h-0 flex-col gap-0">
        <PaneBar className={cn(!dockOpen && 'border-b-0')} onDoubleClick={(e) => { if (e.target === e.currentTarget) useWindows.getState().setDockOpen(!dockOpen); }}>
          <TabsList variant="line" className={cn('h-8 gap-0 px-1', !dockOpen && '[&_[data-slot=tabs-trigger]]:after:opacity-0!')}>
            {DOCK_TABS.map((id) => (
              <PaneTab key={id} id={id} floating={floating.includes(id)} onClick={() => useWindows.getState().showDock(id)} />
            ))}
          </TabsList>
          <div className="ml-auto flex items-center gap-0.5">
            {dockOpen && <PaneMenu id={dockTab} where="dock" />}
            <IconButton label={dockOpen ? 'Dock einklappen' : 'Dock ausklappen'} side="top" onClick={() => useWindows.getState().setDockOpen(!dockOpen)}>
              {dockOpen ? <ChevronDown /> : <ChevronUp />}
            </IconButton>
          </div>
        </PaneBar>
        {dockOpen && DOCK_TABS.map((id) => (
          <TabsContent key={id} value={id} className="relative min-h-0 flex-1">
            <EditorSlot id={id} slot="dock" />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}

function PaneBar({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex h-8 shrink-0 items-center gap-1 border-b border-border bg-card pr-1', className)} {...props} />;
}

function PaneTab({ id, floating, onClick }: { id: string; floating: boolean; onClick?: () => void }) {
  const p = panelById(id)!;
  const Icon = p.icon;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <TabsTrigger value={id} onClick={onClick} className="h-7 flex-none gap-1.5 px-2.5 text-xs after:bottom-[-3px]! after:bg-primary! data-[state=active]:text-foreground" data-pane-tab={id}>
          <Icon className="size-3.5" />
          {p.title}
          {floating && <PictureInPicture2 className="size-3 text-muted-foreground" aria-label="abgedockt" />}
        </TabsTrigger>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {floating ? `${p.title} (abgedockt)` : p.title}
        {p.shortcut && <Kbd>{p.shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

function PaneMenu({ id, where }: { id: string; where: 'main' | 'dock' }) {
  const floating = useWindows((s) => s.floating.includes(id));
  const dockOpen = useWindows((s) => s.dockOpen);
  const title = panelById(id)?.title ?? id;
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Optionen für ${title}`}>
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">Optionen</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="min-w-48">
        {floating ? (
          <DropdownMenuItem className="text-xs" onSelect={() => useWindows.getState().dock(id)}>
            <PanelBottom /> {title} andocken
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem className="text-xs" onSelect={() => useWindows.getState().undock(id)}>
            <PictureInPicture2 /> {title} abdocken
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {where === 'main' ? (
          <DropdownMenuItem className="text-xs" onSelect={() => useWindows.getState().setDockOpen(!dockOpen)}>
            <PanelBottom /> {dockOpen ? 'Dock einklappen' : 'Dock ausklappen'}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem className="text-xs" onSelect={() => useWindows.getState().setDockOpen(false)}>
            <ChevronDown /> Dock einklappen
            {id === 'mixer' && <DropdownMenuShortcut>F9</DropdownMenuShortcut>}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Renders the editor where it lives; an undocked editor leaves a short note with "Andocken". */
function EditorSlot({ id, slot }: { id: string; slot: 'main' | 'dock' }) {
  const place = useWindows((s) => s.windows[id]?.place);
  const p = panelById(id);
  if (!p) return null;
  if (place === 'float') {
    const Icon = p.icon;
    return (
      <div className="grid h-full place-items-center p-4">
        <div className="flex max-w-xs flex-col items-center gap-2 text-center text-xs text-muted-foreground">
          <Icon className="size-6 opacity-60" />
          <p>{p.title} ist abgedockt und liegt als eigenes Fenster über der Arbeitsfläche.</p>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={() => useWindows.getState().dock(id)}>
              <PanelBottom /> Andocken
            </Button>
            <Button size="sm" variant="ghost" onClick={() => useWindows.getState().focus(id)}>Fenster zeigen</Button>
          </div>
        </div>
      </div>
    );
  }
  if (place !== slot) return null;
  return (
    <div className="absolute inset-0 overflow-auto" data-editor={id}>
      <p.component />
    </div>
  );
}
