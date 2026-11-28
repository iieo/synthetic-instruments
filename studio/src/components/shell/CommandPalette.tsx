'use client';

import { defaultFilter } from 'cmdk';
import { Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from '@/components/ui/command';
import { Kbd } from '@/components/ui/kbd';
import { askAi } from '@/lib/ai/ask';
import { useAiUi } from '@/lib/ai/ui';
import { useAiContext, useContextPref } from '../ai/context';
import { focusComposer } from '../ai/panelState';
import { buildCommands, COMMAND_GROUPS, type Command as Cmd } from './commands';
import { kbd } from './shortcuts';

const ASK = 'ai:ask';

export default function CommandPalette() {
  const open = useAiUi((s) => s.commandOpen);
  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => useAiUi.getState().setCommandOpen(o)}
      title="Suchen oder KI fragen"
      description="Befehl suchen oder eine Frage an die KI stellen"
      className="sm:max-w-xl"
    >
      {open && <Palette />}
    </CommandDialog>
  );
}

function Palette() {
  const close = () => useAiUi.getState().setCommandOpen(false);
  const ctx = useAiContext();
  const dismiss = useContextPref((s) => s.dismiss);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(ASK);
  const commands = useMemo(buildCommands, []);
  const q = query.trim();

  // Own filter (cmdk's fuzzy score), so "Frag die KI" stays first and visible for every input.
  const groups = useMemo(() => {
    const scored = commands
      .map((cmd) => ({ cmd, score: q ? defaultFilter(cmd.label, q, [cmd.group, ...(cmd.keywords?.split(' ') ?? [])]) : 1 }))
      .filter((m) => m.score > 0);
    const list = COMMAND_GROUPS.map((g) => {
      const items = scored.filter((m) => m.cmd.group === g);
      if (q) items.sort((a, b) => b.score - a.score);
      return { group: g, items, best: Math.max(0, ...items.map((m) => m.score)) };
    }).filter((g) => g.items.length);
    if (q) list.sort((a, b) => b.best - a.best);
    else list.sort((a, b) => (a.group === 'KI' ? -1 : b.group === 'KI' ? 1 : 0));
    return list;
  }, [commands, q]);

  const run = (cmd: Cmd) => { close(); cmd.run(); };
  const ask = () => {
    close();
    if (q) askAi(q, ctx.scope);
    else focusComposer();
  };

  return (
    <Command shouldFilter={false} value={selected} onValueChange={setSelected} className="rounded-none bg-transparent">
      <CommandInput
        autoFocus
        placeholder="Suchen oder KI fragen …"
        value={query}
        onValueChange={(v) => { setQuery(v); setSelected(ASK); }}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        data-1p-ignore
        className="text-[13px]"
      />
      <CommandList className="max-h-[min(420px,60vh)]">
        <CommandGroup heading="KI" forceMount>
          <CommandItem value={ASK} onSelect={ask} forceMount className="text-[13px]">
            <Sparkles className="text-primary" />
            <span className="min-w-0 flex-1 truncate">
              <span className="text-primary">Frag die KI{q ? ':' : ' …'}</span>{q && ` ${q}`}
            </span>
            <Badge variant="secondary" className="max-w-56 gap-1 text-2xs" title={`Bezug: ${ctx.label}`}>
              <span className="truncate">{ctx.label}</span>
              {ctx.scope.kind !== 'project' && (
                <button
                  type="button"
                  aria-label="Bezug entfernen"
                  className="pointer-events-auto -mr-1 rounded-full hover:text-foreground"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); dismiss(ctx.key); }}
                >
                  <X className="size-3" />
                </button>
              )}
            </Badge>
            <CommandShortcut><Kbd>↵</Kbd></CommandShortcut>
          </CommandItem>
          {groups.find((g) => g.group === 'KI')?.items.map(({ cmd }) => <Item key={cmd.id} cmd={cmd} onRun={run} />)}
        </CommandGroup>
        {groups.filter((g) => g.group !== 'KI').map((g) => (
          <CommandGroup key={g.group} heading={g.group}>
            {g.items.map(({ cmd }) => <Item key={cmd.id} cmd={cmd} onRun={run} />)}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}

function Item({ cmd, onRun }: { cmd: Cmd; onRun: (cmd: Cmd) => void }) {
  const Icon = cmd.icon;
  const shortcut = cmd.shortcut ?? kbd(cmd.id);
  return (
    <CommandItem value={cmd.id} onSelect={() => onRun(cmd)} className="text-xs">
      {Icon ? <Icon className="text-muted-foreground" /> : <span className="size-4" />}
      <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
      {shortcut && <CommandShortcut><Kbd>{shortcut}</Kbd></CommandShortcut>}
    </CommandItem>
  );
}
