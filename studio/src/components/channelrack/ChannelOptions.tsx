'use client';

import { useId, type ReactNode } from 'react';
import { Copy, Headphones, Settings2 } from 'lucide-react';
import { getEngine } from '@/lib/audio/engine';
import { getInstrument, optionApplies, optionValues, rangeFor, resolveOptions } from '@/lib/engine/manifest';
import type { Channel } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { useSession } from '@/lib/store/session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
export const noteName = (m: number) => `${NOTE_NAMES[m % 12]}${Math.floor(m / 12) - 1}`;

function Field({ label, title, htmlFor, children }: { label: string; title?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <>
      <Label htmlFor={htmlFor} className="text-xs font-normal text-muted-foreground" title={title}>{label}</Label>
      <div className="flex min-w-0 items-center gap-2">{children}</div>
    </>
  );
}

function Pick({ value, onChange, options, id }: {
  value: string; onChange: (v: string) => void; options: { id: string; label: string }[]; id?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} size="sm" className="h-7 w-full min-w-0 text-xs"><SelectValue /></SelectTrigger>
      <SelectContent position="popper" className="max-h-64">
        {options.map((o) => <SelectItem key={o.id} value={o.id} className="text-xs">{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Channel settings in a popover anchored to the channel row (`children`). */
export default function ChannelOptions({ channel: ch, open, onOpenChange, children }: {
  channel: Channel; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode;
}) {
  const uid = useId();
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      {open && (
        <PopoverContent align="start" side="bottom" className="w-80 gap-3 p-3 text-xs" onOpenAutoFocus={(e) => e.preventDefault()}>
          <OptionsBody ch={ch} uid={uid} />
        </PopoverContent>
      )}
    </Popover>
  );
}

function OptionsBody({ ch, uid }: { ch: Channel; uid: string }) {
  const a = useStudio.getState();
  const inst = getInstrument(ch.instrumentId);
  if (!inst) return <p className="text-xs text-muted-foreground">Instrument {ch.instrumentId} ist nicht im Manifest.</p>;

  const opts = resolveOptions(inst, ch.pad, ch.options);
  const setOption = (key: string, id: string) => a.setChannelOptions(ch.id, resolveOptions(inst, ch.pad, { ...opts, [key]: id }));
  const [lo, hi] = rangeFor(inst, opts);
  const swing = ch.swing ?? 1;

  return (
    <>
      <div className="flex items-center gap-2">
        <Settings2 className="size-4 text-muted-foreground" />
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium">{ch.name}</div>
          <div className="truncate text-2xs text-muted-foreground">{inst.name}</div>
        </div>
      </div>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
        <Field label="Name" htmlFor={`${uid}-name`}>
          <Input
            id={`${uid}-name`} className="h-7 text-xs" value={ch.name}
            autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
            onChange={(e) => a.updateChannel(ch.id, { name: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </Field>
        {inst.pads?.length ? (
          <Field label="Klang">
            <Pick
              value={ch.pad ?? ''} options={inst.pads}
              onChange={(v) => a.updateChannel(ch.id, { pad: v, options: resolveOptions(inst, v, ch.options) })}
            />
          </Field>
        ) : (
          <Field label="Grundton">
            <Pick
              value={String(ch.rootMidi)}
              options={Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((m) => ({ id: String(m), label: noteName(m) }))}
              onChange={(v) => a.updateChannel(ch.id, { rootMidi: Number(v) })}
            />
          </Field>
        )}
        {(inst.options ?? []).filter((o) => optionApplies(o, ch.pad, opts.preset)).map((o) => (
          <Field key={o.key} label={o.label}>
            <Pick value={opts[o.key]} options={optionValues(o, opts.preset)} onChange={(v) => setOption(o.key, v)} />
          </Field>
        ))}
        <Field label="Seed" title="Startwert für Zufallsanteile im Klang" htmlFor={`${uid}-seed`}>
          <Input
            id={`${uid}-seed`} type="number" min={0} className="h-7 w-24 font-mono text-xs tabular-nums" value={ch.seed}
            autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
            onChange={(e) => a.updateChannel(ch.id, { seed: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </Field>
        <Field label="Swing" title="Anteil am globalen Swing. Der Channel swingt nur, wenn beide Werte über 0 liegen.">
          <Slider
            aria-label="Swing-Anteil" min={0} max={1} step={0.01} value={[swing]} className="flex-1"
            onValueChange={([v]) => a.updateChannel(ch.id, { swing: v })}
            onDoubleClick={() => a.updateChannel(ch.id, { swing: 1 })}
          />
          <span className="w-10 text-right font-mono text-2xs tabular-nums">{Math.round(swing * 100)} %</span>
        </Field>
        <Field label="Cut-Gruppe" title="Channels derselben Gruppe schneiden sich gegenseitig ab, z. B. offene und geschlossene Hi-Hat">
          <Pick
            value={String(ch.cutGroup ?? 0)}
            options={[{ id: '0', label: 'Aus' }, ...Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1), label: `Gruppe ${i + 1}` }))]}
            onChange={(v) => a.updateChannel(ch.id, { cutGroup: Number(v) || undefined })}
          />
        </Field>
        <Field label="Mono" title="Jede neue Note schneidet die vorige dieses Channels ab" htmlFor={`${uid}-mono`}>
          <Switch
            id={`${uid}-mono`} size="sm" checked={!!ch.mono}
            onCheckedChange={(v) => a.updateChannel(ch.id, { mono: v || undefined })}
          />
        </Field>
      </div>
      <div className="flex justify-end gap-1">
        <Button variant="outline" size="sm" className="text-xs" onClick={() => void getEngine().previewChannel(ch.id).catch(() => {})}>
          <Headphones /> Vorhören
        </Button>
        <Button
          variant="outline" size="sm" className="text-xs"
          onClick={() => { const id = a.cloneChannel(ch.id); if (id) useSession.getState().selectChannel(id); }}
        >
          <Copy /> Duplizieren
        </Button>
      </div>
    </>
  );
}
