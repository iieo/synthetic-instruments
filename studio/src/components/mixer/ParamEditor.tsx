'use client';

import type { ParamSpec } from '@/lib/audio/fx/types';
import type { FxSlot, Id } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MiniKnob } from './controls';
import { Tip } from './Tip';

export function formatParam(p: ParamSpec, v: number): string {
  if (p.choices) return p.choices.find((c) => c.value === Math.round(v))?.label ?? String(v);
  const unit = p.unit ?? '';
  if (unit === 'Hz' && Math.abs(v) >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz`;
  if (unit === 's' && Math.abs(v) < 1) return `${Math.round(v * 1000)} ms`;
  const span = p.max - p.min;
  const digits = p.step ? Math.max(0, Math.min(3, -Math.floor(Math.log10(p.step) + 1e-9))) : span >= 100 ? 0 : span >= 10 ? 1 : 2;
  return `${v.toFixed(digits)}${unit ? ` ${unit}` : ''}`;
}

export const setParam = (trackId: Id, slotId: Id, id: string, v: number) => useStudio.getState().setFxParam(trackId, slotId, id, v);

export function ParamControl({ spec: p, value, trackId, slotId }: { spec: ParamSpec; value: number; trackId: Id; slotId: Id }) {
  if (p.choices) {
    return (
      <div className="col-span-2 flex min-w-0 flex-col gap-1">
        <span className="truncate text-xs text-muted-foreground">{p.name}</span>
        <Select value={String(Math.round(value))} onValueChange={(v) => setParam(trackId, slotId, p.id, Number(v))}>
          <SelectTrigger size="sm" className="h-7! w-full text-xs" aria-label={p.name}><SelectValue /></SelectTrigger>
          <SelectContent>
            {p.choices.map((c) => <SelectItem key={c.value} value={String(c.value)} className="text-xs">{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    );
  }
  return (
    <Tip label={`${p.name}: ${formatParam(p, value)}. Doppelklick: Standard (${formatParam(p, p.default)}), Umschalt: fein`}>
      <div className="flex min-w-0 flex-col items-center gap-0.5">
        <span className="w-full truncate text-center text-xs text-muted-foreground">{p.name}</span>
        <MiniKnob
          min={p.min} max={p.max} scale={p.scale} step={p.step} value={value} defaultValue={p.default} size={30}
          bipolar={p.min < 0 && p.max > 0}
          label={p.name}
          automation={`mixer/${trackId}/fx/${slotId}/${p.id}`}
          format={(v) => formatParam(p, v)}
          onChange={(v) => setParam(trackId, slotId, p.id, v)}
        />
        <span className="w-full truncate text-center font-mono text-2xs text-foreground tabular-nums">{formatParam(p, value)}</span>
      </div>
    </Tip>
  );
}

export function ParamEditor({ params, slot, trackId, only }: { params: ParamSpec[]; slot: FxSlot; trackId: Id; only?: (p: ParamSpec) => boolean }) {
  const list = only ? params.filter(only) : params;
  if (!list.length) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-x-1 gap-y-2">
      {list.map((p) => (
        <ParamControl key={p.id} spec={p} value={slot.params[p.id] ?? p.default} trackId={trackId} slotId={slot.id} />
      ))}
    </div>
  );
}
