'use client';

import {
  CheckIcon, ChevronDownIcon, CornerDownRightIcon, CrosshairIcon, Loader2Icon, EllipsisIcon, KeyRoundIcon, LayersIcon, MousePointer2Icon, RotateCwIcon, SettingsIcon, SparklesIcon, Trash2Icon, XIcon,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from '@/components/ai-elements/conversation';
import { Message, MessageContent } from '@/components/ai-elements/message';
import { Suggestion } from '@/components/ai-elements/suggestion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ContextMenuItem } from '@/components/ui/context-menu';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { abortMessage } from '@/lib/ai/agent';
import { askAi } from '@/lib/ai/ask';
import { clearConv, useChat, type ChatEntry } from '@/lib/ai/chat';
import { EFFORTS, MODELS, modelLabel, useAiSettings, type ApprovalMode, type Effort, type ModelId } from '@/lib/ai/settings';
import { useAiUi } from '@/lib/ai/ui';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';
import AiSettings from './AiSettings';
import Composer, { SuggestionRow } from './Composer';
import { kbd } from '../shell/shortcuts';
import MessageMenu from './MessageMenu';
import { suggestionsFor, useAiContext, useContextPref, type ResolvedContext } from './context';
import TasksStrip from './TasksStrip';
import { composer, openAiSettings, usePanelState } from './panelState';
import RunCard, { type TurnEntry } from './RunCard';
import { useStartVisible } from './StartScreen';

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  // Console and screenshot scripts: __ai.chat.setState(...) plays in chat entries without an API key.
  (window as unknown as { __ai: unknown }).__ai = { chat: useChat, settings: useAiSettings, ui: useAiUi, panel: usePanelState, context: useContextPref, studio: useStudio };
}

const takePrefill = () => usePanelState.getState().setPrefill(null);

type Group =
  | { kind: 'user'; entry: Extract<ChatEntry, { role: 'user' }> }
  | { kind: 'turn'; id: string; entries: TurnEntry[] };

/** User messages, and everything that follows one of them up to the next as one turn. */
function groupEntries(entries: ChatEntry[]): Group[] {
  const out: Group[] = [];
  let turn: Extract<Group, { kind: 'turn' }> | null = null;
  for (const e of entries) {
    if (e.role === 'user') { out.push({ kind: 'user', entry: e }); turn = null; continue; }
    if (!turn) { turn = { kind: 'turn', id: e.id, entries: [] }; out.push(turn); }
    turn.entries.push(e);
  }
  return out;
}

export default function AiPanel() {
  const key = useStudio((s) => s.project.id);
  const conv = useChat((s) => s.convs[key]);
  const running = useChat((s) => s.running);
  const hasKey = useAiSettings((s) => s.hasKey);
  const refreshKey = useAiSettings((s) => s.refreshKey);
  const setSettings = usePanelState((s) => s.setSettingsOpen);
  const pending = useAiUi((s) => s.pendingAsk);
  const prefill = usePanelState((s) => s.prefill);
  const ctx = useAiContext();
  const entries = useMemo(() => conv?.entries ?? [], [conv]);
  const groups = useMemo(() => groupEntries(entries), [entries]);
  const busy = running !== null;
  const noKey = hasKey === false;
  // The start card has its own key hint.
  const startVisible = useStartVisible();

  useEffect(() => { void refreshKey(); }, [refreshKey]);
  useEffect(() => { if (pending) setSettings(true); }, [pending, setSettings]);

  // While Claude works, a message goes into the running request as a hint (sendMessage queues it).
  const send = (t: string) => { if (t.trim()) askAi(t, ctx.scope); };
  const lastTurn = [...groups].reverse().find((g) => g.kind === 'turn');

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-sidebar text-xs text-sidebar-foreground">
      <Header chatKey={key} busy={busy} empty={!entries.length} />

      <Conversation className="min-h-0 flex-1">
        <ConversationContent className={cn('gap-3 p-3 select-text', !entries.length && 'min-h-full')}>
          {entries.length ? groups.map((g) => (g.kind === 'user'
            ? <UserMessage key={g.entry.id} entry={g.entry} />
            : <RunCard key={g.id} entries={g.entries} chatKey={key} active={busy && running === key && g === lastTurn} />))
            : <EmptyState ctx={ctx} onPick={send} />}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="shrink-0 space-y-2 border-t border-sidebar-border p-2">
        {noKey && !startVisible && (
          <Alert className="border-primary/40 bg-primary/5 px-2 py-1.5 pr-28">
            <KeyRoundIcon className="text-primary" />
            <AlertTitle className="text-xs">Keine Anmeldung</AlertTitle>
            <AlertDescription className="text-xs">Aufträge warten auf einen API-Key oder ein Setup-Token deines Claude-Abos.</AlertDescription>
            <Button size="xs" className="absolute top-1/2 right-2 -translate-y-1/2" onClick={openAiSettings}>Anmelden</Button>
          </Alert>
        )}
        <TasksStrip chatKey={key} />
        {!busy && entries.length > 0 && <SuggestionRow items={suggestionsFor(ctx.kind)} onPick={send} />}
        <Composer
          busy={busy}
          onStop={abortMessage}
          onSubmit={send}
          textareaRef={(el) => { composer.current = el; }}
          prefill={prefill}
          onPrefillTaken={takePrefill}
          tools={<ContextPicker ctx={ctx} />}
        />
      </div>

      <AiSettings />
    </div>
  );
}

function Header({ chatKey, busy, empty }: { chatKey: string; busy: boolean; empty: boolean }) {
  const effort = useAiSettings((s) => s.effort);
  const setEffort = useAiSettings((s) => s.setEffort);
  const mode = useAiSettings((s) => s.approvalMode);
  const setMode = useAiSettings((s) => s.setApprovalMode);
  const model = useAiSettings((s) => s.model);
  const setModel = useAiSettings((s) => s.setModel);
  return (
    <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-sidebar-border px-2">
      <SparklesIcon className="size-4 text-primary" />
      <span className="text-[13px] font-semibold">Assistent</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="h-5 px-1.5 text-xs text-muted-foreground">{mode === 'auto' ? 'Auto' : 'Fragen'}</Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          {mode === 'auto'
            ? 'Auto: Änderungen laufen sofort, jeder Lauf lässt sich als Ganzes zurücknehmen.'
            : 'Fragen: Jede Änderung wartet auf deine Freigabe.'}
        </TooltipContent>
      </Tooltip>
      <div className="ml-auto flex items-center gap-0.5">
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="xs" className="h-6 gap-1 px-1.5 text-xs text-muted-foreground" aria-label={`Modell: ${modelLabel(model)}`}>
                  {modelLabel(model)}<ChevronDownIcon className="size-3" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Modell wechseln</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-72 text-xs">
            <DropdownMenuLabel className="text-xs text-muted-foreground">Modell</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={model} onValueChange={(v) => setModel(v as ModelId)}>
              {MODELS.map((m) => (
                <DropdownMenuRadioItem key={m.id} value={m.id} className="text-xs">
                  <span className="flex flex-col">
                    <span>{m.label}</span>
                    <span className="text-muted-foreground">{m.hint}</span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Optionen des Assistenten"><EllipsisIcon /></Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Optionen</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-60 text-xs">
            <DropdownMenuLabel className="text-xs text-muted-foreground">Denktiefe</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={effort} onValueChange={(v) => setEffort(v as Effort)}>
              {EFFORTS.map((e) => (
                <DropdownMenuRadioItem key={e.id} value={e.id} className="h-7 text-xs">
                  {e.label}<span className="ml-auto pl-2 text-muted-foreground">{e.hint.split(',')[0]}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">Freigabe</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={mode} onValueChange={(v) => setMode(v as ApprovalMode)}>
              <DropdownMenuRadioItem value="auto" className="h-7 text-xs">Auto<span className="ml-auto pl-2 text-muted-foreground">sofort umsetzen</span></DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="ask" className="h-7 text-xs">Fragen<span className="ml-auto pl-2 text-muted-foreground">vorher bestätigen</span></DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="h-7 text-xs" onSelect={openAiSettings}><SettingsIcon />Einstellungen …</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" className="h-7 text-xs" disabled={busy || empty} onSelect={() => clearConv(chatKey)}>
              <Trash2Icon />Verlauf löschen
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Seitenleiste schließen" onClick={() => useAiUi.getState().setSidebarOpen(false)}>
              <XIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Seitenleiste schließen <Kbd>F8</Kbd></TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

function EmptyState({ ctx, onPick }: { ctx: ResolvedContext; onPick: (prompt: string) => void }) {
  return (
    <ConversationEmptyState className="flex-1 gap-3 p-4">
      <SparklesIcon className="size-6 text-primary" />
      <p className="max-w-64 text-[13px] text-foreground">Sag mir, was du hören willst: Ich sehe deine Auswahl und setze Änderungen direkt um.</p>
      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><Kbd>{kbd('ai:command')}</Kbd>Befehle</span>
        <span className="flex items-center gap-1"><Kbd>{kbd('ai:inline')}</Kbd>an der Auswahl</span>
        <span className="flex items-center gap-1"><Kbd>{kbd('ai:focus')}</Kbd>hierher</span>
      </div>
      <div className="flex w-full max-w-72 flex-col gap-1.5 pt-1">
        {suggestionsFor(ctx.kind).slice(0, 3).map((s) => (
          <Suggestion key={s.label} suggestion={s.prompt} onClick={onPick} size="sm" className="h-7 justify-start rounded-md px-2.5 text-xs font-normal">
            <SparklesIcon className="text-muted-foreground" />{s.label}
          </Suggestion>
        ))}
      </div>
    </ConversationEmptyState>
  );
}

function UserMessage({ entry }: { entry: Extract<ChatEntry, { role: 'user' }> }) {
  return (
    <MessageMenu
      text={() => entry.text}
      items={(
        <ContextMenuItem className="h-7 text-xs" onSelect={() => askAi(entry.text)}>
          <RotateCwIcon /> Erneut senden
        </ContextMenuItem>
      )}
    >
      <Message from="user" className="max-w-[90%] gap-1">
        {(entry.scopeLabel || entry.queued !== undefined) && (
          <div className="ml-auto flex max-w-full items-center gap-1">
            {entry.queued === true && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="h-5 shrink-0 px-1.5 text-xs text-primary"><Loader2Icon className="animate-spin" />Queue</Badge>
                </TooltipTrigger>
                <TooltipContent>Wird beim nächsten Schritt nachgereicht</TooltipContent>
              </Tooltip>
            )}
            {entry.queued === false && <Badge variant="outline" className="h-5 px-1.5 text-xs text-muted-foreground"><CornerDownRightIcon />Hinweis</Badge>}
            {entry.queued === 'dropped' && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="h-5 shrink-0 px-1.5 text-xs text-destructive">Verloren</Badge>
                </TooltipTrigger>
                <TooltipContent>Nicht mehr angekommen, bitte neu senden</TooltipContent>
              </Tooltip>
            )}
            {entry.scopeLabel && (
              <Badge variant="outline" className="h-5 max-w-full min-w-0 px-1.5 text-xs text-muted-foreground">
                <CrosshairIcon /><span className="truncate">{entry.scopeLabel}</span>
              </Badge>
            )}
          </div>
        )}
        <MessageContent className={cn('px-3 py-2 text-[13px] whitespace-pre-wrap select-text group-[.is-user]:px-3 group-[.is-user]:py-2', entry.queued === true && 'opacity-70')}>
          {entry.text}
        </MessageContent>
      </Message>
    </MessageMenu>
  );
}

/** Small context chip with x, used by the command palette as well. */
export function ContextChip({ label, onClear, dim }: { label: string; onClear?: () => void; dim?: boolean }) {
  return (
    <Badge variant="outline" className={cn('h-6 max-w-full min-w-0 gap-1 pr-0.5 pl-1.5 text-xs font-normal', dim ? 'text-muted-foreground' : 'border-primary/50 bg-primary/10 text-primary')}>
      <CrosshairIcon />
      <span className="truncate">{label}</span>
      {onClear && <ClearButton onClick={onClear} />}
    </Badge>
  );
}

function ClearButton({ onClick }: { onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label="Kontext entfernen" className="grid size-4 shrink-0 place-items-center rounded-sm hover:bg-primary/20" onClick={onClick}>
          <XIcon className="size-3" />
        </button>
      </TooltipTrigger>
      <TooltipContent>Kontext entfernen, dann gilt das ganze Projekt</TooltipContent>
    </Tooltip>
  );
}

/** Context chip in the composer: shows what the next message refers to, click to choose. */
function ContextPicker({ ctx }: { ctx: ResolvedContext }) {
  const { dismiss, setPin } = useContextPref.getState();
  const specific = ctx.scope.kind !== 'project';
  const toProject = () => { setPin(null); dismiss(ctx.auto.key); };
  const options = [
    ...(ctx.auto.scope.kind !== 'project' ? [{
      id: 'auto', icon: MousePointer2Icon, title: 'Auswahl', label: ctx.auto.label,
      active: !ctx.pinned && !ctx.dismissed, pick: () => { setPin(null); dismiss(null); },
    }] : []),
    ...(ctx.channel && ctx.channel.key !== ctx.auto.key ? [{
      id: 'channel', icon: CrosshairIcon, title: 'Channel', label: ctx.channel.label,
      active: ctx.pinned, pick: () => { setPin('channel'); dismiss(null); },
    }] : []),
    { id: 'project', icon: LayersIcon, title: 'Projekt', label: 'Das ganze Projekt', active: ctx.scope.kind === 'project', pick: toProject },
  ];
  return (
    <Popover>
      <Badge
        variant="outline"
        className={cn('h-6 max-w-full min-w-0 gap-0.5 pr-0.5 pl-1.5 text-xs font-normal', specific ? 'border-primary/50 bg-primary/10 text-primary' : 'text-muted-foreground')}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button type="button" aria-label="Bezug wählen" className="flex min-w-0 items-center gap-1 outline-none">
                <CrosshairIcon className="size-3 shrink-0" />
                <span className="truncate">{ctx.label}</span>
                <ChevronDownIcon className="size-3 shrink-0 opacity-70" />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>Die nächste Nachricht bezieht sich auf: {ctx.label}</TooltipContent>
        </Tooltip>
        {specific && <ClearButton onClick={toProject} />}
      </Badge>
      <PopoverContent align="start" side="top" className="w-64 gap-0.5 p-1 text-xs">
        <div className="px-1.5 py-1 text-xs text-muted-foreground">Bezug der nächsten Nachricht</div>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-1.5 text-left hover:bg-accent hover:text-accent-foreground"
            onClick={o.pick}
          >
            <o.icon className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block leading-tight">{o.title}</span>
              <span className="block truncate text-xs leading-tight text-muted-foreground">{o.label}</span>
            </span>
            {o.active && <CheckIcon className="size-3.5 shrink-0 text-primary" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
