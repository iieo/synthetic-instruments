'use client';

import { ChevronDown, ChevronRight, PanelLeftClose, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getEngine } from '@/lib/audio/engine';
import { addInstrumentChannel, INSTRUMENT_DRAG_TYPE } from '@/lib/engine/instrumentChannel';
import { defaultMidi, resolveOptions, type InstrumentInfo } from '@/lib/engine/manifest';
import { useManifest } from '@/lib/engine/useManifest';
import { cn } from '@/lib/utils';
import IconButton from '../shell/IconButton';
import { useBrowserUi } from './state';

/** Instrument browser, opened and closed from the rail ("Instrumente"). */
export default function Browser() {
  const collapsed = useBrowserUi((s) => s.collapsed);
  if (collapsed) return null;
  return <BrowserPanel />;
}

function BrowserPanel() {
  const { manifest, error } = useManifest();
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  const groups = useMemo(() => {
    if (!manifest) return [];
    const q = query.trim().toLowerCase();
    const list = manifest.instruments.filter((i) => i.available && (!q || i.name.toLowerCase().includes(q) || i.id.includes(q) || i.category.toLowerCase().includes(q)));
    const cats = [...new Set([...manifest.categories, ...list.map((i) => i.category)])];
    return cats.map((c) => ({ category: c, items: list.filter((i) => i.category === c) })).filter((g) => g.items.length);
  }, [manifest, query]);

  const preview = async (inst: InstrumentInfo, pad?: string) => {
    const key = `${inst.id}:${pad ?? ''}`;
    setLoading(key);
    try {
      const opts = resolveOptions(inst, pad ?? inst.pads?.[0]?.id, {});
      await getEngine().preview({
        instrumentId: inst.id, pad: pad ?? inst.pads?.[0]?.id, midi: defaultMidi(inst, opts), velocity: 0.8, duration: 0.8, options: opts,
      });
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading((k) => (k === key ? null : k));
    }
  };

  const add = (instrumentId: string, pad?: string) => { void addInstrumentChannel({ instrumentId, pad }).catch(console.warn); };

  const onDragStart = (e: React.DragEvent, instrumentId: string, pad?: string) => {
    e.dataTransfer.setData(INSTRUMENT_DRAG_TYPE, JSON.stringify({ instrumentId, pad }));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const searching = !!query.trim();

  return (
    <aside aria-label="Instrumente" className="flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
      <div className="flex h-8 shrink-0 items-center gap-1 border-b border-sidebar-border pr-1 pl-3">
        <span className="flex-1 text-xs font-medium text-foreground">Instrumente</span>
        <IconButton label="Instrumente ausblenden" size="icon-xs" onClick={() => useBrowserUi.getState().setCollapsed(true)}>
          <PanelLeftClose />
        </IconButton>
      </div>
      <div className="p-2">
        <InputGroup className="h-7">
          <InputGroupAddon>
            <Search className="size-3.5" />
          </InputGroupAddon>
          <InputGroupInput
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore
            className="h-7 text-xs"
            placeholder="Instrument suchen"
            aria-label="Instrument suchen"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </InputGroup>
      </div>
      <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:block!">
        <div className="pb-2 text-xs">
          {error && (
            <div className="flex flex-col items-start gap-2 p-3 text-muted-foreground">
              <p>Die Instrumente konnten nicht geladen werden: {error}</p>
              <Button size="sm" variant="outline" onClick={() => location.reload()}>Neu laden</Button>
            </div>
          )}
          {!manifest && !error && (
            <div className="flex flex-col gap-1.5 p-3">
              {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-5 w-full" />)}
            </div>
          )}
          {manifest && !groups.length && (
            <div className="flex flex-col items-start gap-2 p-3 text-muted-foreground">
              <p>Kein Instrument passt zu „{query.trim()}“.</p>
              <Button size="sm" variant="outline" onClick={() => setQuery('')}>Suche leeren</Button>
            </div>
          )}
          {groups.map(({ category, items }) => (
            <Collapsible
              key={category}
              open={searching || !closed[category]}
              onOpenChange={(o) => setClosed((c) => ({ ...c, [category]: !o }))}
            >
              <CollapsibleTrigger className="group/cat flex h-7 w-full items-center gap-1 px-2 text-left font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50">
                <ChevronRight className="size-3.5 transition-transform group-data-[state=open]/cat:rotate-90" />
                <span className="flex-1 truncate">{category}</span>
                <span className="font-mono text-2xs tabular-nums opacity-70">{items.length}</span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                {items.map((inst) => {
                  const hasPads = !!inst.pads?.length;
                  const open = expanded === inst.id;
                  return (
                    <div key={inst.id}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div
                            className="group flex h-7 cursor-pointer items-center gap-1 pr-1 pl-5 hover:bg-sidebar-accent"
                            draggable
                            onDragStart={(e) => onDragStart(e, inst.id)}
                            onClick={() => void preview(inst)}
                            onDoubleClick={() => add(inst.id)}
                          >
                            {hasPads ? (
                              <button
                                type="button"
                                aria-label={open ? 'Pads einklappen' : 'Pads zeigen'}
                                aria-expanded={open}
                                className="grid size-4 place-items-center rounded text-muted-foreground hover:text-foreground"
                                onClick={(e) => { e.stopPropagation(); setExpanded(open ? null : inst.id); }}
                              >
                                {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                              </button>
                            ) : <span className="size-4" />}
                            <span className={cn('flex-1 truncate', loading?.startsWith(`${inst.id}:`) && 'text-primary')}>{inst.name}</span>
                            <AddButton onAdd={() => add(inst.id)} />
                          </div>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="max-w-64 flex-col items-start gap-1">
                          <span>{inst.description}</span>
                          <span className="opacity-70">Klick: vorhören. Doppelklick oder +: als Channel. Ziehen: ins Channel Rack.</span>
                        </TooltipContent>
                      </Tooltip>
                      {open && inst.pads!.map((pad) => (
                        <div
                          key={pad.id}
                          className="group flex h-7 cursor-pointer items-center gap-1 pr-1 pl-10 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                          draggable
                          onDragStart={(e) => onDragStart(e, inst.id, pad.id)}
                          onClick={() => void preview(inst, pad.id)}
                          onDoubleClick={() => add(inst.id, pad.id)}
                        >
                          <span className={cn('flex-1 truncate', loading === `${inst.id}:${pad.id}` && 'text-primary')}>{pad.label}</span>
                          <AddButton onAdd={() => add(inst.id, pad.id)} />
                        </div>
                      ))}
                    </div>
                  );
                })}
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>
      </ScrollArea>
    </aside>
  );
}

function AddButton({ onAdd }: { onAdd: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label="Als Channel hinzufügen"
      className="invisible group-hover:visible focus-visible:visible"
      onClick={(e) => { e.stopPropagation(); onAdd(); }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <Plus />
    </Button>
  );
}
