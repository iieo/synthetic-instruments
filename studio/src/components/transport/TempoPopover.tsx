'use client';

import { Hand, SlidersHorizontal } from 'lucide-react';
import { useRef } from 'react';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuRadioGroup, ContextMenuRadioItem,
  ContextMenuSeparator, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { TempoControl, TempoControlInput, TempoControlTap } from '@/components/ui/tempo-control';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { useStudio } from '@/lib/store';
import KeyPicker from '../recording/KeyPicker';

const SIGNATURES = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '12/8'];

const PRESETS = [70, 90, 100, 110, 120, 128, 140, 160, 174];
const item = 'h-7 text-xs';

/** BPM field for the header. Arrow keys change it at once, typed values on Enter or blur. Right-click: tap and presets. */
export function BpmField() {
  const bpm = useStudio((s) => s.project.bpm);
  const taps = useRef<number[]>([]);
  const set = (v: number) => useStudio.getState().setBpm(Math.max(20, Math.min(400, Math.round(v))));
  const tap = () => {
    const now = performance.now();
    const t = taps.current.filter((x) => now - x < 2500).concat(now).slice(-6);
    taps.current = t;
    if (t.length >= 2) set((60000 * (t.length - 1)) / (t[t.length - 1] - t[0]));
  };
  return (
    <ContextMenu onOpenChange={(o) => { if (o) taps.current = []; }}>
      <ContextMenuTrigger asChild>
        <div>
          <BpmInput bpm={bpm} />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56" onCloseAutoFocus={(e) => e.preventDefault()}>
        <ContextMenuLabel className="text-xs">Tempo {bpm} BPM</ContextMenuLabel>
        <ContextMenuItem className={item} onSelect={(e) => { e.preventDefault(); tap(); }}>
          <Hand /> Tippen (mehrmals klicken)
        </ContextMenuItem>
        <ContextMenuItem className={item} onSelect={() => set(bpm / 2)}>Halbieren</ContextMenuItem>
        <ContextMenuItem className={item} onSelect={() => set(bpm * 2)}>Verdoppeln</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuRadioGroup value={String(bpm)} onValueChange={(v) => set(Number(v))}>
          {PRESETS.map((p) => (
            <ContextMenuRadioItem key={p} value={String(p)} className={`${item} font-mono tabular-nums`}>{p} BPM</ContextMenuRadioItem>
          ))}
        </ContextMenuRadioGroup>
      </ContextMenuContent>
    </ContextMenu>
  );
}

function BpmInput({ bpm }: { bpm: number }) {
  return (
    <TempoControl
      size="sm"
      min={20}
      max={400}
      value={bpm}
      onValueChange={(v, d) => { if (d.reason === 'keyboard') useStudio.getState().setBpm(v); }}
      onValueCommitted={(v) => useStudio.getState().setBpm(v)}
      aria-label="Tempo"
    >
      <TempoControlInput className="w-10 px-1.5 text-[13px]" />
    </TempoControl>
  );
}

/** Tempo details: tap tempo, swing, time signature. */
export default function TempoPopover() {
  const bpm = useStudio((s) => s.project.bpm);
  const swing = useStudio((s) => s.project.swing);
  const timeSig = useStudio((s) => s.project.timeSig);
  const sig = `${timeSig.num}/${timeSig.den}`;
  const options = SIGNATURES.includes(sig) ? SIGNATURES : [...SIGNATURES, sig];

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Tempo, Swing und Taktart">
              <SlidersHorizontal />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">Tempo, Swing und Taktart</TooltipContent>
      </Tooltip>
      <PopoverContent align="center" className="w-72 gap-3 text-xs">
        <PopoverHeader>
          <PopoverTitle className="text-[13px]">Tempo</PopoverTitle>
        </PopoverHeader>
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs">Tempo tippen</Label>
          <TempoControl size="sm" min={20} max={400} value={bpm} onValueCommitted={(v) => useStudio.getState().setBpm(v)}>
            <TempoControlInput className="w-10 px-1.5 text-xs" />
            <TempoControlTap className="text-xs">Tap</TempoControlTap>
          </TempoControl>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="swing" className="text-xs">Swing</Label>
            <span className="font-mono text-2xs text-muted-foreground tabular-nums">{Math.round(swing * 100)} %</span>
          </div>
          <Slider
            id="swing"
            aria-label="Swing"
            min={0}
            max={100}
            step={1}
            value={[Math.round(swing * 100)]}
            onValueChange={([v]) => useStudio.getState().setSwing(v / 100)}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs">Taktart</Label>
          <Select
            value={sig}
            onValueChange={(v) => { const [n, d] = v.split('/').map(Number); useStudio.getState().setTimeSig(n, d); }}
          >
            <SelectTrigger size="sm" className="w-24 font-mono text-xs tabular-nums" aria-label="Taktart">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => <SelectItem key={o} value={o} className="font-mono text-xs tabular-nums">{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <KeyPicker />
      </PopoverContent>
    </Popover>
  );
}
