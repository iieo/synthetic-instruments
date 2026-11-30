'use client';

import { useState } from 'react';
import { Copy, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { askAi } from '@/lib/ai/ask';
import type { AiScope } from '@/lib/ai/ui';
import type { Pattern } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { useSession } from '@/lib/store/session';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AiMenuButton, openInlineAt, type AiItem } from '../pianoroll/AiMenu';
import { TOOLBAR_ROW, onToolbarWheel } from '../pianoroll/Toolbar';

const STEP_COUNTS = [16, 32, 64, 128, 256];

/** Header of the Channel Rack: current pattern (picked in the title bar), step count, AI and rarely used pattern actions. */
export default function PatternBar({ pattern, children }: { pattern: Pattern; children?: React.ReactNode }) {
  const patternCount = useStudio((s) => s.project.patterns.length);
  const [renaming, setRenaming] = useState(false);
  const a = useStudio.getState();
  const select = (id: string | null) => { if (id) useSession.getState().setCurrentPattern(id); };
  const scope: AiScope = { kind: 'pattern', patternId: pattern.id };

  const aiItems = (): AiItem[] => [
    {
      label: 'Pattern variieren',
      run: () => askAi('Variiere das aktuelle Pattern leicht: gleiche Instrumente, Tonart und Länge, Rhythmus und Details abwandeln.', scope),
    },
    {
      label: 'Fehlende Stimmen ergänzen',
      run: () => askAi('Ergänze im aktuellen Pattern, was fehlt, damit es vollständig klingt. Bestehende Channels bleiben unverändert.', scope),
    },
    { label: 'Pattern mit KI …', shortcut: true, run: (at) => openInlineAt(scope, pattern.name, at) },
  ];

  const remove = () => {
    const name = pattern.name;
    a.removePattern(pattern.id);
    toast(`Pattern „${name}“ gelöscht`, { action: { label: 'Rückgängig', onClick: () => useStudio.getState().undo() } });
  };

  return (
    <div className={`${TOOLBAR_ROW} h-9 border-b border-border px-2 text-xs`} onWheel={onToolbarWheel}>
      <span className="size-3 shrink-0 rounded-sm" style={{ background: pattern.color }} aria-hidden />
      {renaming ? (
        <Input
          autoFocus
          className="h-7 w-40 min-w-16 shrink text-xs font-semibold"
          defaultValue={pattern.name}
          aria-label="Pattern-Name"
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== pattern.name) a.updatePattern(pattern.id, { name: v }); setRenaming(false); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') setRenaming(false);
            e.stopPropagation();
          }}
        />
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="min-w-0 shrink truncate font-semibold" onDoubleClick={() => setRenaming(true)}>{pattern.name}</span>
          </TooltipTrigger>
          <TooltipContent>Aktuelles Pattern, wechseln in der Kopfleiste. Doppelklick benennt um.</TooltipContent>
        </Tooltip>
      )}
      <Separator orientation="vertical" className="h-4" />
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <span className="@max-[600px]:hidden">Steps</span>
            <Select value={String(pattern.stepCount)} onValueChange={(v) => a.setPatternStepCount(pattern.id, Number(v))}>
              <SelectTrigger size="sm" className="h-7 font-mono text-xs tabular-nums" aria-label="Steps pro Pattern"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                {[...new Set([...STEP_COUNTS, pattern.stepCount])].sort((x, y) => x - y).map((n) => (
                  <SelectItem key={n} value={String(n)} className="font-mono text-xs tabular-nums">{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </span>
        </TooltipTrigger>
        <TooltipContent>Steps pro Pattern</TooltipContent>
      </Tooltip>
      {children}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <AiMenuButton items={aiItems} header={() => pattern.name} title="Das ganze Pattern mit KI bearbeiten oder füllen" />
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Pattern-Aktionen"><Ellipsis /></Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Pattern-Aktionen</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-auto min-w-48" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuItem className="h-7 text-xs" onSelect={() => select(a.addPattern())}><Plus /> Neues Pattern</DropdownMenuItem>
            <DropdownMenuItem className="h-7 text-xs" onSelect={() => setRenaming(true)}><Pencil /> Umbenennen</DropdownMenuItem>
            <DropdownMenuItem className="h-7 text-xs" onSelect={() => select(a.clonePattern(pattern.id))}><Copy /> Klonen</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="h-7 text-xs" variant="destructive" disabled={patternCount <= 1} onSelect={remove}>
              <Trash2 /> Löschen
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
