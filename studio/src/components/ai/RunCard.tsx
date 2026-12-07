'use client';

import { AlertCircleIcon, CheckCircle2Icon, CheckIcon, InfoIcon, ShieldQuestionIcon, Undo2Icon } from 'lucide-react';
import { memo } from 'react';
import { Message, MessageResponse } from '@/components/ai-elements/message';
import { Reasoning, ReasoningContent, ReasoningTrigger } from '@/components/ai-elements/reasoning';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ContextMenuItem, ContextMenuSeparator } from '@/components/ui/context-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { abortMessage } from '@/lib/ai/agent';
import { cacheShare, decide, type ChatBlock, type ChatEntry, type RunInfo, type RunUsage, type ToolBlock } from '@/lib/ai/chat';
import { revertProblem, revertRun, useCanRevertRun } from '@/lib/ai/runs';
import { cn } from '@/lib/utils';
import { openAiSettings, openAiSettingsFor } from './panelState';
import MessageMenu from './MessageMenu';
import { ApprovalCard, isQuietTool, ReadSteps, SelectRow, ToolItem } from './ToolCard';

type Assistant = Extract<ChatEntry, { role: 'assistant' }>;
type Notice = Extract<ChatEntry, { role: 'notice' }>;
export type TurnEntry = Assistant | Notice;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Everything the assistant did for one request (all rounds of the agent loop plus notices) as one
 * card: status and undo in the head, then text, thinking and tool calls in order, then the changes.
 */
type RunCardProps = { entries: TurnEntry[]; chatKey: string; active: boolean };

// The live answer patches the store once per frame and groupEntries builds new arrays each time;
// unchanged entries keep their identity, so finished turns can skip the re-render.
const sameProps = (a: RunCardProps, b: RunCardProps) => a.chatKey === b.chatKey && a.active === b.active
  && a.entries.length === b.entries.length && a.entries.every((e, i) => e === b.entries[i]);

export default memo(RunCard, sameProps);

function RunCard({ entries, chatKey, active }: RunCardProps) {
  const assistants = entries.filter((e): e is Assistant => e.role === 'assistant');
  const tools = assistants.flatMap((e) => e.blocks.filter((b): b is ToolBlock => b?.kind === 'tool'));
  const quiet = tools.filter(isQuietTool);
  const pending = tools.filter((t) => t.status === 'pending');
  const run = [...assistants].reverse().find((e) => e.run)?.run;
  const usage = !active ? [...assistants].reverse().find((e) => e.usage)?.usage : undefined;
  const failed = entries.some((e) => e.role === 'notice' && e.tone === 'error');

  const flow = entries.map((e) => (e.role === 'notice'
    ? <NoticeLine key={e.id} notice={e} />
    : <AssistantBlocks key={e.id} entry={e} />));

  const text = () => assistants
    .flatMap((e) => e.blocks.map((b) => (b?.kind === 'text' ? b.text.trim() : '')))
    .filter(Boolean)
    .join('\n\n');
  const menuItems = !active && run && !run.reverted ? <RevertMenuItem chatKey={chatKey} run={run} /> : null;

  // A plain answer without tools needs no card around it.
  if (!active && !tools.length && !run && !failed) {
    return (
      <MessageMenu text={text}>
        <Message from="assistant" className="max-w-full gap-1.5">{flow}{usage && <UsageLine usage={usage} />}</Message>
      </MessageMenu>
    );
  }

  return (
    <MessageMenu text={text} items={menuItems}>
      <Message from="assistant" className="max-w-full">
        <div className={cn('overflow-hidden rounded-lg border bg-card', failed && !run && 'border-destructive/50')}>
          <div className="flex min-h-8 items-center gap-1.5 border-b bg-muted/40 px-2 py-1">
            <Status active={active} run={run} failed={failed} tools={tools.length} pending={pending.length} />
            <div className="ml-auto flex shrink-0 items-center gap-1">
              {pending.length > 1 && (
                <Button size="xs" onClick={() => { for (const p of pending) decide(p.id, true); }}>Alle {pending.length} erlauben</Button>
              )}
              {active && <Button size="xs" variant="outline" onClick={abortMessage}>Abbrechen</Button>}
              {!active && run && !run.reverted && <RevertButton chatKey={chatKey} run={run} />}
            </div>
          </div>
          <div className="space-y-2 p-2">
            {quiet.length > 0 && <ReadSteps blocks={quiet} />}
            {flow}
            {run && run.changes.length > 0 && <ChangeList run={run} />}
            {usage && <UsageLine usage={usage} />}
          </div>
        </div>
      </Message>
    </MessageMenu>
  );
}

function Status({ active, run, failed, tools, pending }: { active: boolean; run?: RunInfo; failed: boolean; tools: number; pending: number }) {
  if (pending) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
        <ShieldQuestionIcon className="size-3.5" />Wartet auf Freigabe{pending > 1 ? ` (${pending})` : ''}
      </span>
    );
  }
  if (active) return <Shimmer as="span" className="text-xs font-medium" duration={1.5}>Arbeitet …</Shimmer>;
  if (run?.reverted) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Undo2Icon className="size-3.5" />
        <span className="line-through">{plural(run.changes.length || run.steps, 'Änderung', 'Änderungen')}</span>
        <span>Zurückgenommen</span>
      </span>
    );
  }
  if (run) {
    const n = run.changes.length || run.steps;
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-success">
        <CheckCircle2Icon className="size-3.5" />{plural(n, 'Änderung', 'Änderungen')}
      </span>
    );
  }
  if (failed) {
    return <span className="flex items-center gap-1.5 text-xs font-medium text-destructive"><AlertCircleIcon className="size-3.5" />Fehler</span>;
  }
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <CheckCircle2Icon className="size-3.5" />Fertig{tools ? `, ${plural(tools, 'Schritt', 'Schritte')}` : ''}
    </span>
  );
}

function RevertButton({ chatKey, run }: { chatKey: string; run: RunInfo }) {
  const possible = useCanRevertRun(chatKey, run.id);
  const tip = possible ? 'Alle Änderungen dieses Laufs zurücknehmen' : revertProblem(chatKey, run.id) ?? '';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button gets no pointer events, the span keeps the tooltip working. */}
        <span tabIndex={possible ? -1 : 0}>
          <Button size="xs" variant="outline" disabled={!possible} onClick={() => revertRun(chatKey, run.id)}>
            <Undo2Icon />Rückgängig
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{tip}</TooltipContent>
    </Tooltip>
  );
}

/** "Rückgängig" in the card's right-click menu, disabled under the same rule as the button. */
function RevertMenuItem({ chatKey, run }: { chatKey: string; run: RunInfo }) {
  const possible = useCanRevertRun(chatKey, run.id);
  return (
    <>
      <ContextMenuSeparator />
      <ContextMenuItem className="text-xs" disabled={!possible} onSelect={() => revertRun(chatKey, run.id)}>
        <Undo2Icon />
        <span className="flex min-w-0 flex-col">
          <span>Rückgängig</span>
          {!possible && <span className="max-w-56 text-2xs whitespace-normal text-muted-foreground">{revertProblem(chatKey, run.id)}</span>}
        </span>
      </ContextMenuItem>
    </>
  );
}

const tokens = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })}k` : String(n));

function UsageLine({ usage: u }: { usage: RunUsage }) {
  const share = Math.round(cacheShare(u) * 100);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <p className="w-fit cursor-default text-xs text-muted-foreground tabular-nums">
          {tokens(u.input + u.cacheRead + u.cacheWrite)} Tokens gelesen, {share} % aus dem Cache
        </p>
      </TooltipTrigger>
      <TooltipContent className="tabular-nums">
        {u.requests} {u.requests === 1 ? 'Anfrage' : 'Anfragen'}: {tokens(u.cacheRead)} aus dem Cache, {tokens(u.cacheWrite)} neu gecacht,{' '}
        {tokens(u.input)} ohne Cache, {tokens(u.output)} geschrieben
      </TooltipContent>
    </Tooltip>
  );
}

function ChangeList({ run }: { run: RunInfo }) {
  return (
    <ul className={cn('space-y-0.5 border-t pt-2 text-xs', run.reverted && 'text-muted-foreground line-through')}>
      {run.changes.map((c, i) => (
        <li key={i} className="flex items-start gap-1.5">
          <CheckIcon className={cn('mt-0.5 size-3 shrink-0', run.reverted ? 'text-muted-foreground' : 'text-success')} />
          <span className="min-w-0">{c}</span>
        </li>
      ))}
    </ul>
  );
}

function NoticeLine({ notice }: { notice: Notice }) {
  if (notice.tone === 'error') {
    return (
      <Alert variant="destructive" className="border-destructive/40 px-2 py-1.5">
        <AlertCircleIcon />
        <AlertDescription className="text-xs">
          {notice.text}
          {notice.action && (
            <Button
              variant="link"
              size="xs"
              className="h-auto px-0 text-xs"
              onClick={() => { if (notice.action === 'api-key') openAiSettingsFor('api-key'); else openAiSettings(); }}
            >
              {notice.action === 'api-key' ? 'API-Key eintragen' : 'Anmeldung eintragen'}
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <InfoIcon className="mt-0.5 size-3 shrink-0" />{notice.text}
    </p>
  );
}

function AssistantBlocks({ entry }: { entry: Assistant }) {
  return <>{entry.blocks.map((b, i) => b && <Block key={b.kind === 'tool' ? b.id : i} block={b} streaming={entry.streaming} />)}</>;
}

function Block({ block, streaming }: { block: ChatBlock; streaming: boolean }) {
  if (block.kind === 'text') {
    if (!block.text) return null;
    return (
      <MessageResponse
        className="text-[13px] leading-relaxed text-foreground select-text [&_li]:my-0.5 [&_li]:py-0 [&_li>p]:my-0 [&_ol]:list-decimal [&_ol]:pl-4 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-4" isAnimating={streaming}>
        {block.text}
      </MessageResponse>
    );
  }
  if (block.kind === 'thinking') {
    if (!block.text) return null;
    return (
      <Reasoning defaultOpen={false} isStreaming={streaming && !block.done}>
        <ReasoningTrigger />
        <ReasoningContent className="select-text">{block.text}</ReasoningContent>
      </Reasoning>
    );
  }
  if (isQuietTool(block)) return null;
  if (block.status === 'pending') return <ApprovalCard block={block} />;
  if (block.name === 'select') return <SelectRow block={block} />;
  return <ToolItem block={block} />;
}
