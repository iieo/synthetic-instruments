'use client';

import type { CSSProperties, ReactNode } from 'react';
import { Activity, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuShortcut, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Fader, FaderRange, FaderScale, FaderThumb, FaderTrack } from '@/components/ui/fader';
import { Knob } from '@/components/ui/knob';
import {
  LevelMeter, LevelMeterBar, LevelMeterChannel, LevelMeterChannels, LevelMeterHold, LevelMeterTrack,
} from '@/components/ui/level-meter';
import { cn } from '@/lib/utils';
import type { Id, ParamPath } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { createAutomationClip } from '../playlist/AutomationMenu';
import { paramInfo } from '../playlist/automationTargets';
import { useWindows } from '../shell/windows';
import { dbToGain, gainToDb } from './frame';
import { trackMeterSource } from './meter';

// ---------- right-click menu of a control ----------

export interface ValueMenuItem {
  label: string;
  /** Value shown on the right, e.g. "-1,9 dB". */
  hint?: string;
  onSelect: () => void;
}

/** Places a 4-bar automation clip for `path` at the playhead (same logic as the Playlist's automation menu). */
export function automateParam(path: ParamPath) {
  const info = paramInfo(useStudio.getState().project, path);
  createAutomationClip(info);
  toast(`Automation-Clip „${info.label}“ angelegt`, {
    action: { label: 'Playlist zeigen', onClick: () => useWindows.getState().open('playlist') },
  });
}

/** Right-click menu around a control: reset entries and, with `automation`, "Automation-Clip erstellen". */
export function ValueMenu({ label, items, automation, className, title, children }: {
  label?: string; items: ValueMenuItem[]; automation?: ParamPath; className?: string; title?: string; children: ReactNode;
}) {
  return (
    <ContextMenu modal={false}>
      <ContextMenuTrigger asChild>
        <div className={className} title={title}>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-52" onCloseAutoFocus={(e) => e.preventDefault()}>
        {label && <ContextMenuLabel className="max-w-64 truncate text-2xs text-muted-foreground">{label}</ContextMenuLabel>}
        {items.map((it) => (
          <ContextMenuItem key={it.label} className="h-7 text-xs" onSelect={it.onSelect}>
            <RotateCcw /> {it.label}
            {it.hint && <ContextMenuShortcut className="text-2xs tracking-normal">{it.hint}</ContextMenuShortcut>}
          </ContextMenuItem>
        ))}
        {automation && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem className="h-7 text-xs" onSelect={() => automateParam(automation)}>
              <Activity /> Automation-Clip erstellen
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

// ---------- knob ----------

export interface MiniKnobProps {
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  onChange: (v: number) => void;
  label: string;
  step?: number;
  scale?: 'linear' | 'log';
  /** Bipolar knobs (pan, gain) draw the arc from 0. */
  bipolar?: boolean;
  format?: (v: number) => string;
  /** Diameter in px. */
  size?: number;
  className?: string;
  /** Automation target for "Automation-Clip erstellen" in the right-click menu. */
  automation?: ParamPath;
}

/** audiocn knob sized for dense rows: drag vertically, Shift fine, double-click or Alt-click resets, right-click: menu. */
export function MiniKnob({ value, min, max, defaultValue, onChange, label, step, scale = 'linear', bipolar, format, size = 26, className, automation }: MiniKnobProps) {
  const s = step ?? (scale === 'log' ? 0.01 : (max - min) / 1000);
  return (
    <ValueMenu
      label={label} className="inline-flex" automation={automation}
      items={[{ label: 'Auf Standard zurücksetzen', hint: format ? format(defaultValue) : undefined, onSelect: () => onChange(defaultValue) }]}
    >
      <Knob
        value={Math.max(min, Math.min(max, value))}
        min={min}
        max={max}
        step={s}
        largeStep={(max - min) / 10}
        scale={scale}
        resetValue={defaultValue}
        origin={bipolar ? 0 : undefined}
        format={format}
        aria-label={label}
        onValueChange={(v) => onChange(v)}
        className={cn('gap-0', className)}
        style={{ '--knob-size': `${size}px` } as CSSProperties}
      />
    </ValueMenu>
  );
}

// ---------- fader ----------

/** Fader top in dB: the model allows a gain up to 1.25. */
export const FADER_MAX_DB = gainToDb(1.25);
const FADER_MIN_DB = -60;

/** Volume fader in dB on a linear gain (0..1.25). Double-click on the cap: 0 dB. Alt-drag: fine. */
export function StripFader({ gain, onChange, height, label }: { gain: number; onChange: (gain: number) => void; height: number; label: string }) {
  const db = gain > 0 ? Math.max(FADER_MIN_DB, Math.min(FADER_MAX_DB, gainToDb(gain))) : -Infinity;
  return (
    <Fader
      orientation="vertical"
      size="sm"
      variant="console"
      min={FADER_MIN_DB}
      max={FADER_MAX_DB}
      taper="audio"
      silenceAtMin
      allowWheel
      value={db}
      aria-label={label}
      onValueChange={(d) => onChange(d === -Infinity ? 0 : Math.min(1.25, dbToGain(d)))}
      className="min-h-0 gap-0.5"
      style={{ height }}
    >
      <FaderScale className="**:text-2xs" ticks={[0, -6, -12, -24, -48]} />
      <FaderTrack>
        <FaderRange className="bg-primary/70" />
        <FaderThumb />
      </FaderTrack>
    </Fader>
  );
}

// ---------- stereo meter ----------

/** Stereo peak meter with an RMS layer behind it and peak hold, fed by the track's analysers. */
export function StripMeter({ trackId, height }: { trackId: Id; height: number }) {
  return (
    <LevelMeter
      source={trackMeterSource(trackId)}
      orientation="vertical"
      size="sm"
      channelCount={2}
      minDb={-60}
      maxDb={6}
      className="min-h-0 shrink-0"
      style={{ height }}
      aria-label="Pegel L/R"
    >
      <LevelMeterChannels className="[--meter-gap:2px]">
        {[0, 1].map((i) => (
          <LevelMeterChannel key={i} index={i}>
            <LevelMeterTrack className="rounded-sm">
              <LevelMeterBar measure="rms" className="opacity-50" />
              <LevelMeterBar />
              <LevelMeterHold />
            </LevelMeterTrack>
          </LevelMeterChannel>
        ))}
      </LevelMeterChannels>
    </LevelMeter>
  );
}
