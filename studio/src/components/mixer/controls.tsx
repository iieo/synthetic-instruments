'use client';

import type { CSSProperties } from 'react';
import { Fader, FaderRange, FaderScale, FaderThumb, FaderTrack } from '@/components/ui/fader';
import { Knob } from '@/components/ui/knob';
import {
  LevelMeter, LevelMeterBar, LevelMeterChannel, LevelMeterChannels, LevelMeterHold, LevelMeterTrack,
} from '@/components/ui/level-meter';
import { cn } from '@/lib/utils';
import type { Id } from '@/lib/model/types';
import { dbToGain, gainToDb } from './frame';
import { trackMeterSource } from './meter';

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
}

/** audiocn knob sized for dense rows: drag vertically, Shift fine, double-click or Alt-click resets. */
export function MiniKnob({ value, min, max, defaultValue, onChange, label, step, scale = 'linear', bipolar, format, size = 26, className }: MiniKnobProps) {
  const s = step ?? (scale === 'log' ? 0.01 : (max - min) / 1000);
  return (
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
