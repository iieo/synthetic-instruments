'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Dices, Wand2 } from 'lucide-react';
import { GRIDS, NOTE_NAMES, SCALES, gridTicks, type ArpDirection, type NoteOp } from '@/lib/music';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type Kind =
  | 'quantize' | 'arpeggiate' | 'strum' | 'flam' | 'chop' | 'randomize' | 'transpose' | 'legato'
  | 'snapToScale' | 'scaleVelocity';
type Instant = 'reverse' | 'slideOn' | 'slideOff' | 'muteOn' | 'muteOff';

interface Params {
  qGrid: string; qStrength: number; qEnds: boolean;
  arpRate: string; arpDir: ArpDirection; arpOct: number; arpGate: number; arpSeed: number;
  strumSpread: number; strumDir: 'up' | 'down' | 'alternate'; strumFall: number; strumKeep: boolean;
  flamOffset: number; flamVel: number; flamCount: number;
  chopSize: string; chopGate: number;
  rndVel: number; rndTime: number; rndPan: number; rndLen: number; rndSeed: number;
  trSemis: number;
  legGap: number;
  sclRoot: number; sclScale: string;
  velFactor: number; velOffset: number;
}

// Kept across window open/close, like FL remembers dialog settings.
let saved: Params = {
  qGrid: '1/16', qStrength: 100, qEnds: false,
  arpRate: '1/16', arpDir: 'up', arpOct: 1, arpGate: 90, arpSeed: 1,
  strumSpread: 6, strumDir: 'up', strumFall: 15, strumKeep: true,
  flamOffset: 8, flamVel: 60, flamCount: 1,
  chopSize: '1/16', chopGate: 100,
  rndVel: 15, rndTime: 4, rndPan: 0, rndLen: 0, rndSeed: 1,
  trSemis: 12,
  legGap: 0,
  sclRoot: 0, sclScale: 'major',
  velFactor: 100, velOffset: 0,
};

type Item = { id: Kind | Instant; label: string; melodic?: boolean };

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: 'Timing',
    items: [
      { id: 'quantize', label: 'Quantisieren' },
      { id: 'legato', label: 'Legato' },
      { id: 'chop', label: 'Zerhacken (Chop)' },
      { id: 'flam', label: 'Flam' },
      { id: 'reverse', label: 'Umkehren' },
    ],
  },
  {
    label: 'Tonhöhe',
    items: [
      { id: 'arpeggiate', label: 'Arpeggiator', melodic: true },
      { id: 'strum', label: 'Anschlagen (Strum)', melodic: true },
      { id: 'transpose', label: 'Transponieren', melodic: true },
      { id: 'snapToScale', label: 'Auf Skala ziehen', melodic: true },
    ],
  },
  {
    label: 'Ausdruck',
    items: [
      { id: 'scaleVelocity', label: 'Velocity skalieren' },
      { id: 'randomize', label: 'Zufall' },
      { id: 'slideOn', label: 'Slide setzen', melodic: true },
      { id: 'slideOff', label: 'Slide entfernen', melodic: true },
      { id: 'muteOn', label: 'Stummschalten' },
      { id: 'muteOff', label: 'Stumm aufheben' },
    ],
  },
];
const ALL_ITEMS = GROUPS.flatMap((g) => g.items);

const INSTANT: Record<Instant, NoteOp> = {
  reverse: { type: 'reverse' },
  slideOn: { type: 'slide', slide: true },
  slideOff: { type: 'slide', slide: false },
  muteOn: { type: 'mute', mute: true },
  muteOff: { type: 'mute', mute: false },
};

const isInstant = (id: Kind | Instant): id is Instant => id in INSTANT;

const num = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pct = (v: number, fallback: number) => clamp(num(v, fallback), 0, 100) / 100;

function buildOp(k: Kind, p: Params): NoteOp {
  switch (k) {
    case 'quantize': return { type: 'quantize', grid: gridTicks(p.qGrid), strength: pct(p.qStrength, 100), ends: p.qEnds };
    case 'arpeggiate': return {
      type: 'arpeggiate', rate: gridTicks(p.arpRate), direction: p.arpDir,
      octaves: clamp(Math.round(num(p.arpOct, 1)), 1, 4), gate: clamp(num(p.arpGate, 90), 5, 100) / 100, seed: num(p.arpSeed, 1),
    };
    case 'strum': return {
      type: 'strum', spread: Math.max(0, num(p.strumSpread, 6)), direction: p.strumDir,
      velocityFalloff: pct(p.strumFall, 15), keepEnds: p.strumKeep,
    };
    case 'flam': return {
      type: 'flam', offset: Math.max(1, num(p.flamOffset, 8)), velocity: pct(p.flamVel, 60),
      count: clamp(Math.round(num(p.flamCount, 1)), 1, 4),
    };
    case 'chop': return { type: 'chop', size: gridTicks(p.chopSize), gate: clamp(num(p.chopGate, 100), 5, 100) / 100 };
    case 'randomize': return {
      type: 'randomize', seed: Math.round(num(p.rndSeed, 1)), velocity: pct(p.rndVel, 0),
      timing: Math.max(0, num(p.rndTime, 0)), pan: pct(p.rndPan, 0), length: pct(p.rndLen, 0),
    };
    case 'transpose': return { type: 'transpose', semitones: Math.round(num(p.trSemis, 0)) };
    case 'legato': return { type: 'legato', gap: Math.max(0, Math.round(num(p.legGap, 0))) };
    case 'snapToScale': return { type: 'snapToScale', root: p.sclRoot, scale: p.sclScale };
    case 'scaleVelocity': return {
      type: 'scaleVelocity', factor: Math.max(0, num(p.velFactor, 100)) / 100, offset: clamp(num(p.velOffset, 0), -100, 100) / 100,
    };
  }
}

const GRID_OPTIONS = GRIDS.filter((g) => g.ticks > 0);
const noType = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false } as const;

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <>
      <Label htmlFor={htmlFor} className="text-xs font-normal text-muted-foreground">{label}</Label>
      <div className="flex min-w-0 items-center gap-2">{children}</div>
    </>
  );
}

/** Percentage-like value: slider plus its readout. */
function Pct({ label, value, onChange, min = 0, max = 100, unit = '%' }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; unit?: string;
}) {
  const v = Number.isFinite(value) ? value : min;
  return (
    <Row label={label}>
      <Slider aria-label={label} min={min} max={max} step={1} value={[v]} className="flex-1" onValueChange={([x]) => onChange(x)} />
      <span className="w-12 text-right font-mono text-2xs tabular-nums">{v} {unit}</span>
    </Row>
  );
}

function Num({ label, value, onChange, min, max, step = 1, unit }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string;
}) {
  const id = useId();
  return (
    <Row label={label} htmlFor={id}>
      <Input
        id={id} type="number" className="h-7 w-20 font-mono text-xs tabular-nums" min={min} max={max} step={step} {...noType}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
      />
      {unit && <span className="text-2xs text-muted-foreground">{unit}</span>}
    </Row>
  );
}

function Choice<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: { id: T; name: string }[];
}) {
  return (
    <Row label={label}>
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger size="sm" className="h-7 w-full min-w-0 text-xs" aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent position="popper" className="max-h-64">
          {options.map((o) => <SelectItem key={o.id} value={o.id} className="text-xs">{o.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </Row>
  );
}

function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <Row label={label} htmlFor={id}>
      <Switch id={id} size="sm" checked={value} onCheckedChange={onChange} />
    </Row>
  );
}

interface Props {
  padMode: boolean;
  selected: number;
  snapId: string;
  scaleRoot: number;
  scaleId: string;
  onApply: (op: NoteOp) => void;
}

/** Note tools (quantize, arpeggio, …): a popover with a grouped list, then a small form for the chosen tool. */
export default function ToolsMenu({ padMode, selected, snapId, scaleRoot, scaleId, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [p, setP] = useState<Params>(saved);

  const set = <K extends keyof Params>(k: K, v: Params[K]) => setP((prev) => {
    const next = { ...prev, [k]: v };
    saved = next;
    return next;
  });

  const close = () => { setOpen(false); setKind(null); };

  const choose = (id: Kind | Instant) => {
    if (isInstant(id)) { onApply(INSTANT[id]); close(); return; }
    if (id === 'quantize' && snapId !== 'off') set('qGrid', snapId);
    if (id === 'snapToScale' && scaleId) { set('sclRoot', scaleRoot); set('sclScale', scaleId); }
    setKind(id);
  };

  const apply = () => { if (kind) onApply(buildOp(kind, p)); close(); };
  const dice = () => set('rndSeed', Math.floor(Math.random() * 100000));
  const gridOpts = GRID_OPTIONS.map((g) => ({ id: g.id, name: g.name }));

  const fields = () => {
    switch (kind) {
      case 'quantize': return <>
        <Choice label="Raster" value={p.qGrid} onChange={(v) => set('qGrid', v)} options={gridOpts} />
        <Pct label="Stärke" value={p.qStrength} onChange={(v) => set('qStrength', v)} />
        <Check label="Enden mitziehen" value={p.qEnds} onChange={(v) => set('qEnds', v)} />
      </>;
      case 'arpeggiate': return <>
        <Choice label="Rate" value={p.arpRate} onChange={(v) => set('arpRate', v)} options={gridOpts} />
        <Choice<ArpDirection> label="Richtung" value={p.arpDir} onChange={(v) => set('arpDir', v)} options={[
          { id: 'up', name: 'Aufwärts' }, { id: 'down', name: 'Abwärts' }, { id: 'upDown', name: 'Auf und ab' },
          { id: 'downUp', name: 'Ab und auf' }, { id: 'asPlayed', name: 'Wie gespielt' }, { id: 'random', name: 'Zufällig' },
        ]} />
        <Num label="Oktaven" value={p.arpOct} onChange={(v) => set('arpOct', v)} min={1} max={4} />
        <Pct label="Gate" value={p.arpGate} onChange={(v) => set('arpGate', v)} min={5} />
        {p.arpDir === 'random' && <Num label="Seed" value={p.arpSeed} onChange={(v) => set('arpSeed', v)} min={0} />}
      </>;
      case 'strum': return <>
        <Num label="Abstand" value={p.strumSpread} onChange={(v) => set('strumSpread', v)} min={0} max={96} unit="Ticks" />
        <Choice<Params['strumDir']> label="Richtung" value={p.strumDir} onChange={(v) => set('strumDir', v)} options={[
          { id: 'up', name: 'Tief nach hoch' }, { id: 'down', name: 'Hoch nach tief' }, { id: 'alternate', name: 'Abwechselnd' },
        ]} />
        <Pct label="Velocity sinkt" value={p.strumFall} onChange={(v) => set('strumFall', v)} />
        <Check label="Enden halten" value={p.strumKeep} onChange={(v) => set('strumKeep', v)} />
      </>;
      case 'flam': return <>
        <Num label="Abstand" value={p.flamOffset} onChange={(v) => set('flamOffset', v)} min={1} max={96} unit="Ticks" />
        <Pct label="Velocity" value={p.flamVel} onChange={(v) => set('flamVel', v)} />
        <Num label="Vorschläge" value={p.flamCount} onChange={(v) => set('flamCount', v)} min={1} max={4} />
      </>;
      case 'chop': return <>
        <Choice label="Größe" value={p.chopSize} onChange={(v) => set('chopSize', v)} options={gridOpts} />
        <Pct label="Gate" value={p.chopGate} onChange={(v) => set('chopGate', v)} min={5} />
      </>;
      case 'randomize': return <>
        <Pct label="Velocity" value={p.rndVel} onChange={(v) => set('rndVel', v)} />
        <Num label="Timing" value={p.rndTime} onChange={(v) => set('rndTime', v)} min={0} max={96} unit="Ticks" />
        <Pct label="Pan" value={p.rndPan} onChange={(v) => set('rndPan', v)} />
        <Pct label="Länge" value={p.rndLen} onChange={(v) => set('rndLen', v)} />
        <Row label="Seed">
          <Input
            type="number" aria-label="Seed" className="h-7 w-20 font-mono text-xs tabular-nums" min={0} {...noType}
            value={Number.isFinite(p.rndSeed) ? p.rndSeed : ''}
            onChange={(e) => set('rndSeed', e.target.value === '' ? NaN : Number(e.target.value))}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline" size="icon-sm" aria-label="Neuer Seed" onClick={dice}><Dices /></Button>
            </TooltipTrigger>
            <TooltipContent>Neuer Seed</TooltipContent>
          </Tooltip>
        </Row>
      </>;
      case 'transpose': return <Num label="Halbtöne" value={p.trSemis} onChange={(v) => set('trSemis', v)} min={-48} max={48} />;
      case 'legato': return <Num label="Lücke" value={p.legGap} onChange={(v) => set('legGap', v)} min={0} max={96} unit="Ticks" />;
      case 'snapToScale': return <>
        <Choice label="Grundton" value={String(p.sclRoot)} onChange={(v) => set('sclRoot', Number(v))}
          options={NOTE_NAMES.map((n, i) => ({ id: String(i), name: n }))} />
        <Choice label="Skala" value={p.sclScale} onChange={(v) => set('sclScale', v)} options={SCALES.map((s) => ({ id: s.id, name: s.name }))} />
      </>;
      case 'scaleVelocity': return <>
        <Pct label="Faktor" value={p.velFactor} onChange={(v) => set('velFactor', v)} max={400} />
        <Pct label="Versatz" value={p.velOffset} onChange={(v) => set('velOffset', v)} min={-100} />
      </>;
      default: return null;
    }
  };

  const scope = selected ? `${selected} ausgewählte Noten` : 'alle Noten';

  return (
    <Popover open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="shrink-0 text-xs" aria-label="Werkzeuge für Noten">
              <Wand2 /> <span className="@max-[700px]:hidden">Werkzeuge</span>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Werkzeuge für Noten: Quantisieren, Arpeggio, Zufall …</TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end" className="max-h-(--radix-popover-content-available-height) w-72 gap-1 overflow-y-auto p-1 text-xs"
        onKeyDown={(e) => e.stopPropagation()}
      >
        {!kind ? (
          <>
            <div className="px-2 pt-1 pb-0.5 text-2xs text-muted-foreground">Wirkt auf {scope}</div>
            {GROUPS.map((g, gi) => {
              const items = g.items.filter((it) => !(padMode && it.melodic));
              if (!items.length) return null;
              return (
                <div key={g.label} className="flex flex-col">
                  {gi > 0 && <Separator className="my-1" />}
                  <div className="px-2 py-1 text-2xs font-medium text-muted-foreground">{g.label}</div>
                  {items.map((it) => (
                    <button
                      key={it.id} type="button"
                      className="flex h-7 items-center rounded-sm px-2 text-left text-xs outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent"
                      onClick={() => choose(it.id)}
                    >
                      <span className="flex-1 truncate">{it.label}</span>
                      {!isInstant(it.id) && <ChevronRight className="size-3.5 text-muted-foreground" />}
                    </button>
                  ))}
                </div>
              );
            })}
          </>
        ) : (
          <form className="flex flex-col gap-3 p-2" onSubmit={(e) => { e.preventDefault(); apply(); }}>
            <div className="text-[13px] font-medium">{ALL_ITEMS.find((it) => it.id === kind)?.label}</div>
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">{fields()}</div>
            <div className="flex items-center gap-1">
              <span className="mr-auto text-2xs text-muted-foreground">{scope}</span>
              <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={() => setKind(null)}>
                <ChevronLeft /> Zurück
              </Button>
              <Button type="submit" size="sm" className="text-xs">Anwenden</Button>
            </div>
          </form>
        )}
      </PopoverContent>
    </Popover>
  );
}
