'use client';

import { useRef } from 'react';
import {
  Check, CircleSlash, ClipboardPaste, Copy, CopyPlus, Grid3x3, ListMusic, LocateFixed, MousePointerClick, Palette,
  Pencil, Piano, Repeat, Rows3, Scissors, Sparkles, Trash2, Unlink, Volume2, VolumeX,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { useTransport } from '@/lib/audio/Transport';
import { PALETTE } from '@/lib/model/defaults';
import type { Id } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { aiKeyHint, type AiItem } from '../pianoroll/AiMenu';
import { isTextInput, kbd } from '../shell/shortcuts';
import { clipLabel } from './ai';
import { hasClipboard } from './clipboard';
import {
  barAt, copySelection, cutSelection, deleteSelection, duplicateSelection, makeUnique, openPattern, paste,
  patternUses, placePattern, seek, selectAll, selectedClips, selectionRange, setLoop, splitByInstrument, toggleMute,
} from './edit';

export interface PlaylistMenuState {
  x: number;
  y: number;
  kind: 'clip' | 'empty' | 'ruler';
  /** Tick under the click, unsnapped. */
  tick: number;
  /** Tick under the click on the grid (paste and place position). */
  snapped: number;
  /** Track index under the click; may be past the last track. */
  track: number;
  clipId?: Id;
  ai: AiItem[];
}

const item = 'h-7 text-xs';

function Hint({ children }: { children: string }) {
  return children ? <DropdownMenuShortcut className="pl-4 text-2xs tracking-normal">{children}</DropdownMenuShortcut> : null;
}

/** Right-click menu of the arrangement (clip, free space, ruler), opened from code at an invisible fixed anchor. */
export default function PlaylistMenu({ menu, onClose, onRefocus, onRename }: {
  menu: PlaylistMenuState;
  onClose: () => void;
  onRefocus: () => void;
  onRename: (patternId: Id) => void;
}) {
  const project = useStudio((s) => s.project);
  const loop = useTransport((s) => s.loop);
  const at = { x: menu.x, y: menu.y };
  const clip = menu.clipId ? project.playlist.clips.find((c) => c.id === menu.clipId) : undefined;
  const pattern = clip?.kind === 'pattern' ? project.patterns.find((p) => p.id === clip.patternId) : undefined;
  const sel = selectedClips();
  const range = selectionRange();
  const bar = barAt(menu.tick);
  const barNo = Math.floor(bar[0] / (bar[1] - bar[0])) + 1;

  let header: string;
  if (menu.kind === 'ruler') header = `Takt ${barNo}`;
  else if (menu.kind === 'clip') {
    const name = pattern?.name ?? (clip?.kind === 'audio' ? project.audioAssets[clip.assetId]?.name ?? 'Audio' : 'Automation');
    header = sel.length > 1 ? `${clipLabel(sel.length)} · ${name}` : name;
  } else {
    header = `${project.playlist.tracks[menu.track]?.name ?? 'Neue Spur'} · Takt ${barNo}`;
  }

  const loopItems = (
    <>
      <DropdownMenuItem className={item} onSelect={() => setLoop(bar)}><Repeat /> Loop auf diesen Takt</DropdownMenuItem>
      {range && <DropdownMenuItem className={item} onSelect={() => setLoop(range)}><Repeat /> Loop auf die Auswahl</DropdownMenuItem>}
    </>
  );

  const aiGroup = menu.ai.length > 0 && (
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
  );

  return (
    <DropdownMenu open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: menu.x, top: menu.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start" sideOffset={2} className="w-auto min-w-56 max-w-72" aria-label="Playlist-Menü"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          // An AI item or "Umbenennen" may have opened a text field; it keeps the focus.
          if (!isTextInput(document.activeElement)) onRefocus();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <DropdownMenuLabel className="max-w-64 truncate text-2xs">{header}</DropdownMenuLabel>

        {menu.kind === 'clip' && clip && (
          <>
            {aiGroup}
            <DropdownMenuGroup>
              {pattern && (
                <DropdownMenuItem className={item} onSelect={() => onRename(pattern.id)}><Pencil /> Pattern umbenennen …</DropdownMenuItem>
              )}
              <DropdownMenuItem className={item} onSelect={duplicateSelection}><CopyPlus /> Duplizieren<Hint>{kbd('pl:duplicate')}</Hint></DropdownMenuItem>
              <DropdownMenuItem className={item} onSelect={copySelection}><Copy /> Kopieren<Hint>{kbd('pl:copy')}</Hint></DropdownMenuItem>
              <DropdownMenuItem className={item} onSelect={cutSelection}><Scissors /> Ausschneiden<Hint>{kbd('pl:cut')}</Hint></DropdownMenuItem>
              <DropdownMenuItem className={item} disabled={!hasClipboard()} onSelect={() => paste()}>
                <ClipboardPaste /> Einfügen<Hint>{kbd('pl:paste')}</Hint>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {pattern && (
                <>
                  <DropdownMenuItem className={item} onSelect={() => openPattern(pattern.id, 'pianoRoll')}><Piano /> In Piano Roll öffnen</DropdownMenuItem>
                  <DropdownMenuItem className={item} onSelect={() => openPattern(pattern.id, 'channelRack')}><Grid3x3 /> Im Channel Rack öffnen</DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem className={item} onSelect={() => toggleMute(sel)}>
                {sel.length && sel.every((c) => c.mute) ? <><Volume2 /> Stumm aufheben</> : <><VolumeX /> Stummschalten</>}
                <Hint>{kbd('pl:mute')}</Hint>
              </DropdownMenuItem>
              {pattern && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className={item}><Palette /> Farbe</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="grid grid-cols-5 gap-1 p-1.5">
                    {PALETTE.map((c) => (
                      <DropdownMenuItem
                        key={c} aria-label={`Farbe ${c}`} className="grid size-6 place-items-center p-0" style={{ background: c }}
                        onSelect={() => useStudio.getState().updatePattern(pattern.id, { color: c })}
                      >
                        {c === pattern.color && <Check className="size-3.5 text-black" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              {pattern && (
                <DropdownMenuItem
                  className={item} disabled={patternUses(pattern.id) < 2}
                  title={patternUses(pattern.id) < 2 ? 'Nur dieser Clip spielt das Pattern' : 'Der Clip bekommt eine eigene Kopie des Patterns'}
                  onSelect={() => makeUnique(clip.id)}
                >
                  <Unlink /> Clip einzigartig machen
                </DropdownMenuItem>
              )}
              {pattern && (
                <DropdownMenuItem
                  className={item} title="Jedes Instrument bekommt eine eigene Spur, benannt wie sein Channel"
                  onSelect={() => splitByInstrument(sel.filter((c) => c.kind === 'pattern').map((c) => c.id))}
                >
                  <Rows3 /> Nach Instrumenten aufteilen
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem className={item} variant="destructive" onSelect={deleteSelection}>
              <Trash2 /> Löschen<Hint>{kbd('pl:delete')}</Hint>
            </DropdownMenuItem>
          </>
        )}

        {menu.kind === 'empty' && (
          <>
            {aiGroup}
            <DropdownMenuGroup>
              <DropdownMenuItem className={item} disabled={!hasClipboard()} onSelect={() => paste(menu.snapped, menu.track)}>
                <ClipboardPaste /> Hier einfügen<Hint>{kbd('pl:paste')}</Hint>
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className={item}><ListMusic /> Pattern hier einfügen</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-72 min-w-44 overflow-y-auto">
                  {project.patterns.map((p) => (
                    <DropdownMenuItem key={p.id} className={item} onSelect={() => placePattern(p.id, menu.snapped, menu.track)}>
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {loopItems}
              <DropdownMenuItem className={item} disabled={!project.playlist.clips.length} onSelect={selectAll}>
                <MousePointerClick /> Alles auswählen<Hint>{kbd('pl:selectAll')}</Hint>
              </DropdownMenuItem>
              <DropdownMenuItem
                className={item} disabled={!project.playlist.clips.some((c) => c.kind === 'pattern')}
                title="Jedes Instrument bekommt eine eigene Spur, benannt wie sein Channel"
                onSelect={() => splitByInstrument()}
              >
                <Rows3 /> Alles nach Instrumenten aufteilen
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        )}

        {menu.kind === 'ruler' && (
          <DropdownMenuGroup>
            <DropdownMenuItem className={item} onSelect={() => seek(menu.snapped)}><LocateFixed /> Abspielposition hierhin</DropdownMenuItem>
            {loopItems}
            <DropdownMenuItem className={item} disabled={!loop} onSelect={() => setLoop(null)}><CircleSlash /> Loop aufheben</DropdownMenuItem>
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Small rename field at a viewport position (pattern name from the clip menu). */
export function RenameField({ x, y, patternId, onDone }: { x: number; y: number; patternId: Id; onDone: () => void }) {
  const pattern = useStudio((s) => s.project.patterns.find((p) => p.id === patternId));
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const commit = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const name = input.current?.value.trim();
    if (save && pattern && name && name !== pattern.name) useStudio.getState().renamePattern(pattern.id, name);
    onDone();
  };
  if (!pattern) return null;
  return (
    <Popover open onOpenChange={(o) => { if (!o) commit(true); }}>
      <PopoverAnchor asChild>
        <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: x, top: y }} />
      </PopoverAnchor>
      <PopoverContent
        align="start" sideOffset={2} className="w-56 p-2"
        onOpenAutoFocus={(e) => { e.preventDefault(); setTimeout(() => input.current?.select(), 0); }}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <Input
          ref={input} defaultValue={pattern.name} aria-label="Name des Patterns"
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          className="h-7 text-xs md:text-xs"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') { e.preventDefault(); commit(true); }
            if (e.key === 'Escape') { e.preventDefault(); commit(false); }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
