'use client';

import {
  ChevronDown, Download, Drum, FilePlus, FolderOpen, Keyboard, Pencil, Redo2, Save, SaveAll, Scale, Sparkles, Undo2, WandSparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { MASTERING_STYLES } from '@/lib/audio/fx/presets';
import { useStudio } from '@/lib/store';
import {
  applyMastering, exportWavFile, newProject, openNewBeat, openProject, openShortcuts, renameProject, saveProject, saveProjectAs,
  useProjectRename, useShellStatus,
} from '../shell/commands';
import { openLicenses } from '../shell/LicensesDialog';
import { kbd } from '../shell/shortcuts';

const item = 'h-7 text-xs';

/** Project menu on the project name: file actions, export, mastering, undo. Double-click renames. */
export default function ProjectMenu() {
  const name = useStudio((s) => s.project.name);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const busy = useShellStatus((s) => s.busy);
  const editing = useProjectRename((s) => s.editing);
  const s = () => useStudio.getState();
  const [open, setOpen] = useState(false);

  if (editing) return <NameField name={name} />;

  const sc = (id: string) => <DropdownMenuShortcut><Kbd>{kbd(id)}</Kbd></DropdownMenuShortcut>;
  const csc = (id: string) => <ContextMenuShortcut><Kbd>{kbd(id)}</Kbd></ContextMenuShortcut>;

  return (
    <ContextMenu>
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <Tooltip>
          <ContextMenuTrigger asChild>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost" size="sm" className="max-w-48 min-w-0 gap-1.5 px-2 text-xs font-semibold" aria-label={`Projekt-Menü: ${name}`}
                  onDoubleClick={() => { setOpen(false); renameProject(); }}
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded bg-primary text-2xs font-bold text-primary-foreground">S</span>
                  <span className="truncate">{name || 'Unbenannt'}</span>
                  <ChevronDown className="text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
          </ContextMenuTrigger>
          <TooltipContent side="bottom">Projekt-Menü, Doppelklick benennt um</TooltipContent>
        </Tooltip>
        <DropdownMenuContent
          align="start" className="w-64"
          onCloseAutoFocus={(e) => { if (useProjectRename.getState().editing) e.preventDefault(); }}
        >
          <DropdownMenuLabel className="truncate">Projekt</DropdownMenuLabel>
          <DropdownMenuItem className={item} onSelect={() => void newProject(false)}><FilePlus /> Neues Projekt {sc('file:new')}</DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={() => void openProject()}><FolderOpen /> Öffnen … {sc('file:open')}</DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={() => void saveProject()}><Save /> Speichern {sc('file:save')}</DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={() => void saveProjectAs()}><SaveAll /> Speichern unter … {sc('file:saveAs')}</DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={renameProject}><Pencil /> Umbenennen …</DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={() => void newProject(true)}><Sparkles /> Demo laden</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={item} onSelect={openNewBeat}><Drum /> Neuer Beat …</DropdownMenuItem>
          <DropdownMenuItem className={item} disabled={!!busy} onSelect={() => void exportWavFile()}><Download /> Als WAV exportieren {sc('file:wav')}</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className={item}><WandSparkles /> Mastering</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="min-w-40">
              {MASTERING_STYLES.map((m) => (
                <DropdownMenuItem key={m.id} className={item} onSelect={() => applyMastering(m.id)}>{m.name}</DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={item} disabled={!canUndo} onSelect={() => s().undo()}><Undo2 /> Rückgängig {sc('undo')}</DropdownMenuItem>
          <DropdownMenuItem className={item} disabled={!canRedo} onSelect={() => s().redo()}><Redo2 /> Wiederholen {sc('redo')}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={item} onSelect={openShortcuts}><Keyboard /> Tastenkürzel {sc('help:shortcuts')}</DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={() => openLicenses()}><Scale /> Lizenzen und Quellen</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ContextMenuContent className="w-56" onCloseAutoFocus={(e) => { if (useProjectRename.getState().editing) e.preventDefault(); }}>
        <ContextMenuItem className={item} onSelect={renameProject}><Pencil /> Umbenennen …</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem className={item} onSelect={() => void saveProject()}><Save /> Speichern {csc('file:save')}</ContextMenuItem>
        <ContextMenuItem className={item} onSelect={() => void saveProjectAs()}><SaveAll /> Speichern unter … {csc('file:saveAs')}</ContextMenuItem>
        <ContextMenuItem className={item} onSelect={() => void openProject()}><FolderOpen /> Öffnen … {csc('file:open')}</ContextMenuItem>
        <ContextMenuItem className={item} disabled={!!busy} onSelect={() => void exportWavFile()}><Download /> Als WAV exportieren {csc('file:wav')}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** Inline editor for the project name: Enter saves, Escape cancels, empty keeps the old name. */
function NameField({ name }: { name: string }) {
  const [value, setValue] = useState(name);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    // After a menu closes, Radix may move focus once more; focus on the next frame.
    const id = requestAnimationFrame(() => { ref.current?.focus(); ref.current?.select(); });
    return () => cancelAnimationFrame(id);
  }, []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const v = value.trim();
    if (save && v && v !== name) useStudio.getState().setProjectName(v);
    useProjectRename.setState({ editing: false });
  };
  return (
    <Input
      ref={ref}
      aria-label="Projektname"
      className="h-7 w-48 text-xs font-semibold"
      value={value}
      autoComplete="off"
      spellCheck={false}
      data-1p-ignore
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
      }}
    />
  );
}
