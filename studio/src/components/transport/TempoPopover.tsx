'use client';

import { SlidersHorizontal } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { TempoControl, TempoControlInput, TempoControlTap } from '@/components/ui/tempo-control';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { useStudio } from '@/lib/store';

const SIGNATURES = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '12/8'];

/** BPM field for the header. Arrow keys change it at once, typed values on Enter or blur. */
export function BpmField() {
  const bpm = useStudio((s) => s.project.bpm);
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
      <PopoverContent align="center" className="w-64 gap-3 text-xs">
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
      </PopoverContent>
    </Popover>
  );
}
