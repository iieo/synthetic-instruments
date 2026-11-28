'use client';

import { ChevronDown, ChevronRight, Library, PanelLeftClose, Plus, Search, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getEngine } from '@/lib/audio/engine';
import { addInstrumentChannel, INSTRUMENT_DRAG_TYPE } from '@/lib/engine/instrumentChannel';
import { defaultMidi, ORIGIN_LABEL, originOf, resolveOptions, type InstrumentInfo } from '@/lib/engine/manifest';
import { useManifest } from '@/lib/engine/useManifest';
import { cn } from '@/lib/utils';
import IconButton from '../shell/IconButton';
import { openLicenses } from '../shell/LicensesDialog';
import { useBrowserUi, type OriginFilter } from './state';

const FILTERS: { value: OriginFilter; label: string; hint: string }[] = [
  { value: 'all', label: 'Alle', hint: 'Alle Instrumente' },
  { value: 'ai-generated', label: 'KI-generiert', hint: 'Im Code synthetisiert, mit KI erstellt' },
  { value: 'open-source', label: 'Open Source', hint: 'Echt aufgenommene Samples aus freien Bibliotheken' },
];

function searchText(i: InstrumentInfo): string {
  const o = originOf(i);
  return [i.name, i.id, i.category, ...(i.tags ?? [ORIGIN_LABEL[o.kind]]), o.library, o.license, o.licenseName, o.author]
    .filter(Boolean).join('\n').toLowerCase();
}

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
  const origin = useBrowserUi((s) => s.origin);

  const counts = useMemo(() => {
    const c: Record<OriginFilter, number> = { all: 0, 'ai-generated': 0, 'open-source': 0 };
    for (const i of manifest?.instruments ?? []) if (i.available) { c.all++; c[originOf(i).kind]++; }
    return c;
  }, [manifest]);

  const groups = useMemo(() => {
    if (!manifest) return [];
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = manifest.instruments.filter((i) => {
      if (!i.available || (origin !== 'all' && originOf(i).kind !== origin)) return false;
      if (!words.length) return true;
      const text = searchText(i);
      return words.every((w) => text.includes(w));
    });
    const cats = [...new Set([...manifest.categories, ...list.map((i) => i.category)])];
    return cats.map((c) => ({ category: c, items: list.filter((i) => i.category === c) })).filter((g) => g.items.length);
  }, [manifest, query, origin]);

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
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0.5}
          aria-label="Herkunft"
          className="mt-1.5 w-full"
          value={origin}
          onValueChange={(v) => { if (v) useBrowserUi.getState().setOrigin(v as OriginFilter); }}
        >
          {FILTERS.map((f) => (
            <Tooltip key={f.value}>
              {/* The span carries the tooltip: as trigger the item itself would lose its data-state=on. */}
              <TooltipTrigger asChild>
                <span className={cn('flex min-w-0', f.value === 'all' ? 'flex-none' : 'flex-1')}>
                  <ToggleGroupItem
                    value={f.value}
                    aria-label={`${f.label} (${counts[f.value]})`}
                    className="h-6 w-full min-w-0 gap-1 px-1.5 text-2xs data-[state=on]:bg-accent data-[state=on]:text-accent-foreground"
                  >
                    {f.value === 'ai-generated' && <Sparkles className="size-3" />}
                    {f.value === 'open-source' && <Library className="size-3" />}
                    <span className="truncate">{f.label}</span>
                  </ToggleGroupItem>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{f.hint}: {counts[f.value]}</TooltipContent>
            </Tooltip>
          ))}
        </ToggleGroup>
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
              <p>
                {query.trim() ? <>Kein Instrument passt zu „{query.trim()}“</> : 'Keine Instrumente'}
                {origin !== 'all' && <> im Filter {ORIGIN_LABEL[origin]}</>}.
              </p>
              <div className="flex gap-1.5">
                {query.trim() && <Button size="sm" variant="outline" onClick={() => setQuery('')}>Suche leeren</Button>}
                {origin !== 'all' && <Button size="sm" variant="outline" onClick={() => useBrowserUi.getState().setOrigin('all')}>Alle zeigen</Button>}
              </div>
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
                            <OriginBadge inst={inst} />
                            <AddButton onAdd={() => add(inst.id)} />
                          </div>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="max-w-64 flex-col items-start gap-1">
                          <span>{inst.description}</span>
                          <OriginDetails inst={inst} />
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

/**
 * Small origin marker in each row; the row tooltip carries the details (OriginDetails). For recordings
 * it is a button that opens "Lizenzen und Quellen" at the library, where the links are clickable.
 */
function OriginBadge({ inst }: { inst: InstrumentInfo }) {
  const o = originOf(inst);
  const label = o.kind === 'open-source' ? `Open Source: ${o.library ?? 'aufgenommen'}, ${o.license ?? ''}` : 'KI-generiert';
  if (o.kind === 'open-source') {
    return (
      <button
        type="button"
        aria-label={`${label}. Lizenz und Namensnennung anzeigen`}
        data-origin={o.kind}
        className="grid size-4 shrink-0 place-items-center rounded text-primary hover:bg-primary/15"
        onClick={(e) => { e.stopPropagation(); openLicenses(o.libraryId); }}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <Library className="size-3" />
      </button>
    );
  }
  return (
    <span
      role="img"
      aria-label={label}
      data-origin={o.kind}
      className="grid size-4 shrink-0 place-items-center text-muted-foreground/60"
    >
      <Sparkles className="size-3" />
    </span>
  );
}

function OriginDetails({ inst }: { inst: InstrumentInfo }) {
  const o = originOf(inst);
  if (o.kind !== 'open-source') {
    return (
      <span className="flex items-center gap-1 opacity-80"><Sparkles className="size-3" />KI-generiert: im Code synthetisiert, ohne Aufnahmen.</span>
    );
  }
  return (
    <span className="flex flex-col gap-0.5 opacity-90">
      <span className="flex items-center gap-1 font-medium"><Library className="size-3" />Open Source: echte Aufnahme</span>
      {o.library && <span>Bibliothek: {o.library}</span>}
      {o.license && <span>Lizenz: {o.licenseName ?? o.license}{o.attributionRequired ? ', Namensnennung Pflicht' : ', frei auch für kommerzielle Nutzung'}</span>}
      {o.licenseUrl && <span className="break-all opacity-80">{o.licenseUrl}</span>}
      {o.author && <span>Autor: {o.author}</span>}
      {o.attributionRequired && o.attribution && <span>Namensnennung: {o.attribution}</span>}
      <span className="opacity-70">Klick auf das Symbol: Lizenzen und Quellen mit Links</span>
    </span>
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
