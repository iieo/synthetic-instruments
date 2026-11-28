'use client';

import { ChevronDown, Download, Drum, FilePlus, FolderOpen, Redo2, Save, Sparkles, Undo2, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import { MASTERING_STYLES } from '@/lib/audio/fx/presets';
import { useStudio } from '@/lib/store';
import { applyMastering, exportWavFile, openNewBeat, openProject, saveProject, useShellStatus } from '../shell/commands';
import { MOD } from '../shell/IconButton';

const item = 'h-7 text-xs';

/** Project menu on the project name: file actions, export, mastering, undo. */
export default function ProjectMenu() {
  const name = useStudio((s) => s.project.name);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const busy = useShellStatus((s) => s.busy);
  const s = () => useStudio.getState();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="max-w-48 min-w-0 gap-1.5 px-2 text-xs font-semibold" aria-label={`Projekt-Menü: ${name}`}>
          <span className="grid size-5 shrink-0 place-items-center rounded bg-primary text-2xs font-bold text-primary-foreground">S</span>
          <span className="truncate">{name || 'Unbenannt'}</span>
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel className="truncate">Projekt</DropdownMenuLabel>
        <DropdownMenuItem className={item} onSelect={() => s().newProject(false)}><FilePlus /> Neues Projekt</DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => void openProject()}><FolderOpen /> Öffnen …</DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => void saveProject()}><Save /> Speichern</DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => s().newProject(true)}><Sparkles /> Demo laden</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className={item} onSelect={openNewBeat}><Drum /> Neuer Beat …</DropdownMenuItem>
        <DropdownMenuItem className={item} disabled={!!busy} onSelect={() => void exportWavFile()}><Download /> Als WAV exportieren</DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className={item}><WandSparkles /> Mastering</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-40">
            {MASTERING_STYLES.map((m) => (
              <DropdownMenuItem key={m.id} className={item} onSelect={() => applyMastering(m.id)}>{m.name}</DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem className={item} disabled={!canUndo} onSelect={() => s().undo()}>
          <Undo2 /> Rückgängig <DropdownMenuShortcut><Kbd>{MOD}Z</Kbd></DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem className={item} disabled={!canRedo} onSelect={() => s().redo()}>
          <Redo2 /> Wiederholen <DropdownMenuShortcut><Kbd>{MOD}⇧Z</Kbd></DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
