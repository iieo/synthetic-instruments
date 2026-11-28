'use client';

import { ArrowLeft, ArrowRight, Eraser, FlipHorizontal2, Grid3x3, Piano, Sparkles, SquareCheck, SquareX } from 'lucide-react';
import type { AiScope } from '@/lib/ai/ui';
import { useStudio } from '@/lib/store';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { aiKeyHint, openInlineAt, type Point } from '../pianoroll/AiMenu';
import { kbd, kbdAll } from '../shell/shortcuts';
import { invertChannelSteps } from './ChannelMenu';
import { openInPianoRoll } from './nav';

export interface StepMenuAt extends Point {
  /** The step under the pointer; undefined for the row background. */
  step?: number;
}

/** Menu of a row's step area at a viewport position (right-click on a step without dragging, or on the row background). */
export default function StepMenu({ at, channelId, patternId, onClose }: { at: StepMenuAt; channelId: string; patternId: string; onClose: () => void }) {
  const a = () => useStudio.getState();
  const state = a();
  const name = state.project.channels.find((c) => c.id === channelId)?.name ?? 'Channel';
  const stepOn = at.step !== undefined && !!state.project.patterns.find((p) => p.id === patternId)?.data[channelId]?.steps[at.step]?.on;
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
          {name}{at.step !== undefined ? `, Step ${at.step + 1}` : ''}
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
