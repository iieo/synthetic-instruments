'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, ChevronsUp, Eraser, FlipHorizontal2, Grid3x3, Music, Piano, RotateCcw, Sparkles, SquareCheck, SquareX } from 'lucide-react';
import { getEngine } from '@/lib/audio/engine';
import { noteName } from '@/lib/music/theory';
import type { AiScope } from '@/lib/ai/ui';
import { useStudio } from '@/lib/store';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
  DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { aiKeyHint, openInlineAt, type Point } from '../pianoroll/AiMenu';
import { kbd, kbdAll } from '../shell/shortcuts';
import { invertChannelSteps } from './ChannelMenu';
import { openInPianoRoll } from './nav';
import { pitchInfo, setStepMidi } from './pitch';

export interface StepMenuAt extends Point {
  /** The step under the pointer; undefined for the row background. */
  step?: number;
}

/** Menu of a row's step area at a viewport position (right-click on a step without dragging, or on the row background). */
export default function StepMenu({ at, channelId, patternId, onClose }: { at: StepMenuAt; channelId: string; patternId: string; onClose: () => void }) {
  const a = () => useStudio.getState();
  const project = useStudio((s) => s.project);
  const channel = project.channels.find((c) => c.id === channelId);
  const name = channel?.name ?? 'Channel';
  const step = at.step !== undefined ? project.patterns.find((p) => p.id === patternId)?.data[channelId]?.steps[at.step] : undefined;
  const stepOn = !!step?.on;
  const pitch = channel ? pitchInfo(channel) : null;
  const midi = step?.midi ?? channel?.rootMidi ?? 60;
  const pitchable = !!channel && !!pitch?.pitched && at.step !== undefined;
  const setMidi = (m: number) => {
    if (!channel || at.step === undefined) return;
    if (!stepOn) a().setStep(patternId, channelId, at.step, true);
    const v = setStepMidi(patternId, channel, at.step, m);
    void getEngine().previewChannel(channelId, v, step?.velocity ?? 0.8).catch(() => {});
  };
  const octave = Math.floor(midi / 12) * 12;
  const scope: AiScope = { kind: 'channel', channelId, patternId };
  const item = 'h-7 text-xs';
  const hint = (s: string) => <DropdownMenuShortcut className="text-2xs tracking-normal">{s}</DropdownMenuShortcut>;

  return (
    <DropdownMenu open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: at.x, top: at.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start" sideOffset={2} className="min-w-56"
        onCloseAutoFocus={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <DropdownMenuLabel className="max-w-64 truncate text-2xs">
          {name}{at.step !== undefined ? `, Step ${at.step + 1}` : ''}{pitchable && stepOn ? `, ${noteName(midi)}` : ''}
        </DropdownMenuLabel>
        <DropdownMenuItem className={item} onSelect={() => openInlineAt(scope, name, at)}>
          <Sparkles className="text-primary" /> Mit KI bearbeiten …
          {hint(aiKeyHint())}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {at.step !== undefined && (
          <>
            <DropdownMenuItem className={item} onSelect={() => a().setStep(patternId, channelId, at.step!, !stepOn)}>
              {stepOn ? <SquareX /> : <SquareCheck />} {stepOn ? 'Step löschen' : 'Step setzen'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {pitchable && channel && pitch && (
          <>
            <DropdownMenuItem className={item} disabled={midi >= pitch.hi} onSelect={(e) => { e.preventDefault(); setMidi(midi + 1); }}>
              <ArrowUp /> Halbton höher {hint('Mausrad')}
            </DropdownMenuItem>
            <DropdownMenuItem className={item} disabled={midi <= pitch.lo} onSelect={(e) => { e.preventDefault(); setMidi(midi - 1); }}>
              <ArrowDown /> Halbton tiefer {hint('Mausrad')}
            </DropdownMenuItem>
            <DropdownMenuItem className={item} disabled={midi + 12 > pitch.hi} onSelect={(e) => { e.preventDefault(); setMidi(midi + 12); }}>
              <ChevronsUp /> Oktave höher {hint('⇧ Mausrad')}
            </DropdownMenuItem>
            <DropdownMenuItem className={item} disabled={midi - 12 < pitch.lo} onSelect={(e) => { e.preventDefault(); setMidi(midi - 12); }}>
              <ChevronsDown /> Oktave tiefer {hint('⇧ Mausrad')}
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className={item}><Music /> Tonhöhe wählen</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 min-w-32 overflow-y-auto">
                <DropdownMenuRadioGroup value={String(midi)} onValueChange={(v) => setMidi(Number(v))}>
                  {Array.from({ length: 12 }, (_, k) => octave + k).filter((m) => m >= pitch.lo && m <= pitch.hi).map((m) => (
                    <DropdownMenuRadioItem key={m} value={String(m)} className="h-7 font-mono text-xs" onSelect={(e) => e.preventDefault()}>
                      {noteName(m)}{m === channel.rootMidi ? <span className="ml-auto pl-3 font-sans text-2xs text-muted-foreground">Grundton</span> : null}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {midi !== channel.rootMidi && (
              <DropdownMenuItem className={item} onSelect={() => setMidi(channel.rootMidi)}>
                <RotateCcw /> Auf Grundton {noteName(channel.rootMidi)}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
          </>
        )}
        {[2, 4, 8].map((n) => (
          <DropdownMenuItem key={n} className={item} onSelect={() => a().fillSteps(patternId, channelId, n)}>
            <Grid3x3 /> Jeden {n}. Step füllen
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem className={item} onSelect={() => a().rotateSteps(patternId, channelId, -1)}>
          <ArrowLeft /> Nach links schieben {hint(kbdAll('cr:rotate')[0])}
        </DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => a().rotateSteps(patternId, channelId, 1)}>
          <ArrowRight /> Nach rechts schieben {hint(kbdAll('cr:rotate')[1])}
        </DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => invertChannelSteps(patternId, channelId)}>
          <FlipHorizontal2 /> Invertieren
        </DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => a().clearChannelInPattern(patternId, channelId)}>
          <Eraser /> Leeren {hint(kbd('cr:clear'))}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className={item} onSelect={() => openInPianoRoll(channelId)}>
          <Piano /> In Piano Roll öffnen {hint(kbd('cr:pianoRoll'))}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
