'use client';

import {
  ArrowDown, ArrowUp, ChevronsDown, ChevronsUp, ClipboardPaste, Copy, CopyPlus, Gauge, Magnet, MousePointerClick,
  Music2, Scissors, Sparkles, Spline, Trash2, Volume2, VolumeX, Wrench, type LucideIcon,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { isTextInput, kbd, kbdAll } from '../shell/shortcuts';
import { aiKeyHint, type AiItem } from './AiMenu';
import type { Tool } from './state';

export interface NoteMenuActions {
  copy: () => void;
  cut: () => void;
  duplicate: () => void;
  paste: () => void;
  quantize: () => void;
  velocity: (v: number) => void;
  mute: (on: boolean) => void;
  slide: (on: boolean) => void;
  transpose: (semitones: number) => void;
  remove: () => void;
  selectAll: () => void;
  setTool: (t: Tool) => void;
}

export interface NoteMenuState {
  x: number;
  y: number;
  /** 'notes': at a (selected) note; 'empty': on free grid space. */
  mode: 'notes' | 'empty';
  header: string;
  ai: AiItem[];
}

const VELOCITIES = [25, 50, 75, 100];
const item = 'h-7 text-xs';

function Hint({ children }: { children: string }) {
  return children ? <DropdownMenuShortcut className="pl-4 text-2xs tracking-normal">{children}</DropdownMenuShortcut> : null;
}

/** Right-click menu of the piano roll grid, opened from code at a viewport position (invisible fixed anchor). */
export default function NoteMenu({
  menu, actions, padMode, canPaste, hasNotes, allMuted, allSlide, tool, tools, onClose, onRefocus,
}: {
  menu: NoteMenuState;
  actions: NoteMenuActions;
  padMode: boolean;
  canPaste: boolean;
  hasNotes: boolean;
  allMuted: boolean;
  allSlide: boolean;
  tool: Tool;
  tools: { id: Tool; label: string; icon: LucideIcon }[];
  onClose: () => void;
  onRefocus: () => void;
}) {
  const at = { x: menu.x, y: menu.y };
  const tr = kbdAll('pr:transpose'), oct = kbdAll('pr:octave');

  return (
    <DropdownMenu open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: menu.x, top: menu.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start" sideOffset={2} className="w-auto min-w-56 max-w-72" aria-label="Piano-Roll-Menü"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          // An AI item may have opened the inline prompt; its text field keeps the focus.
          if (!isTextInput(document.activeElement)) onRefocus();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <DropdownMenuLabel className="max-w-64 truncate text-2xs">{menu.header}</DropdownMenuLabel>
        {menu.ai.length > 0 && (
          <>
            <DropdownMenuGroup>
              {menu.ai.map((it) => (
                <DropdownMenuItem key={it.label} className={item} title={it.title} onSelect={() => it.run(at)}>
                  <Sparkles className="text-primary" />
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.shortcut && <Hint>{aiKeyHint()}</Hint>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}

        {menu.mode === 'notes' ? (
          <>
            <DropdownMenuGroup>
              <DropdownMenuItem className={item} onSelect={actions.copy}><Copy /> Kopieren<Hint>{kbd('pr:copy')}</Hint></DropdownMenuItem>
              <DropdownMenuItem className={item} onSelect={actions.cut}><Scissors /> Ausschneiden<Hint>{kbd('pr:cut')}</Hint></DropdownMenuItem>
              <DropdownMenuItem className={item} onSelect={actions.duplicate}><CopyPlus /> Duplizieren<Hint>{kbd('pr:duplicate')}</Hint></DropdownMenuItem>
              <DropdownMenuItem className={item} disabled={!canPaste} onSelect={actions.paste}>
                <ClipboardPaste /> Einfügen<Hint>{kbd('pr:paste')}</Hint>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem className={item} onSelect={actions.quantize}><Magnet /> Quantisieren<Hint>{kbd('pr:quantize')}</Hint></DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className={item}><Gauge /> Velocity</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-36">
                  {VELOCITIES.map((v) => (
                    <DropdownMenuItem key={v} className={item} onSelect={() => actions.velocity(v / 100)}>{v} %</DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem className={item} onSelect={() => actions.mute(!allMuted)}>
                {allMuted ? <Volume2 /> : <VolumeX />} {allMuted ? 'Stumm aufheben' : 'Stummschalten'}<Hint>{kbd('pr:mute')}</Hint>
              </DropdownMenuItem>
              {!padMode && (
                <DropdownMenuItem className={item} onSelect={() => actions.slide(!allSlide)}>
                  <Spline /> {allSlide ? 'Slide entfernen' : 'Slide setzen'}<Hint>{kbd('pr:slide')}</Hint>
                </DropdownMenuItem>
              )}
              {!padMode && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className={item}><Music2 /> Transponieren</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="min-w-48">
                    <DropdownMenuItem className={item} onSelect={() => actions.transpose(1)}><ArrowUp /> Halbton höher<Hint>{tr[0] ?? ''}</Hint></DropdownMenuItem>
                    <DropdownMenuItem className={item} onSelect={() => actions.transpose(-1)}><ArrowDown /> Halbton tiefer<Hint>{tr[1] ?? ''}</Hint></DropdownMenuItem>
                    <DropdownMenuItem className={item} onSelect={() => actions.transpose(12)}><ChevronsUp /> Oktave höher<Hint>{oct[0] ?? ''}</Hint></DropdownMenuItem>
                    <DropdownMenuItem className={item} onSelect={() => actions.transpose(-12)}><ChevronsDown /> Oktave tiefer<Hint>{oct[1] ?? ''}</Hint></DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem className={item} variant="destructive" onSelect={actions.remove}>
              <Trash2 /> Löschen<Hint>{kbd('pr:delete')}</Hint>
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuGroup>
            <DropdownMenuItem className={item} disabled={!canPaste} onSelect={actions.paste}>
              <ClipboardPaste /> Hier einfügen<Hint>{kbd('pr:paste')}</Hint>
            </DropdownMenuItem>
            <DropdownMenuItem className={item} disabled={!hasNotes} onSelect={actions.selectAll}>
              <MousePointerClick /> Alles auswählen<Hint>{kbd('pr:selectAll')}</Hint>
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className={item}><Wrench /> Werkzeug</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="min-w-44">
                {tools.map((t) => (
                  <DropdownMenuItem
                    key={t.id} className={cn(item, t.id === tool && 'font-medium')} aria-current={t.id === tool || undefined}
                    onSelect={() => actions.setTool(t.id)}
                  >
                    <t.icon className={t.id === tool ? 'text-primary' : undefined} /> {t.label}<Hint>{kbd(`pr:tool:${t.id}`)}</Hint>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
