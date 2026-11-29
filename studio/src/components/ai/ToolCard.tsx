'use client';

import { BookOpenIcon, CheckIcon, ChevronDownIcon, Loader2Icon, MousePointer2Icon, ShieldQuestionIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { Tool, ToolContent, ToolHeader, getStatusBadge, type ToolPart } from '@/components/ai-elements/tool';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { decide, type ToolBlock } from '@/lib/ai/chat';
import { validate } from '@/lib/ai/schema';
import { getTool } from '@/lib/ai/tools';
import { cn } from '@/lib/utils';
import { useWindows } from '../shell/windows';
import MixResult, { parseMixResult } from './MixResult';
import RecordNowButton from '../recording/RecordNowButton';

export const TOOL_LABELS: Record<string, string> = {
  get_project: 'Projekt lesen',
  get_pattern: 'Pattern lesen',
  get_selection: 'Auswahl lesen',
  list_instruments: 'Instrumente suchen',
  list_effects: 'Effekte ansehen',
  select: 'Auswahl zeigen',
  set_tempo_swing: 'Tempo und Swing',
  add_channel: 'Channel hinzufügen',
  update_channel: 'Channel ändern',
  remove_channel: 'Channel entfernen',
  create_pattern: 'Pattern anlegen',
  set_steps: 'Steps setzen',
  write_notes: 'Noten schreiben',
  arrange: 'Playlist bearbeiten',
  mixer: 'Mixer',
  add_effect: 'Effekt hinzufügen',
  set_effect_params: 'Effekt einstellen',
  generate_beat: 'Beat erzeugen',
  apply_music_tool: 'Noten bearbeiten',
  master: 'Mastering',
  analyze_mix: 'Mix analysieren',
  play: 'Abspielen',
  stop: 'Stopp',
  setup_vocals: 'Gesangsspur einrichten',
  set_autotune: 'Autotune',
  set_project_key: 'Tonart',
  prepare_recording: 'Aufnahme vorbereiten',
  analyze_vocal: 'Gesang analysieren',
  get_lyrics: 'Songtext lesen',
  write_lyrics: 'Songtext schreiben',
  review_lyrics: 'Songtext prüfen',
  split_by_instrument: 'Nach Instrumenten aufteilen',
  delegate: 'An Subagents abgeben',
};

export const toolLabel = (name: string) => TOOL_LABELS[name] ?? name;

/** Reading calls that only collect information; the run card folds them into one line. */
export const isQuietTool = (b: ToolBlock) => !b.mutating && b.name !== 'analyze_mix' && b.name !== 'select' && b.name !== 'prepare_recording' && b.name !== 'analyze_vocal';

export function describe(block: ToolBlock): string[] {
  const tool = getTool(block.name);
  if (!tool || block.input === null || validate(tool.schema, block.input)) return block.input === null ? [] : [JSON.stringify(block.input)];
  try { return tool.describe(block.input as never); } catch { return [JSON.stringify(block.input)]; }
}

function toolState(b: ToolBlock): { state: ToolPart['state']; label?: string } {
  switch (b.status) {
    case 'pending': return { state: 'approval-requested' };
    case 'running': return { state: 'input-available' };
    case 'done': return { state: 'output-available' };
    case 'error': return { state: 'output-error' };
    case 'denied': return { state: 'output-denied' };
    case 'aborted': return { state: 'output-denied', label: 'Abgebrochen' };
    default: return { state: 'input-streaming' };
  }
}

function ResultText({ block }: { block: ToolBlock }) {
  if (!block.result || block.status === 'denied' || block.status === 'aborted') return null;
  return (
    <pre
      className={cn(
        'max-h-48 overflow-auto rounded-md bg-field p-1.5 font-mono text-xs whitespace-pre-wrap select-text',
        block.status === 'error' ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {block.result}
    </pre>
  );
}

/** One tool call as a collapsed AI Elements Tool. */
export function ToolItem({ block }: { block: ToolBlock }) {
  const lines = describe(block);
  const { state, label } = toolState(block);
  const mix = block.name === 'analyze_mix' && block.status === 'done' && block.result ? parseMixResult(block.result) : null;
  // Without a valid input describe() falls back to raw JSON, which is no summary.
  const first = lines[0] && !lines[0].startsWith('{') && lines[0] !== toolLabel(block.name) ? lines[0] : '';
  const detail = block.summary ?? first.replace(/^[^:]+:\s*/, '');
  return (
    <Tool defaultOpen={!!mix} className={cn('bg-card/40', block.status === 'error' && 'border-destructive/50')}>
      <ToolHeader
        type="dynamic-tool"
        toolName={block.name}
        state={state}
        title={toolLabel(block.name)}
        status={getStatusBadge(state, label)}
      />
      {detail && <div className="-mt-1 truncate pr-2 pb-1.5 pl-7 text-xs text-muted-foreground">{detail}</div>}
      {block.name === 'prepare_recording' && block.status === 'done' && <RecordNowButton />}
      <ToolContent>
        {mix ? <MixResult sections={mix} /> : (
          <>
            {lines.length > 1 && (
              <ul className="space-y-0.5 text-xs">
                {lines.slice(1).map((l, i) => <li key={i} className="font-mono text-muted-foreground">{l}</li>)}
              </ul>
            )}
            <ResultText block={block} />
          </>
        )}
      </ToolContent>
    </Tool>
  );
}

function selectTarget(input: unknown): { id: string; label: string } | null {
  if (!input || typeof input !== 'object') return null;
  const i = input as Record<string, unknown>;
  if (i.note_ids || i.channel) return { id: 'pianoRoll', label: 'Piano Roll' };
  if (i.clip_ids) return { id: 'playlist', label: 'Playlist' };
  if (i.mixer_track) return { id: 'mixer', label: 'Mixer' };
  if (i.pattern) return { id: 'channelRack', label: 'Channel Rack' };
  return null;
}

/** A `select` call: what was selected plus a link that brings the matching view to the front. */
export function SelectRow({ block }: { block: ToolBlock }) {
  const target = block.status === 'done' ? selectTarget(block.input) : null;
  const text = block.status === 'done' && block.result ? block.result.replace(/\.$/, '') : describe(block)[0] ?? 'Auswahl';
  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-md border bg-card/40 px-2 py-1 text-xs">
      <MousePointer2Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className={cn('min-w-0 flex-1 truncate', block.status === 'error' ? 'text-destructive' : 'text-foreground')} title={text}>{text}</span>
      {target && (
        <Button variant="link" size="xs" className="h-5 px-0 text-xs" onClick={() => useWindows.getState().open(target.id)}>
          Zeigen
        </Button>
      )}
      {block.status !== 'done' && getStatusBadge(toolState(block).state, toolState(block).label)}
    </div>
  );
}

/** A changing call that waits for the user (approval mode "Fragen"). */
export function ApprovalCard({ block }: { block: ToolBlock }) {
  const label = toolLabel(block.name);
  const lines = describe(block);
  return (
    <div className="space-y-2 rounded-md border border-primary/60 bg-primary/5 p-2">
      <div className="flex items-center gap-1.5">
        <ShieldQuestionIcon className="size-3.5 text-primary" />
        <span className="text-xs font-medium">{label}</span>
        <Badge variant="outline" className="ml-auto h-5 px-1.5 text-xs text-primary">Wartet auf dich</Badge>
      </div>
      {lines.length > 0 && (
        <ul className="space-y-0.5 text-xs">
          {lines.map((l, i) => <li key={i} className={i === 0 ? 'text-foreground' : 'font-mono text-muted-foreground'}>{l}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-1">
        <Button size="xs" onClick={() => decide(block.id, true)}>Erlauben</Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="xs" variant="ghost" onClick={() => decide(block.id, 'allow-always')}>Immer erlauben</Button>
          </TooltipTrigger>
          <TooltipContent>{label} ab jetzt ohne Nachfrage ausführen</TooltipContent>
        </Tooltip>
        <Button size="xs" variant="outline" onClick={() => decide(block.id, false)}>Ablehnen</Button>
      </div>
    </div>
  );
}

function StepIcon({ block }: { block: ToolBlock }) {
  if (!block.status || block.status === 'running') return <Loader2Icon className="size-3 shrink-0 animate-spin text-muted-foreground" />;
  if (block.status === 'done') return <CheckIcon className="size-3 shrink-0 text-success" />;
  return <XIcon className="size-3 shrink-0 text-destructive" />;
}

/** All reading calls of a run in one collapsed line: "3 Schritte gelesen". */
export function ReadSteps({ blocks }: { blocks: ToolBlock[] }) {
  const [shown, setShown] = useState<string | null>(null);
  const busy = blocks.some((b) => !b.status || b.status === 'running');
  const n = blocks.length;
  return (
    <Collapsible className="text-xs">
      <CollapsibleTrigger className="group/steps flex w-full items-center gap-1.5 text-muted-foreground hover:text-foreground">
        {busy ? <Loader2Icon className="size-3.5 animate-spin" /> : <BookOpenIcon className="size-3.5" />}
        <span>{n} {n === 1 ? 'Schritt' : 'Schritte'} gelesen</span>
        <ChevronDownIcon className="size-3.5 transition-transform group-data-[state=open]/steps:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-1 space-y-0.5 border-l pl-2">
          {blocks.map((b) => {
            const detail = b.name === 'get_pattern' ? describe(b)[0]?.replace(/^Pattern lesen: /, '') : null;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  className="flex w-full min-w-0 items-center gap-1.5 text-left text-muted-foreground hover:text-foreground"
                  onClick={() => setShown(shown === b.id ? null : b.id)}
                >
                  <StepIcon block={b} />
                  <span className="truncate">{toolLabel(b.name)}{detail ? `: ${detail}` : ''}</span>
                </button>
                {shown === b.id && <div className="mt-1"><ResultText block={b} /></div>}
              </li>
            );
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
