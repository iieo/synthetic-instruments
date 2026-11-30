'use client';

import { useEffect, useReducer, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Ellipsis, GripVertical, ListRestart, Plus, SlidersHorizontal, Trash2, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuSub,
  ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { getFx, listFx, onFxRegistryChange, resolveFxParams } from '@/lib/audio/fx/registry';
import type { FxDefinition } from '@/lib/audio/fx/types';
import type { FxSlot, MixerTrack } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';
import { CommandPicker, type PickerGroup } from './CommandPicker';
import { MiniKnob } from './controls';
import { ParamEditor } from './ParamEditor';
import { useMixerUi } from './state';
import { Tip } from './Tip';
import AutotuneView from './views/AutotuneView';
import DynamicsView from './views/DynamicsView';
import EqView from './views/EqView';

export const MAX_FX = 10;

/** Re-renders when effects get registered later (lazy effect packages). */
export function useFxRegistry() {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onFxRegistryChange(bump), []);
  return listFx();
}

function groupByCategory(defs: FxDefinition[]): PickerGroup[] {
  const groups = new Map<string, FxDefinition[]>();
  for (const d of defs) {
    const c = d.category ?? 'Sonstige';
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c)!.push(d);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'de'))
    .map(([heading, list]) => ({
      heading,
      items: list.map((d) => ({ value: d.type, label: d.name, keywords: [d.type], hint: d.sidechain ? 'Sidechain' : undefined })),
    }));
}

export default function FxPanel({ track }: { track: MixerTrack }) {
  const defs = useFxRegistry();
  const openSlotId = useMixerUi((s) => s.openSlotId);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const a = useStudio.getState();
  const full = track.fx.length >= MAX_FX;

  const add = (type: string) => {
    const id = a.addFx(track.id, type);
    if (id) useMixerUi.getState().openSlot(id);
  };

  const drop = () => {
    if (dragId !== null && dropAt !== null) {
      const from = track.fx.findIndex((s) => s.id === dragId);
      a.moveFx(track.id, dragId, dropAt > from ? dropAt - 1 : dropAt);
    }
    setDragId(null);
    setDropAt(null);
  };

  const addButton = (
    <Button variant="ghost" size="sm" className="ml-auto h-6 gap-1 px-1.5 text-xs" disabled={full} aria-label="Effekt hinzufügen">
      <Plus /> Effekt
    </Button>
  );

  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <h3 className="text-xs font-medium text-muted-foreground">Effekte</h3>
        <span className="font-mono text-2xs text-muted-foreground tabular-nums">{track.fx.length}/{MAX_FX}</span>
        {full ? (
          <Tip label="Alle 10 Slots belegt"><span className="ml-auto">{addButton}</span></Tip>
        ) : (
          <CommandPicker trigger={addButton} groups={groupByCategory(defs)} onPick={add} placeholder="Effekt suchen …" empty="Kein Effekt gefunden." />
        )}
      </div>

      {track.fx.length === 0 && (
        <div className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">Keine Effekte auf dieser Spur.</div>
      )}

      <div className="flex flex-col gap-1" onDragOver={(e) => { if (dragId) e.preventDefault(); }} onDrop={drop}>
        {track.fx.map((slot, i) => (
          <div
            key={slot.id}
            onDragOver={(e) => {
              if (!dragId) return;
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              setDropAt(e.clientY < r.top + r.height / 2 ? i : i + 1);
            }}
          >
            {dropAt === i && <div className="mb-0.5 h-0.5 rounded bg-primary" />}
            <SlotRow
              slot={slot}
              index={i}
              count={track.fx.length}
              track={track}
              open={openSlotId === slot.id}
              onDragStart={() => setDragId(slot.id)}
              onDragEnd={() => { setDragId(null); setDropAt(null); }}
            />
            {dropAt === track.fx.length && i === track.fx.length - 1 && <div className="mt-0.5 h-0.5 rounded bg-primary" />}
          </div>
        ))}
      </div>
    </section>
  );
}

const DROPDOWN = {
  Label: DropdownMenuLabel, Item: DropdownMenuItem, Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub, SubTrigger: DropdownMenuSubTrigger, SubContent: DropdownMenuSubContent,
};
const CONTEXT = {
  Label: ContextMenuLabel, Item: ContextMenuItem, Separator: ContextMenuSeparator,
  Sub: ContextMenuSub, SubTrigger: ContextMenuSubTrigger, SubContent: ContextMenuSubContent,
};

function SlotRow({ slot, index, count, track, open, onDragStart, onDragEnd }: {
  slot: FxSlot; index: number; count: number; track: MixerTrack; open: boolean;
  onDragStart: () => void; onDragEnd: () => void;
}) {
  const a = useStudio.getState();
  const def = getFx(slot.type);
  const resetAll = () => def && a.setFxParams(track.id, slot.id, Object.fromEntries(def.params.map((p) => [p.id, p.default])), 'reset');
  const applyPreset = (name: string) => {
    const preset = def?.presets?.find((p) => p.name === name);
    if (!def || !preset) return;
    // A preset sets every param: missing ids go back to their defaults.
    a.setFxParams(track.id, slot.id, Object.fromEntries(def.params.map((p) => [p.id, preset.params[p.id] ?? p.default])), 'preset');
  };

  // The same entries in the ⋯ menu and the right-click menu of the row.
  const entries = (M: typeof DROPDOWN | typeof CONTEXT) => (
    <>
      <M.Label className="text-2xs text-muted-foreground">Slot {index + 1}: {def?.name ?? slot.type}</M.Label>
      {def?.presets?.length ? (
        <M.Sub>
          <M.SubTrigger className="h-7 text-xs"><SlidersHorizontal /> Preset laden</M.SubTrigger>
          <M.SubContent className="max-h-72 min-w-40">
            {def.presets.map((p) => (
              <M.Item key={p.name} className="h-7 text-xs" onSelect={() => applyPreset(p.name)}>{p.name}</M.Item>
            ))}
          </M.SubContent>
        </M.Sub>
      ) : null}
      <M.Item className="h-7 text-xs" disabled={!def} onSelect={resetAll}><ListRestart /> Auf Standard zurücksetzen</M.Item>
      <M.Item className="h-7 text-xs" disabled={index === 0} onSelect={() => a.moveFx(track.id, slot.id, index - 1)}><ArrowUp /> Nach oben</M.Item>
      <M.Item className="h-7 text-xs" disabled={index === count - 1} onSelect={() => a.moveFx(track.id, slot.id, index + 1)}><ArrowDown /> Nach unten</M.Item>
      <M.Separator />
      <M.Item variant="destructive" className="h-7 text-xs" onSelect={() => a.removeFx(track.id, slot.id)}><Trash2 /> Entfernen</M.Item>
    </>
  );

  return (
    <div className={cn('rounded-md border', open ? 'border-primary/60 bg-secondary/60' : 'bg-card')}>
      <ContextMenu modal={false}>
        <ContextMenuTrigger asChild>
          <div className="flex h-8 items-center gap-1.5 pr-0.5 pl-0.5" data-fx-slot={slot.id}>
            <span
              className="grid h-6 w-4 cursor-grab place-items-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
              title="Ziehen zum Umsortieren"
              draggable
              onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', slot.id); onDragStart(); }}
              onDragEnd={onDragEnd}
            >
              <GripVertical className="size-3.5" />
            </span>
            <Tip label={slot.enabled ? 'An. Ausschalten umgeht den Effekt' : 'Umgangen. Einschalten'}>
              <Switch
                size="sm"
                checked={slot.enabled}
                aria-label={`${def?.name ?? slot.type} an`}
                onCheckedChange={(on) => a.updateFx(track.id, slot.id, { enabled: on })}
              />
            </Tip>
            <button
              type="button"
              className={cn('flex min-w-0 flex-1 items-center gap-1 truncate rounded-sm text-left text-xs hover:text-foreground', !def && 'text-destructive', !slot.enabled && 'text-muted-foreground')}
              title={def ? 'Parameter ein- oder ausklappen, Rechtsklick: Menü' : `Effekt ${slot.type} ist nicht verfügbar`}
              aria-expanded={open}
              onClick={() => useMixerUi.getState().openSlot(open ? null : slot.id)}
            >
              {def ? <ChevronRight className={cn('size-3 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} /> : <TriangleAlert className="size-3 shrink-0" />}
              <span className="truncate">{def?.name ?? slot.type}</span>
            </button>
            <Tip label={`Mix ${Math.round(slot.mix * 100)} %. Doppelklick: 100 %`}>
              <span className="flex items-center gap-1">
                <MiniKnob
                  min={0} max={1} value={slot.mix} defaultValue={1} size={20} label="Mix"
                  format={(v) => `${Math.round(v * 100)} %`}
                  onChange={(v) => a.updateFx(track.id, slot.id, { mix: Math.round(v * 1000) / 1000 })}
                />
                <span className="w-8 text-right font-mono text-2xs text-muted-foreground tabular-nums">{Math.round(slot.mix * 100)}%</span>
              </span>
            </Tip>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-xs" aria-label="Effekt-Menü"><Ellipsis /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48" onCloseAutoFocus={(e) => e.preventDefault()}>
                {entries(DROPDOWN)}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48" onCloseAutoFocus={(e) => e.preventDefault()}>
          {entries(CONTEXT)}
        </ContextMenuContent>
      </ContextMenu>
      {open && def && <SlotEditor def={def} slot={slot} track={track} />}
    </div>
  );
}

function SlotEditor({ def, slot: raw, track }: { def: FxDefinition; slot: FxSlot; track: MixerTrack }) {
  const params = resolveFxParams(def, raw.params);
  const slot = { ...raw, params };
  const [showAll, setShowAll] = useState(false);
  const custom = def.type === 'eq' || def.type === 'compressor' || def.type === 'limiter' || def.type === 'autotune';

  return (
    <div className="flex flex-col gap-2 border-t p-2">
      {def.sidechain && <Badge variant="outline" className="self-start text-2xs">Sidechain-fähig</Badge>}

      {def.type === 'eq' && <EqView def={def} slot={slot} trackId={track.id} />}
      {(def.type === 'compressor' || def.type === 'limiter' || def.type === 'noise-gate' || def.type === 'deesser') && <DynamicsView slot={slot} trackId={track.id} curve={def.type === 'compressor'} />}
      {def.type === 'autotune' && <AutotuneView def={def} slot={slot} trackId={track.id} />}

      {def.type === 'eq' ? (
        <>
          <ParamEditor params={def.params} slot={slot} trackId={track.id} only={(p) => !/^b\d+/.test(p.id)} />
          <Button variant="link" size="sm" className="h-6 self-start px-0 text-xs" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Bandparameter ausblenden' : 'Alle Bandparameter zeigen'}
          </Button>
          {showAll && <ParamEditor params={def.params} slot={slot} trackId={track.id} only={(p) => /^b\d+/.test(p.id)} />}
        </>
      ) : def.type === 'autotune' ? (
        <ParamEditor params={def.params} slot={slot} trackId={track.id} only={(p) => !/^n\d+$/.test(p.id)} />
      ) : (
        <ParamEditor params={def.params} slot={slot} trackId={track.id} />
      )}
      {!custom && def.params.length === 0 && <div className="text-xs text-muted-foreground">Dieser Effekt hat keine Parameter.</div>}
    </div>
  );
}
