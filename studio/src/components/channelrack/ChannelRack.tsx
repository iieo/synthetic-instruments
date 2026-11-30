'use client';

import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Headphones, Info, Piano, Plus, Scissors, Settings2, Sparkles, VolumeX } from 'lucide-react';
import { getEngine } from '@/lib/audio/engine';
import { useTransport } from '@/lib/audio/Transport';
import { addInstrumentChannel, INSTRUMENT_DRAG_TYPE } from '@/lib/engine/instrumentChannel';
import { getInstrument } from '@/lib/engine/manifest';
import { useManifest } from '@/lib/engine/useManifest';
import { MASTER_ID, TICKS_PER_STEP, type Channel, type Note, type Step } from '@/lib/model/types';
import { noteName } from '@/lib/music/theory';
import { useStudio } from '@/lib/store';
import { useCurrentPatternId, useSession } from '@/lib/store/session';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuShortcut, ContextMenuTrigger } from '@/components/ui/context-menu';
import { MuteToggle, SoloToggle } from '@/components/ui/channel-toggle';
import { Knob } from '@/components/ui/knob';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { aiKeyHint, isAiShortcut, openInlineAt, useLastPointer, type Point } from '../pianoroll/AiMenu';
import { confirmAction } from '../shell/ConfirmDialog';
import { kbd, matches } from '../shell/shortcuts';
import { TOOLBAR_ROW, onToolbarWheel } from '../pianoroll/Toolbar';
import AddChannel from './AddChannel';
import ChannelMenu, { removeChannelWithUndo } from './ChannelMenu';
import ChannelOptions from './ChannelOptions';
import { openInPianoRoll } from './nav';
import { CHANNEL_DRAG_TYPE, HEAD_W, ROW_PAD, STEP_GAP, STEP_PITCH, STEP_W } from './layout';
import PatternBar from './PatternBar';
import { pitchInfo, shiftStepMidi } from './pitch';
import StepMenu, { type StepMenuAt } from './StepMenu';
import NotePreview from './NotePreview';
import StepGraph, { GRAPH_PARAMS, NoteGraph, type GraphParam } from './StepGraph';

const HINT = 'Steps legen fest, wann ein Channel spielt. Die Tonhöhe eines aktiven Steps änderst du mit dem Mausrad auf dem Step (Umschalt: ganze Oktave), über sein Rechtsklick-Menü oder im Graph „Tonhöhe“. Für Melodien mit eigener Länge pro Note öffnest du die Piano Roll über den Knopf am Zeilenende oder per Doppelklick auf den Namen. Spielt ein Channel Noten, zeigt seine Zeile sie als kleine Piano Roll, ein Klick darauf öffnet sie. Der Graph bearbeitet immer den ausgewählten Channel, bei Noten-Channels die Noten selbst. Rechtsklick und Ziehen löscht Steps. Instrumente lassen sich auch aus dem Browser hierher ziehen.';

function Tip({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export default function ChannelRack() {
  useManifest();
  const patternId = useCurrentPatternId();
  const channels = useStudio((s) => s.project.channels);
  const pattern = useStudio((s) => s.project.patterns.find((p) => p.id === patternId)!);
  const selected = useSession((s) => s.selectedChannelId);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [graph, setGraph] = useState<GraphParam | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pointer = useLastPointer();
  const menuAt = useRef<Point | null>(null);
  const stepCount = pattern?.stepCount ?? 16;

  usePlayHighlight(root, stepCount);

  // Keeps the selected channel (and its graph lane) in view, e.g. after a double click on a playlist clip.
  useEffect(() => {
    if (!selected) return;
    const row = root.current?.querySelector<HTMLElement>(`[data-channel-row="${CSS.escape(selected)}"]`);
    const raf = requestAnimationFrame(() => {
      const box = row?.closest<HTMLElement>('[data-rack-scroll]');
      if (!row || !box) return;
      // Vertical only: scrollIntoView would also jump sideways in a wide 64 or 128 step pattern.
      const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
      const header = 24;
      if (r.top < b.top + header) box.scrollTop -= b.top + header - r.top;
      else if (r.bottom > b.bottom) box.scrollTop += Math.min(r.bottom - b.bottom, r.top - b.top - header);
    });
    return () => cancelAnimationFrame(raf);
  }, [selected, graph]);

  const selectedCh = channels.find((c) => c.id === selected);
  const setGraphMode = (v: GraphParam | null) => {
    setGraph(v);
    if (v && !selectedCh && pattern) {
      // Without a selection the lane had nowhere to show; take the first channel that plays something.
      const d = pattern.data;
      const pick = channels.find((c) => d[c.id]?.notes.length || d[c.id]?.steps.some((st) => st.on)) ?? channels[0];
      if (pick) useSession.getState().selectChannel(pick.id);
    }
  };

  const onDrop = (e: React.DragEvent, index?: number) => {
    setDropIndex(null);
    const moving = e.dataTransfer.getData(CHANNEL_DRAG_TYPE);
    if (moving) {
      e.preventDefault();
      const from = channels.findIndex((c) => c.id === moving);
      const to = index ?? channels.length;
      if (from >= 0) useStudio.getState().moveChannel(moving, to > from ? to - 1 : to);
      return;
    }
    const raw = e.dataTransfer.getData(INSTRUMENT_DRAG_TYPE);
    if (!raw) return;
    e.preventDefault();
    try {
      const { instrumentId, pad } = JSON.parse(raw);
      void addInstrumentChannel({ instrumentId, pad, index }).catch(console.warn);
    } catch { /* foreign drag data */ }
  };
  const onDragOver = (e: React.DragEvent, index: number) => {
    const types = e.dataTransfer.types;
    const move = types.includes(CHANNEL_DRAG_TYPE);
    if (!move && !types.includes(INSTRUMENT_DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = move ? 'move' : 'copy';
    setDropIndex(index);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.defaultPrevented) return;
    if (isAiShortcut(e) && !isTyping(e.target) && pattern) {
      e.preventDefault();
      e.stopPropagation();
      const ch = channels.find((c) => c.id === selected);
      if (ch) openInlineAt({ kind: 'channel', channelId: ch.id, patternId: pattern.id }, ch.name, pointer.last.current);
      else openInlineAt({ kind: 'pattern', patternId: pattern.id }, pattern.name, pointer.last.current);
      return;
    }
    if (!selected || isTyping(e.target) || !e.currentTarget.contains(e.target as Node)) return;
    const i = channels.findIndex((c) => c.id === selected);
    if (i < 0) return;
    const a = useStudio.getState();
    const step = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1;
    if (matches(e, 'cr:select') || matches(e, 'cr:move')) {
      e.preventDefault();
      const j = Math.max(0, Math.min(channels.length - 1, i + step));
      if (e.altKey) a.moveChannel(selected, j);
      else useSession.getState().selectChannel(channels[j].id);
    } else if (matches(e, 'cr:rotate')) {
      e.preventDefault();
      a.rotateSteps(patternId, selected, step);
    } else if (matches(e, 'cr:clear')) {
      e.preventDefault();
      a.clearChannelInPattern(patternId, selected);
    } else if (matches(e, 'cr:clone')) {
      e.preventDefault();
      const nid = a.cloneChannel(selected);
      if (nid) useSession.getState().selectChannel(nid);
    } else if (matches(e, 'cr:delete')) {
      e.preventDefault();
      const id = selected;
      void confirmAction({
        title: `„${channels[i].name}“ löschen?`,
        description: `Der Channel verschwindet mit seinen Steps und Noten aus allen Patterns. ${kbd('undo')} holt ihn zurück.`,
        confirmLabel: 'Löschen',
        destructive: true,
      }).then((ok) => {
        if (ok) {
          const cur = useStudio.getState().project.channels;
          const idx = cur.findIndex((c) => c.id === id);
          if (idx >= 0) {
            const nextNeighbour = (cur[idx + 1] ?? cur[idx - 1])?.id;
            removeChannelWithUndo(id);
            if (nextNeighbour) useSession.getState().selectChannel(nextNeighbour);
          }
        }
        root.current?.focus();
      });
    } else if (matches(e, 'cr:pianoRoll') && e.target === e.currentTarget) {
      e.preventDefault();
      openInPianoRoll(selected);
    }
  };

  const openAddChannel = () => requestAnimationFrame(() => setAddOpen(true));

  if (!pattern) return null;

  return (
    <div
      ref={root} data-editor="channelRack" className="@container flex h-full flex-col text-xs outline-none" tabIndex={0} onKeyDown={onKeyDown} onDragLeave={() => setDropIndex(null)}
      onPointerDownCapture={() => { if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true }); }}
      onPointerMove={pointer.onPointerMove} onPointerLeave={pointer.onPointerLeave}
    >
      <PatternBar pattern={pattern} />
      <div className={`${TOOLBAR_ROW} h-9 border-b border-border px-2`} onWheel={onToolbarWheel}>
        <span className="shrink-0 text-muted-foreground @max-[640px]:hidden">Graph</span>
        <ToggleGroup
          type="single" size="sm" variant="outline" spacing={0} className="shrink-0"
          value={graph ?? 'off'} onValueChange={(v) => { if (v) setGraphMode(v === 'off' ? null : (v as GraphParam)); }}
          aria-label="Graph-Editor"
        >
          {[{ id: 'off', label: 'Aus' }, ...GRAPH_PARAMS].map((g) => (
            <ToggleGroupItem
              key={g.id} value={g.id} className="h-7 px-2 text-xs data-[state=on]:bg-primary/15 data-[state=on]:text-primary"
              title={graphTitle(g.id, g.label, selectedCh, pattern?.data[selectedCh?.id ?? '']?.notes.length ?? 0)}
            >
              {g.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {graph && selectedCh
          ? <span className="min-w-0 truncate text-2xs text-muted-foreground">Graph für <span className="font-medium text-foreground">{selectedCh.name}</span></span>
          : <PitchHint channel={selectedCh} />}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Tip label={HINT}>
            <Button variant="ghost" size="icon-sm" aria-label="Hinweise zum Channel Rack"><Info /></Button>
          </Tip>
          <AddChannel open={addOpen} onOpenChange={setAddOpen} />
        </div>
      </div>

      <ContextMenu modal={false}>
        <ContextMenuTrigger
          asChild
          onContextMenu={(e) => {
            // Rows and the graph editor have their own menus or gestures.
            if ((e.target as HTMLElement).closest('[data-channel-row]')) { e.preventDefault(); return; }
            menuAt.current = { x: e.clientX, y: e.clientY };
          }}
        >
          <div
            data-rack-scroll className="min-h-0 flex-1 overflow-auto pb-2" style={{ paddingLeft: ROW_PAD }}
            onDragOver={(e) => onDragOver(e, channels.length)} onDrop={(e) => onDrop(e, dropIndex ?? undefined)}
          >
            {channels.length > 0 && <ColumnHeader stepCount={pattern.stepCount} />}
            {channels.map((ch, i) => {
              const d = pattern.data[ch.id];
              return (
                <div key={ch.id} data-channel-row={ch.id} onDragOver={(e) => { e.stopPropagation(); onDragOver(e, i); }} onDrop={(e) => { e.stopPropagation(); onDrop(e, i); }}>
                  {dropIndex === i && <div className="h-0.5 rounded bg-primary" />}
                  <ChannelRow
                    channel={ch}
                    steps={d?.steps}
                    stepCount={pattern.stepCount}
                    patternId={pattern.id}
                    notes={d?.notes}
                    selected={selected === ch.id}
                    renaming={renaming === ch.id}
                    optionsOpen={expanded === ch.id}
                    onRenamed={() => setRenaming(null)}
                    onOptions={(open) => setExpanded(open ? ch.id : null)}
                    onRename={(id) => setRenaming(id)}
                  />
                  {graph && selected === ch.id && (d?.notes.length ? (
                    <NoteGraph channel={ch} patternId={pattern.id} notes={d.notes} stepCount={pattern.stepCount} param={graph} offsetLeft={HEAD_W} />
                  ) : (
                    <StepGraph
                      channel={ch}
                      patternId={pattern.id}
                      steps={d?.steps ?? Array.from({ length: pattern.stepCount }, () => ({ on: false, velocity: 0.8 }))}
                      param={graph}
                      offsetLeft={HEAD_W}
                    />
                  ))}
                </div>
              );
            })}
            {dropIndex === channels.length && <div className="h-0.5 rounded bg-primary" />}
            {channels.length === 0 && (
              <div className="mt-2 mr-2 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center">
                <p className="text-xs text-muted-foreground">Noch keine Channels. Füge ein Instrument hinzu oder ziehe eins aus dem Browser hierher.</p>
                <AddChannel />
              </div>
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-52" onCloseAutoFocus={(e) => e.preventDefault()}>
          <ContextMenuItem className="h-7 text-xs" onSelect={openAddChannel}>
            <Plus /> Channel hinzufügen …
          </ContextMenuItem>
          <ContextMenuItem className="h-7 text-xs" onSelect={() => openInlineAt({ kind: 'pattern', patternId: pattern.id }, pattern.name, menuAt.current)}>
            <Sparkles className="text-primary" /> Pattern mit KI …
            <ContextMenuShortcut className="text-2xs">{aiKeyHint()}</ContextMenuShortcut>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </div>
  );
}

function graphTitle(id: string, label: string, ch: Channel | undefined, noteCount: number): string {
  if (id === 'off') return 'Graph-Editor ausblenden';
  const who = ch ? `„${ch.name}“` : 'den ausgewählten Channel (Klick auf einen Namen wählt ihn)';
  if (noteCount > 0) {
    return id === 'midi'
      ? `Graph-Editor für ${who}: der Channel spielt Noten, ihre Tonhöhe änderst du in der Piano Roll.`
      : `Graph-Editor: ${label} der ${noteCount} Noten von ${who}, ein Balken pro Note.`;
  }
  return id === 'midi'
    ? `Graph-Editor: Tonhöhe pro Step für ${who}. Höher ziehen spielt den Step höher.`
    : `Graph-Editor: ${label} pro Step für ${who}.`;
}

/** Tells where pitch lives, as long as a pitched channel is selected. */
function PitchHint({ channel }: { channel: Channel | undefined }) {
  useManifest();
  if (!channel || !pitchInfo(channel).pitched) return null;
  return (
    <span className="min-w-0 truncate text-2xs text-muted-foreground @max-[860px]:hidden">
      Tonhöhe: Mausrad auf einem aktiven Step, Umschalt für Oktaven
    </span>
  );
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

/** Marks the playing step in every row via DOM attributes, so playback doesn't re-render React. */
function usePlayHighlight(root: React.RefObject<HTMLDivElement | null>, stepCount: number) {
  useEffect(() => {
    const transport = getEngine().transport;
    let current = -1;
    let headX = -1;
    const apply = (idx: number) => {
      if (idx === current || !root.current) return;
      for (const row of root.current.querySelectorAll<HTMLElement>('[data-steps]')) {
        row.children[current]?.removeAttribute('data-play');
        if (idx >= 0) row.children[idx]?.setAttribute('data-play', '');
      }
      current = idx;
    };
    // Rows that show notes instead of step buttons get a line (NotePreview).
    const applyHead = (x: number) => {
      if (x === headX || !root.current) return;
      for (const head of root.current.querySelectorAll<HTMLElement>('[data-note-head]')) {
        head.style.display = x < 0 ? 'none' : '';
        head.style.transform = `translateX(${x}px)`;
      }
      headX = x;
    };
    const offPos = transport.onPosition((tick) => {
      const pattern = useTransport.getState().mode === 'pattern';
      apply(pattern ? Math.floor(tick / TICKS_PER_STEP) % stepCount : -1);
      applyHead(pattern ? Math.round((tick / TICKS_PER_STEP) * STEP_PITCH) : -1);
    });
    const offState = useTransport.subscribe((s) => { if (!s.playing) { apply(-1); applyHead(-1); } });
    return () => { offPos(); offState(); apply(-1); applyHead(-1); };
  }, [root, stepCount]);
}

/** Widths of the head columns; the header row and every channel row share them. */
const COL = { toggle: 'w-6', knob: 'w-6', track: 'w-9' };

function ColumnHeader({ stepCount }: { stepCount: number }) {
  return (
    <div className="sticky top-0 z-10 flex h-6 items-center bg-background text-2xs text-muted-foreground select-none">
      <div className="flex shrink-0 items-center gap-1 pl-1" style={{ width: HEAD_W }}>
        <span className={cn(COL.toggle, 'text-center')} title="Stumm">M</span>
        <span className={cn(COL.toggle, 'text-center')} title="Solo">S</span>
        <span className={cn(COL.knob, 'text-center')}>Vol</span>
        <span className={cn(COL.knob, 'text-center')}>Pan</span>
        <span className={cn(COL.track, 'text-center')}>Spur</span>
        <span className="pl-2">Channel</span>
      </div>
      <div className="flex font-mono tabular-nums" style={{ gap: STEP_GAP }}>
        {Array.from({ length: stepCount }, (_, i) => (
          <span key={i} className={cn('text-center', i % 4 ? 'opacity-0' : '')} style={{ width: STEP_W }}>{i + 1}</span>
        ))}
      </div>
    </div>
  );
}

function MiniKnob({ label, value, min, max, reset, origin, format, onChange }: {
  label: string; value: number; min: number; max: number; reset: number; origin?: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn(COL.knob, 'flex shrink-0 justify-center')}>
          <Knob
            aria-label={label} className="[--knob-size:1.25rem] gap-0" value={value} min={min} max={max} step={0.01}
            largeStep={0.1} resetValue={reset} origin={origin} format={format} sensitivity={150}
            onValueChange={(v) => onChange(v)}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {label} <span className="font-mono tabular-nums">{format(value)}</span>
        <span className="opacity-70">· Doppelklick setzt zurück</span>
      </TooltipContent>
    </Tooltip>
  );
}

interface RowProps {
  channel: Channel;
  steps: Step[] | undefined;
  stepCount: number;
  patternId: string;
  notes: Note[] | undefined;
  selected: boolean;
  renaming: boolean;
  optionsOpen: boolean;
  onRenamed: () => void;
  onOptions: (open: boolean) => void;
  onRename: (id: string) => void;
}

function stepTitle(i: number, on: boolean, note: string | null): string {
  const head = `Step ${i + 1}${on && note ? `, ${note}` : ''}.`;
  if (!note) return `${head} Klick setzt oder löscht, Ziehen malt, Rechtsklick: Menü.`;
  return on
    ? `${head} Mausrad: Tonhöhe in Halbtönen, mit Umschalt in Oktaven. Klick löscht, Rechtsklick: Menü.`
    : `${head} Klick setzt den Step, danach stellst du mit dem Mausrad die Tonhöhe ein.`;
}

const ChannelRow = memo(function ChannelRow(props: RowProps) {
  const { channel: ch, steps, stepCount, patternId, notes, selected, renaming, optionsOpen, onRenamed, onOptions, onRename } = props;
  const a = useStudio.getState();
  useManifest(); // memo row: re-render once the manifest arrives
  const mixerTracks = useStudio((s) => s.project.mixer.tracks);
  const inst = getInstrument(ch.instrumentId);
  const missing = !inst || !inst.available;
  // Paint gesture: steps change locally and commit as one undo step on release.
  // A right press that stays on one step opens the step menu instead of deleting (`menu`).
  const [paint, setPaint] = useState<{ value: boolean; idx: Set<number>; menu?: StepMenuAt } | null>(null);
  const [menu, setMenu] = useState<StepMenuAt | null>(null);
  const pitch = pitchInfo(ch);
  const noteCount = notes?.length ?? 0;
  const showNotes = noteCount > 0;
  const stepsEl = useRef<HTMLDivElement>(null);
  const latest = useRef({ ch, steps, patternId, pitched: pitch.pitched });
  useEffect(() => { latest.current = { ch, steps, patternId, pitched: pitch.pitched }; });

  // Native listener: React's wheel handler is passive and could not stop the rack from scrolling.
  useEffect(() => {
    const el = stepsEl.current;
    if (!el) return;
    let acc = 0;
    let previewTimer: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      const { ch, steps, patternId, pitched } = latest.current;
      const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-step]');
      const i = cell ? Number(cell.dataset.step) : -1;
      if (!pitched || i < 0 || !steps?.[i]?.on) return;
      e.preventDefault();
      // Shift turns the wheel horizontal on macOS, so take whichever axis moved.
      const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      acc += e.deltaMode === 1 ? raw * 16 : raw;
      if (Math.abs(acc) < 40) return;
      const dir = acc < 0 ? 1 : -1;
      acc = 0;
      const midi = shiftStepMidi(patternId, ch, i, dir * (e.shiftKey ? 12 : 1));
      useSession.getState().selectChannel(ch.id);
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => { void getEngine().previewChannel(ch.id, midi, steps[i].velocity).catch(() => {}); }, 120);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { el.removeEventListener('wheel', onWheel); clearTimeout(previewTimer); };
  }, [showNotes]);

  useEffect(() => {
    if (!paint) return;
    const up = () => {
      const a = useStudio.getState();
      const base = steps ?? [];
      if (paint.menu && paint.idx.size === 1) {
        setMenu(paint.menu);
      } else if (paint.idx.size === 1) {
        const [i] = paint.idx;
        a.setStep(patternId, ch.id, i, paint.value);
      } else if (paint.idx.size > 1) {
        const next = Array.from({ length: stepCount }, (_, i) => {
          const s = base[i] ?? { on: false, velocity: 0.8 };
          return paint.idx.has(i) ? { ...s, on: paint.value } : s;
        });
        a.setSteps(patternId, ch.id, next);
      }
      setPaint(null);
    };
    const cancel = () => setPaint(null);
    window.addEventListener('mouseup', up);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('mouseup', up);
      window.removeEventListener('blur', cancel);
    };
  }, [paint, steps, stepCount, patternId, ch.id]);

  const down = (i: number, e: React.MouseEvent) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    useSession.getState().selectChannel(ch.id);
    const right = e.button === 2;
    const value = right ? false : !steps?.[i]?.on;
    setPaint({ value, idx: new Set([i]), menu: right ? { x: e.clientX, y: e.clientY, step: i } : undefined });
    if (value) void getEngine().previewChannel(ch.id, steps?.[i]?.midi, steps?.[i]?.velocity ?? 0.8).catch(() => {});
  };
  const enter = (i: number) => {
    setPaint((prev) => (!prev || prev.idx.has(i) ? prev : { ...prev, idx: new Set(prev.idx).add(i) }));
  };

  const painting = paint && !(paint.menu && paint.idx.size === 1);
  const stepOn = (i: number) => (painting && paint.idx.has(i) ? paint.value : !!steps?.[i]?.on);
  const trackIndex = mixerTracks.findIndex((t) => t.id === ch.mixerTrack);
  const trackLabel = (id: string, i: number) => (id === MASTER_ID ? 'M' : String(i));

  return (
    <div
      className={cn('group/row mb-1 flex h-7 items-center rounded-md', selected && 'bg-accent/50')}
      onContextMenu={(e) => {
        e.preventDefault();
        const t = e.target as HTMLElement;
        if (t === e.currentTarget || t.hasAttribute('data-steps')) {
          useSession.getState().selectChannel(ch.id);
          setMenu({ x: e.clientX, y: e.clientY });
        }
      }}
    >
      <div className="flex shrink-0 items-center gap-1 pl-1" style={{ width: HEAD_W }}>
        <Tip label="Stumm, Rechtsklick: Solo">
          <span className="inline-flex">
            <MuteToggle
              size="sm" variant="ghost" className={COL.toggle} pressed={!!ch.mute}
              onPressedChange={(p) => a.updateChannel(ch.id, { mute: p })}
              onContextMenu={(e) => { e.preventDefault(); a.updateChannel(ch.id, { solo: !ch.solo }); }}
            >
              <VolumeX />
            </MuteToggle>
          </span>
        </Tip>
        <Tip label="Solo">
          <span className="inline-flex">
            <SoloToggle size="sm" variant="ghost" className={COL.toggle} pressed={!!ch.solo} onPressedChange={(p) => a.updateChannel(ch.id, { solo: p })}>
              <Headphones />
            </SoloToggle>
          </span>
        </Tip>
        <MiniKnob
          label="Lautstärke" value={ch.volume} min={0} max={1.25} reset={0.8}
          format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => a.updateChannel(ch.id, { volume: v })}
        />
        <MiniKnob
          label="Panorama" value={ch.pan} min={-1} max={1} reset={0} origin={0}
          format={(v) => (Math.abs(v) < 0.005 ? 'Mitte' : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? 'L' : 'R'}`)}
          onChange={(v) => a.updateChannel(ch.id, { pan: v })}
        />
        <Select value={ch.mixerTrack} onValueChange={(v) => a.updateChannel(ch.id, { mixerTrack: v })}>
          <Tip label={`Mixer-Spur: ${mixerTracks[trackIndex]?.name ?? 'keine'}`}>
            <SelectTrigger
              size="sm" aria-label="Mixer-Spur"
              className={cn(COL.track, 'h-5! shrink-0 justify-center gap-0 rounded-full px-1! font-mono text-2xs text-primary tabular-nums [&>svg]:hidden')}
            >
              <SelectValue>{trackIndex >= 0 ? trackLabel(ch.mixerTrack, trackIndex) : '?'}</SelectValue>
            </SelectTrigger>
          </Tip>
          <SelectContent position="popper" className="max-h-72">
            {mixerTracks.map((t, i) => (
              <SelectItem key={t.id} value={t.id} className="text-xs">
                <span className="w-5 font-mono text-2xs text-muted-foreground tabular-nums">{trackLabel(t.id, i)}</span>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ChannelOptions channel={ch} open={optionsOpen} onOpenChange={onOptions}>
          <div className="flex min-w-0 flex-1 items-center gap-0.5">
            {renaming ? (
              <input
                autoFocus
                defaultValue={ch.name}
                aria-label="Channel-Name"
                autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                className="h-6 min-w-0 flex-1 rounded-md border border-ring bg-field px-2 text-xs outline-none"
                onBlur={(e) => { a.updateChannel(ch.id, { name: e.target.value.trim() || ch.name }); onRenamed(); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') onRenamed();
                  e.stopPropagation();
                }}
              />
            ) : (
              <ChannelMenu channelId={ch.id} patternId={patternId} onRename={onRename} onOptions={() => onOptions(true)}>
                <button
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData(CHANNEL_DRAG_TYPE, ch.id); e.dataTransfer.effectAllowed = 'move'; }}
                  className={cn(
                    'flex h-6 min-w-0 flex-1 items-center gap-1 truncate rounded-md border px-2 text-left text-xs transition-colors hover:border-ring/60',
                    selected ? 'border-primary' : 'border-border',
                    missing && 'text-destructive line-through',
                  )}
                  style={{ background: `linear-gradient(90deg, ${ch.color}55, transparent)` }}
                  title={missing ? `Instrument ${ch.instrumentId} fehlt` : `${inst.name}${ch.pad ? `, ${ch.pad}` : ''}. Klick wählt, Doppelklick öffnet die Piano Roll, Rechtsklick: Menü, Ziehen sortiert um.`}
                  onClick={() => useSession.getState().selectChannel(ch.id)}
                  onDoubleClick={() => openInPianoRoll(ch.id)}
                >
                  {ch.cutGroup ? (
                    <span className="flex shrink-0 items-center text-2xs text-muted-foreground" title={`Cut-Gruppe ${ch.cutGroup}`}>
                      <Scissors className="size-3" />{ch.cutGroup}
                    </span>
                  ) : null}
                  <span className="truncate">{ch.name}</span>
                </button>
              </ChannelMenu>
            )}
            <Tip label="Optionen">
              <Button
                variant="ghost" size="icon-xs" aria-label={`Optionen für ${ch.name}`}
                className={cn('shrink-0 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100', (selected || optionsOpen) && 'opacity-100')}
                onClick={() => onOptions(!optionsOpen)}
              >
                <Settings2 />
              </Button>
            </Tip>
          </div>
        </ChannelOptions>
        <span className="w-1" />
      </div>
      {showNotes ? (
        <NotePreview
          notes={notes!} steps={steps} stepCount={stepCount} color={ch.color} name={ch.name}
          onOpen={() => openInPianoRoll(ch.id)}
        />
      ) : <div ref={stepsEl} data-steps className="flex items-center" style={{ gap: STEP_GAP }}>
        {Array.from({ length: stepCount }, (_, i) => {
          const on = stepOn(i);
          const dark = Math.floor(i / 4) % 2 === 1;
          const vel = steps?.[i]?.velocity ?? 0.8;
          const override = steps?.[i]?.midi;
          const midi = override ?? ch.rootMidi;
          const label = pitch.pitched && on && override !== undefined ? noteName(override) : null;
          return (
            <button
              key={i}
              data-step={i}
              aria-label={pitch.pitched && on ? `Step ${i + 1}, ${noteName(midi)}` : `Step ${i + 1}`}
              aria-pressed={on}
              title={stepTitle(i, on, pitch.pitched ? noteName(midi) : null)}
              className={cn(
                'flex h-6 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-black/40 font-mono text-[8px] leading-none font-semibold text-primary-foreground data-[play]:border-foreground data-[play]:brightness-150',
                on ? 'bg-primary' : dark ? 'bg-chart-5/20 hover:bg-chart-5/30' : 'bg-accent hover:bg-muted-foreground/40',
              )}
              style={{ width: STEP_W, ...(on ? { opacity: 0.45 + 0.55 * vel } : null) }}
              onMouseDown={(e) => down(i, e)}
              onMouseEnter={() => enter(i)}
            >
              {label}
            </button>
          );
        })}
      </div>}
      <Tip label={noteCount > 0
        ? `Piano Roll öffnen: ${noteCount} ${noteCount === 1 ? 'Note' : 'Noten'} mit Tonhöhe und Länge`
        : 'Piano Roll öffnen: Noten mit eigener Tonhöhe und Länge setzen'}
      >
        <Button
          variant="ghost" size="xs" aria-label={`Piano Roll für ${ch.name}`}
          className={cn(
            'ml-2 shrink-0 text-2xs text-muted-foreground tabular-nums',
            noteCount === 0 && !selected && 'opacity-50 group-hover/row:opacity-100 focus-visible:opacity-100',
          )}
          onClick={() => openInPianoRoll(ch.id)}
        >
          <Piano />
          {selected ? <span>Piano Roll{noteCount > 0 ? ` · ${noteCount}` : ''}</span> : noteCount > 0 && <span className="font-mono">{noteCount}</span>}
        </Button>
      </Tip>
      {menu && <StepMenu at={menu} channelId={ch.id} patternId={patternId} onClose={() => setMenu(null)} />}
    </div>
  );
});
