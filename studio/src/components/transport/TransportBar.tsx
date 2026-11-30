'use client';

import { Circle, Metronome, MicVocal, Pause, Play, Redo2, Search, Sparkles, Square, Undo2 } from 'lucide-react';
import { useEffect } from 'react';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { abortMessage } from '@/lib/ai/agent';
import { useChat } from '@/lib/ai/chat';
import { useAiSettings } from '@/lib/ai/settings';
import { useAiUi } from '@/lib/ai/ui';
import { getEngine } from '@/lib/audio/engine';
import { setMelodyGuide, startMelodyAutoSync, useMelodyGuide } from '@/lib/audio/melody';
import { useTransport } from '@/lib/audio/Transport';
import { formatPosition } from '@/lib/model/time';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';
import { stopToStart, toggleRecording, useShellStatus } from '../shell/commands';
import IconButton from '../shell/IconButton';
import { kbd } from '../shell/shortcuts';
import PatternCombobox from './PatternCombobox';
import ProjectMenu from './ProjectMenu';
import TempoPopover, { BpmField } from './TempoPopover';

/**
 * Header in three zones: project menu and undo (left), transport, tempo and pattern (centre),
 * status, search/AI field and the AI sidebar toggle (right).
 */
export default function TransportBar() {
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);

  return (
    <header className="grid h-11 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-border bg-card px-2">
      <div className="flex min-w-0 items-center gap-1">
        <ProjectMenu />
        <Separator orientation="vertical" className="h-4" />
        <IconButton label="Rückgängig" kbd={kbd('undo')} disabled={!canUndo} onClick={() => useStudio.getState().undo()}>
          <Undo2 />
        </IconButton>
        <IconButton label="Wiederholen" kbd={kbd('redo')} disabled={!canRedo} onClick={() => useStudio.getState().redo()}>
          <Redo2 />
        </IconButton>
      </div>

      <div className="flex items-center gap-1">
        <TransportButtons />
        <Position />
        <Separator orientation="vertical" className="mx-0.5 h-4" />
        <BpmField />
        <TempoPopover />
        <MetronomeToggle />
        <Separator orientation="vertical" className="mx-0.5 h-4" />
        <ModeToggle />
        <MelodyGuideToggle />
        <PatternCombobox />
      </div>

      <div className="flex min-w-0 items-center justify-end gap-1.5">
        <Status />
        <SearchField />
        <AiToggle />
      </div>
    </header>
  );
}

function TransportButtons() {
  const playing = useTransport((s) => s.playing);
  const preparing = useTransport((s) => s.preparing);
  const recording = useTransport((s) => s.recording);
  const t = () => getEngine().transport;
  const busy = playing || preparing;
  return (
    <ButtonGroup aria-label="Transport">
      <TipButton
        label={busy ? 'Anhalten' : 'Abspielen'}
        kbd={kbd('play')}
        className={cn(playing && 'bg-success/20 text-success hover:bg-success/30 hover:text-success', preparing && 'animate-pulse')}
        onClick={() => void t().togglePlay()}
      >
        {busy ? <Pause /> : <Play />}
      </TipButton>
      <TipButton label="Stopp und zum Anfang" kbd={kbd('stop')} onClick={stopToStart}>
        <Square />
      </TipButton>
      <TipButton
        label={recording ? 'Aufnahme beenden' : 'Aufnahme'}
        kbd={kbd('record')}
        aria-pressed={recording}
        className={cn('text-destructive hover:text-destructive', recording && 'bg-destructive/20')}
        onClick={toggleRecording}
      >
        <Circle className={cn(recording && 'fill-current')} />
      </TipButton>
    </ButtonGroup>
  );
}

function TipButton({ label, kbd, children, ...props }: React.ComponentProps<typeof Button> & { label: string; kbd?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label={label} {...props}>{children}</Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}{kbd && <Kbd>{kbd}</Kbd>}</TooltipContent>
    </Tooltip>
  );
}

function MetronomeToggle() {
  const metronome = useTransport((s) => s.metronome);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toggle
          size="sm"
          aria-label="Metronom"
          pressed={metronome}
          onPressedChange={(on) => getEngine().transport.setMetronome(on)}
          className="data-[state=on]:text-primary"
        >
          <Metronome />
        </Toggle>
      </TooltipTrigger>
      <TooltipContent side="bottom">Metronom {metronome ? 'aus' : 'ein'}<Kbd>{kbd('metronome')}</Kbd></TooltipContent>
    </Tooltip>
  );
}

function ModeToggle() {
  const mode = useTransport((s) => s.mode);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          value={mode}
          onValueChange={(v) => { if (v === 'pattern' || v === 'song') getEngine().transport.setMode(v); }}
          aria-label="Wiedergabemodus"
        >
          <ToggleGroupItem value="pattern" className="px-2 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">Pattern</ToggleGroupItem>
          <ToggleGroupItem value="song" className="px-2 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">Song</ToggleGroupItem>
        </ToggleGroup>
      </TooltipTrigger>
      <TooltipContent side="bottom">Pattern oder Song abspielen<Kbd>{kbd('mode:toggle')}</Kbd></TooltipContent>
    </Tooltip>
  );
}

function MelodyGuideToggle() {
  const guide = useMelodyGuide();
  const mode = useTransport((s) => s.mode);
  useEffect(() => startMelodyAutoSync(), []);
  if (!guide.available) return null;
  const tip = guide.on
    ? guide.inSync
      ? 'Gesangsmelodie spielt im Song mit. Klick schaltet sie stumm.'
      : 'Gesangsmelodie spielt im Song mit, weicht aber vom Songtext ab (im Piano Roll bearbeitet). Klick schaltet sie stumm.'
    : mode === 'song'
      ? 'Gesangsmelodie im Song mitspielen'
      : 'Gesangsmelodie im Song mitspielen. Schaltet dabei auf Song um.';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toggle
          size="sm"
          aria-label="Gesangsmelodie mitspielen"
          pressed={guide.on}
          onPressedChange={setMelodyGuide}
          className="relative data-[state=on]:text-primary"
        >
          <MicVocal />
          {guide.on && !guide.inSync && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-meter-warn" />}
        </Toggle>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tip}</TooltipContent>
    </Tooltip>
  );
}

// Own component: the position updates every animation frame.
function Position() {
  const position = useTransport((s) => s.position);
  const timeSig = useStudio((s) => s.project.timeSig);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <output
          aria-label="Position"
          className="ml-1 flex h-7 min-w-20 items-center justify-center rounded-md bg-field px-2 font-mono text-[13px] text-success tabular-nums"
        >
          {formatPosition(Math.floor(position), timeSig)}
        </output>
      </TooltipTrigger>
      <TooltipContent side="bottom">Position (Takt:Schlag:Step)</TooltipContent>
    </Tooltip>
  );
}

function Status() {
  const running = useChat((s) => s.running !== null);
  const render = useTransport((s) => s.render);
  const busy = useShellStatus((s) => s.busy);
  return (
    <div className="flex min-w-0 items-center gap-1.5" aria-live="polite">
      {render && (
        <Badge variant="secondary" className="gap-1 font-mono text-2xs tabular-nums">
          <Spinner className="size-3" /> Rendere {render.done}/{render.total}
        </Badge>
      )}
      {busy && !render && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="grid size-7 place-items-center text-muted-foreground"><Spinner className="size-3.5" aria-label={busy} /></span>
          </TooltipTrigger>
          <TooltipContent side="bottom">{busy} …</TooltipContent>
        </Tooltip>
      )}
      {running && (
        <div className="flex min-w-0 items-center gap-1 rounded-md border border-primary/30 bg-primary/10 py-0.5 pr-0.5 pl-2">
          <Sparkles className="size-3 shrink-0 text-primary" />
          <Shimmer as="span" className="truncate text-xs">KI arbeitet …</Shimmer>
          <Button variant="ghost" size="xs" className="h-5 px-1.5 text-xs" onClick={abortMessage}>Abbrechen</Button>
        </div>
      )}
    </div>
  );
}

function SearchField() {
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-7 w-56 min-w-24 shrink justify-start gap-2 px-2 text-xs font-normal text-muted-foreground"
      onClick={() => { useAiUi.getState().closeInline(); useAiUi.getState().setCommandOpen(true); }}
      aria-label="Suchen oder KI fragen"
      aria-keyshortcuts="Meta+K Control+K"
    >
      <Search />
      <span className="min-w-0 flex-1 truncate text-left">Suchen oder KI fragen …</span>
      <Kbd className="text-2xs">{kbd('ai:command')}</Kbd>
    </Button>
  );
}

function AiToggle() {
  const open = useAiUi((s) => s.sidebarOpen);
  const running = useChat((s) => s.running !== null);
  const hasKey = useAiSettings((s) => s.hasKey);
  const refreshKey = useAiSettings((s) => s.refreshKey);
  useEffect(() => { if (hasKey === null) void refreshKey(); }, [hasKey, refreshKey]);
  const noKey = hasKey === false;
  return (
    <IconButton
      label={noKey ? 'KI-Seitenleiste (keine Anmeldung eingetragen)' : open ? 'KI-Seitenleiste ausblenden' : 'KI-Seitenleiste einblenden'}
      kbd={kbd('ai:sidebar')}
      aria-pressed={open}
      variant={open ? 'secondary' : 'ghost'}
      className={cn('relative', open && 'text-primary')}
      onClick={() => useAiUi.getState().toggleSidebar()}
    >
      <Sparkles className={cn(running && 'animate-pulse')} />
      {noKey && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-primary ring-2 ring-card" />}
    </IconButton>
  );
}
