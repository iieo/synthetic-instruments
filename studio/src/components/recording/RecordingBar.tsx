'use client';

import { useEffect } from 'react';
import { Headphones, Mic, MicOff, X } from 'lucide-react';
import {
  armedTrackId, disableInput, enableInput, listInputDevices, setCountIn, setInputDevice, setMonitoring, useRecording,
} from '@/lib/audio/recording';
import { useTransport } from '@/lib/audio/Transport';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import PunchRange from './PunchRange';
import RecordNowButton from './RecordNowButton';
import VocalSetup from './VocalSetup';

const DEFAULT_DEVICE = '__default';

function levelDb(level: number) {
  return level > 0 ? 20 * Math.log10(level) : -Infinity;
}

/** 0..100 % for a -60..0 dBFS bar. */
function levelPct(level: number) {
  return Math.max(0, Math.min(1, (levelDb(level) + 60) / 60)) * 100;
}

const levelColor = (level: number) => (level >= 0.99 ? 'bg-destructive' : level > 0.5 ? 'bg-channel-solo' : 'bg-success');

function useArmedName() {
  return useStudio((s) => {
    const armed = armedTrackId(s.project);
    return s.project.mixer.tracks.find((t) => t.id === armed)?.name ?? 'Master';
  });
}

/** Input device, input on/off with level, monitoring and count-in. The Record button lives in the transport bar. */
export function RecordingPanel() {
  const r = useRecording();
  const countIn = useTransport((s) => s.countIn);
  const recording = useTransport((s) => s.recording);
  const armedName = useArmedName();

  useEffect(() => {
    // Device ids without labels until the microphone was allowed; this never asks for permission.
    void listInputDevices().catch(() => {});
    const onChange = () => void listInputDevices().catch(() => {});
    navigator.mediaDevices?.addEventListener?.('devicechange', onChange);
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', onChange);
  }, []);

  const db = levelDb(r.level);

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Aufnahme</span>
        <span className={cn('truncate text-xs', r.capturing ? 'animate-pulse text-destructive' : recording ? 'text-destructive' : 'text-muted-foreground')}>
          {r.capturing ? `Nimmt auf in ${armedName}` : recording ? `Bereit: ${armedName}` : `Ziel: ${armedName}`}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label className="text-xs text-muted-foreground">Eingangsgerät</Label>
        <Select value={r.deviceId ?? DEFAULT_DEVICE} onValueChange={(v) => void setInputDevice(v === DEFAULT_DEVICE ? null : v)}>
          <SelectTrigger size="sm" className="w-full text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT_DEVICE} className="text-xs">Standardeingang</SelectItem>
            {r.devices.filter((d) => d.id && d.id !== 'default').map((d) => (
              <SelectItem key={d.id} value={d.id} className="text-xs">{d.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={r.inputEnabled ? 'destructive' : 'outline'}
          disabled={r.opening}
          className="w-32 shrink-0 text-xs"
          onClick={() => (r.inputEnabled ? disableInput() : void enableInput())}
        >
          {r.inputEnabled ? <Mic /> : <MicOff />}
          {r.opening ? 'Öffne …' : r.inputEnabled ? 'Eingang an' : 'Eingang öffnen'}
        </Button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="relative h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Eingangspegel" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Number.isFinite(db) ? Math.round(db) : -60}>
            <div className={cn('absolute inset-y-0 left-0 transition-[width] duration-100', levelColor(r.level))} style={{ width: `${r.inputEnabled ? levelPct(r.level) : 0}%` }} />
          </div>
          <span className="font-mono text-2xs text-muted-foreground tabular-nums">
            {r.inputEnabled ? `${Number.isFinite(db) ? db.toFixed(1) : '-inf'} dBFS` : 'Eingang aus'}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="rec-monitor" className="flex flex-col items-start gap-0.5 text-xs">
          <span className="flex items-center gap-1.5"><Headphones className="size-3.5" /> Mithören</span>
          <span className="text-2xs font-normal text-muted-foreground">Über {armedName} mit Effekten. Besser mit Kopfhörern.</span>
        </Label>
        <Switch id="rec-monitor" checked={r.monitoring} onCheckedChange={(v) => setMonitoring(v)} />
      </div>

      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs">Vorzähler</Label>
        <Select value={String(countIn)} onValueChange={(v) => setCountIn(Number(v))}>
          <SelectTrigger size="sm" className="w-28 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="0" className="text-xs">Aus</SelectItem>
            <SelectItem value="1" className="text-xs">1 Takt</SelectItem>
            <SelectItem value="2" className="text-xs">2 Takte</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <PunchRange />

      <p className="text-2xs text-muted-foreground">Aufgenommen wird auf die scharf geschaltete Spur (Mikrofon-Knopf im Kanalzug), sonst auf eine neue Spur „Aufnahme“. Jeder Take landet als Clip in der Playlist und lässt sich dort verschieben. Aufnahme während der Wiedergabe steigt sofort ein, erneutes Drücken hört auf.</p>
      <div className="-mx-2"><RecordNowButton /></div>

      {r.error && (
        <div className="flex items-start gap-1.5 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">
          <span className="min-w-0 flex-1">{r.error}</span>
          <Button variant="ghost" size="icon-xs" aria-label="Meldung schließen" onClick={() => useRecording.setState({ error: null })}><X /></Button>
        </div>
      )}

      <VocalSetup />
    </div>
  );
}

/** Mic button for the mixer head: opens the recording panel, shows the input level while the input is open. */
export default function RecordingBar() {
  const enabled = useRecording((s) => s.inputEnabled);
  const level = useRecording((s) => s.level);
  const capturing = useRecording((s) => s.capturing);
  const error = useRecording((s) => s.error);
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant={enabled ? 'secondary' : 'ghost'}
              size="sm"
              className={cn('relative shrink-0 gap-1.5 overflow-hidden text-xs', capturing && 'text-destructive', error && 'text-destructive')}
              aria-label="Aufnahme und Eingang"
            >
              {enabled ? <Mic /> : <MicOff />}
              <span className="@max-[560px]:hidden">Aufnahme</span>
              {enabled && (
                <span className="absolute inset-x-1 bottom-0.5 h-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className={cn('block h-full transition-[width] duration-100', levelColor(level))} style={{ width: `${levelPct(level)}%` }} />
                </span>
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent className="text-xs">{error ?? (enabled ? 'Eingang offen. Gerät, Mithören, Vorzähler' : 'Eingang, Mithören und Vorzähler')}</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" className="max-h-(--radix-popover-content-available-height) w-80 overflow-y-auto p-3">
        <RecordingPanel />
      </PopoverContent>
    </Popover>
  );
}
