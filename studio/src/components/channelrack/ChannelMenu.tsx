'use client';

import { useRef, type ReactNode } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Eraser, Grid3x3, Headphones, Pencil, Piano, Settings2, Sparkles, Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { askAi } from '@/lib/ai/ask';
import type { AiScope } from '@/lib/ai/ui';
import { getEngine } from '@/lib/audio/engine';
import { getInstrument } from '@/lib/engine/manifest';
import { useStudio } from '@/lib/store';
import { useSession } from '@/lib/store/session';
import {
  ContextMenu, ContextMenuContent, ContextMenuGroup, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator,
  ContextMenuShortcut, ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { aiKeyHint, openInlineAt, type Point } from '../pianoroll/AiMenu';
import { openInPianoRoll } from './nav';

const mac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const keyLabel = {
  alt: () => (mac() ? '⌥' : 'Alt+'),
  shift: () => (mac() ? '⇧' : 'Umschalt+'),
  del: () => (mac() ? '⌦' : 'Entf'),
};

/** Removes a channel and offers to undo it. */
export function removeChannelWithUndo(id: string) {
  const a = useStudio.getState();
  const name = a.project.channels.find((c) => c.id === id)?.name ?? 'Channel';
  useSession.getState().selectChannel(null);
  a.removeChannel(id);
  toast(`„${name}“ gelöscht`, { action: { label: 'Rückgängig', onClick: () => useStudio.getState().undo() } });
}

/** Right-click menu of a channel, attached to its name button (`children`). */
export default function ChannelMenu({ channelId: id, patternId, onRename, onOptions, children }: {
  channelId: string; patternId: string; onRename: (id: string) => void; onOptions: (id: string) => void; children: ReactNode;
}) {
  const at = useRef<Point | null>(null);
  const a = () => useStudio.getState();
  const channel = () => a().project.channels.find((c) => c.id === id);
  const index = () => a().project.channels.findIndex((c) => c.id === id);
  const name = () => channel()?.name ?? 'Channel';
  const drums = () => { const ch = channel(); return !!(ch && (ch.pad || getInstrument(ch.instrumentId)?.pads?.length)); };
  const scope: AiScope = { kind: 'channel', channelId: id, patternId };
  const item = 'h-7 text-xs';

  return (
    <ContextMenu
      onOpenChange={(open) => { if (open) useSession.getState().selectChannel(id); }}
    >
      <ContextMenuTrigger asChild onContextMenu={(e) => { at.current = { x: e.clientX, y: e.clientY }; }}>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-56" onCloseAutoFocus={(e) => e.preventDefault()}>
        <ContextMenuLabel className="max-w-64 truncate text-2xs">{name()}</ContextMenuLabel>
        <ContextMenuGroup>
          <ContextMenuItem className={item} onSelect={() => openInlineAt(scope, name(), at.current)}>
            <Sparkles className="text-primary" /> Mit KI bearbeiten …
            <ContextMenuShortcut className="text-2xs">{aiKeyHint()}</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem
            className={item}
            onSelect={() => askAi(`Schreibe im aktuellen Pattern ${drums() ? 'einen Rhythmus' : 'eine Stimme'} für „${name()}“, passend zu Tempo, Tonart und den anderen Channels.`, scope)}
          >
            <Sparkles className="text-primary" /> Pattern für diesen Sound erzeugen
          </ContextMenuItem>
          <ContextMenuItem
            className={item}
            onSelect={() => askAi(`Passe den Klang von „${name()}“ an den Rest des Songs an: Instrument-Optionen, Lautstärke, Panorama und Effekte auf seiner Mixer-Spur.`, scope)}
          >
            <Sparkles className="text-primary" /> Klang passend machen
          </ContextMenuItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuGroup>
          <ContextMenuItem className={item} onSelect={() => openInPianoRoll(id)}>
            <Piano /> In Piano Roll öffnen
          </ContextMenuItem>
          <ContextMenuItem className={item} onSelect={() => onOptions(id)}>
            <Settings2 /> Optionen …
          </ContextMenuItem>
          <ContextMenuItem className={item} onSelect={() => void getEngine().previewChannel(id).catch(() => {})}>
            <Headphones /> Vorhören
          </ContextMenuItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuSub>
          <ContextMenuSubTrigger className={item}><Grid3x3 /> Steps</ContextMenuSubTrigger>
          <ContextMenuSubContent className="min-w-56">
            <ContextMenuItem className={item} onSelect={() => a().fillSteps(patternId, id, 2)}>Jeden 2. Step füllen</ContextMenuItem>
            <ContextMenuItem className={item} onSelect={() => a().fillSteps(patternId, id, 4)}>Jeden 4. Step füllen</ContextMenuItem>
            <ContextMenuItem className={item} onSelect={() => a().fillSteps(patternId, id, 8)}>Jeden 8. Step füllen</ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem className={item} onSelect={() => a().rotateSteps(patternId, id, -1)}>
              <ArrowLeft /> Nach links schieben
              <ContextMenuShortcut className="text-2xs">{keyLabel.shift()}←</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem className={item} onSelect={() => a().rotateSteps(patternId, id, 1)}>
              <ArrowRight /> Nach rechts schieben
              <ContextMenuShortcut className="text-2xs">{keyLabel.shift()}→</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem className={item} onSelect={() => a().clearChannelInPattern(patternId, id)}>
              <Eraser /> Leeren
              <ContextMenuShortcut className="text-2xs">{keyLabel.alt()}{keyLabel.del()}</ContextMenuShortcut>
            </ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSub>
          <ContextMenuSubTrigger className={item}><Pencil /> Channel</ContextMenuSubTrigger>
          <ContextMenuSubContent className="min-w-56">
            <ContextMenuItem className={item} onSelect={() => onRename(id)}><Pencil /> Umbenennen</ContextMenuItem>
            <ContextMenuItem
              className={item}
              onSelect={() => { const nid = a().cloneChannel(id); if (nid) useSession.getState().selectChannel(nid); }}
            >
              <Copy /> Klonen
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem className={item} onSelect={() => a().moveChannel(id, Math.max(0, index() - 1))}>
              <ArrowUp /> Nach oben
              <ContextMenuShortcut className="text-2xs">{keyLabel.alt()}↑</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem className={item} onSelect={() => a().moveChannel(id, index() + 1)}>
              <ArrowDown /> Nach unten
              <ContextMenuShortcut className="text-2xs">{keyLabel.alt()}↓</ContextMenuShortcut>
            </ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuItem className={item} variant="destructive" onSelect={() => removeChannelWithUndo(id)}>
          <Trash2 /> Löschen
          <ContextMenuShortcut className="text-2xs">{keyLabel.del()}</ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
