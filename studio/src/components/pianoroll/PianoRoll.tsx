'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Brush, Eraser, Info, Layers, MousePointer2, Pencil, Scissors, Sparkles, VolumeX, ZoomIn, ZoomOut, type LucideIcon,
} from 'lucide-react';
import { getEngine } from '@/lib/audio/engine';
import { noteRequest } from '@/lib/audio/events';
import { useTransport } from '@/lib/audio/Transport';
import { getInstrument, rangeFor, resolveOptions } from '@/lib/engine/manifest';
import { useManifest } from '@/lib/engine/useManifest';
import { patternLengthTicks, secondsPerTick, ticksPerBar, ticksPerBeat } from '@/lib/model/time';
import { PPQ, type Channel, type Clip, type Note, type Pattern, type PlaylistTrack, type TimeSignature } from '@/lib/model/types';
import { MELODY_NAME } from '@/lib/audio/melody';
import { melodyTicks, type SongLyrics } from '@/lib/music/lyrics';
import {
  CHORDS, GRIDS, NOTE_NAMES, SCALES, detectChord, duplicate, floorTick, gridTicks, snapMidiToScale, snapTick, stampChord,
  type NoteLike, type NoteOp,
} from '@/lib/music';
import { askAi } from '@/lib/ai/ask';
import type { AiScope } from '@/lib/ai/ui';
import { useStudio } from '@/lib/store';
import type { NoteInput, NotePatch } from '@/lib/store/slices/patterns';
import { useCurrentPatternId, useSession } from '@/lib/store/session';
import { AiMenu, AiMenuButton, aiKeyHint, isAiShortcut, openInlineAt, useLastPointer, type AiItem } from './AiMenu';
import { MoreMenu, TOOLBAR_ROW, onToolbarWheel } from './Toolbar';
import { clipboardNotes, copyToClipboard } from './clipboard';
import { useRollContext } from './context';
import { drawMain, drawOverlay } from './draw';
import {
  KEYS_W, centerView, chordRoot, clamp, clampRow, clampView, gridH, hitNote, initialState, laneValue, movedNotes,
  padIndex, regionAt, resizedNotes, revealSelection, rowCount, rowOf, setRowHeight, tickToX, xToTick, yToRow, zoomX,
  type DNote, type Ghost, type LaneMode, type MoveDrag, type RollState, type Tool,
} from './state';
import ToolsMenu from './ToolsMenu';
import NoteMenu, { type NoteMenuActions, type NoteMenuState } from './NoteMenu';
import { kbd, matches, registerEditorZoom } from '../shell/shortcuts';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const EMPTY: Note[] = [];

const TOOLS: { id: Tool; label: string; icon: LucideIcon; title: string }[] = [
  { id: 'draw', label: 'Stift', icon: Pencil, title: 'Klick setzt eine Note, Ziehen verschiebt, rechter Rand ändert die Länge. Rechtsklick öffnet das Menü, Rechtsklick und Ziehen löscht.' },
  { id: 'paint', label: 'Pinsel', icon: Brush, title: 'Ziehen malt mehrere Noten' },
  { id: 'select', label: 'Auswahl', icon: MousePointer2, title: 'Rechteck ziehen, Strg+Klick schaltet einzelne Noten um' },
  { id: 'delete', label: 'Löschen', icon: Eraser, title: 'Klicken oder über Noten ziehen' },
  { id: 'mute', label: 'Stumm', icon: VolumeX, title: 'Klicken oder Ziehen schaltet Noten stumm und wieder ein' },
  { id: 'slice', label: 'Schneiden', icon: Scissors, title: 'Senkrecht über Noten ziehen' },
];

/** A right-click that has not moved yet: on release it opens the menu instead of erasing. */
interface RightClick { x: number; y: number; cx: number; cy: number; tick: number; hit: string | null; moved: boolean }
const MENU_SLOP = 4;

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

const stripId = (n: NoteLike): NoteInput => {
  const { id: _id, hot: _hot, ...rest } = n as DNote;
  return rest;
};

const Sep = () => <Separator orientation="vertical" className="mx-0.5 !h-4 shrink-0" />;

function Pick({ value, onChange, options, label, className }: {
  value: string; onChange: (v: string) => void; options: { id: string; name: string }[]; label: string; className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className={`h-7 min-w-0 text-xs ${className ?? ''}`} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent position="popper" className="max-h-72">
        {options.map((o) => <SelectItem key={o.id} value={o.id} className="text-xs">{o.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function Tip({ tip, children }: { tip: React.ReactNode; children: React.ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

const GHOST_KEY = 'synth.pianoRoll.otherChannels';

/** "Andere Channels anzeigen", remembered per browser. */
function useGhostPref(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => {
    try { return localStorage.getItem(GHOST_KEY) !== '0'; } catch { return true; }
  });
  const set = useCallback((v: boolean) => {
    setOn(v);
    try { localStorage.setItem(GHOST_KEY, v ? '1' : '0'); } catch { /* storage blocked */ }
  }, []);
  return [on, set];
}

function OthersTip({ on, names }: { on: boolean; names: string[] }) {
  return (
    <div className="max-w-72 whitespace-normal">
      <div className="font-medium">Andere Channels {on ? 'ausblenden' : 'anzeigen'}</div>
      <div className="mt-0.5 opacity-80">
        Zeigt die Noten der anderen Instrumente blass in ihrer Farbe: aus diesem Pattern und aus Clips, die in der Playlist gleichzeitig laufen.
      </div>
      {names.length > 0 && <div className="mt-1 opacity-80">Zu sehen: {names.join(', ')}</div>}
    </div>
  );
}

/**
 * Notes of the other channels as ghosts: those of the same pattern, and those of pattern clips that play in
 * the playlist while the clip of this pattern does (the clip the roll was opened from, else its first clip).
 * After a split into one pattern per instrument, that is where melody, bass and chords live.
 */
function collectGhosts(
  ch: Channel | undefined, pattern: Pattern | undefined, channels: Channel[], patterns: Pattern[],
  clips: Clip[], tracks: PlaylistTrack[], contextClipId: string | null,
  pads: { id: string }[] | null, ts: TimeSignature,
): { ghosts: Ghost[]; ghostNames: string[] } {
  const ghosts: Ghost[] = [];
  const names = new Set<string>();
  if (!ch || !pattern) return { ghosts, ghostNames: [] };
  const byId = new Map(channels.map((c) => [c.id, c]));
  const accepts = (other: Channel) => other.id !== ch.id
    && (pads ? other.instrumentId === ch.instrumentId : !getInstrument(other.instrumentId)?.pads?.length);
  const push = (other: Channel, n: Note, start: number) => {
    const row = pads ? pads.findIndex((p) => p.id === (n.pad ?? other.pad)) : 127 - n.midi;
    if (row < 0) return;
    ghosts.push({ start, length: n.length, row, color: other.color });
    names.add(other.name);
  };
  for (const other of channels) {
    if (!accepts(other)) continue;
    for (const n of pattern.data[other.id]?.notes ?? []) if (!n.mute) push(other, n, n.start);
  }

  const own = (c: Clip) => c.kind === 'pattern' && c.patternId === pattern.id;
  const anchor = clips.find((c) => c.id === contextClipId && own(c)) ?? clips.find((c) => own(c) && !c.mute);
  if (anchor) {
    const mutedTracks = new Set(tracks.filter((t) => t.mute).map((t) => t.id));
    const origin = anchor.start - (anchor.kind === 'pattern' ? anchor.offset : 0);
    const w0 = Math.max(origin, anchor.start);
    const w1 = Math.min(origin + patternLengthTicks(pattern, ts), anchor.start + anchor.length);
    for (const oc of clips) {
      if (oc.kind !== 'pattern' || oc.patternId === pattern.id || oc.mute || mutedTracks.has(oc.trackId)) continue;
      if (oc.start >= w1 || oc.start + oc.length <= w0) continue;
      const op = patterns.find((x) => x.id === oc.patternId);
      if (!op) continue;
      const len = patternLengthTicks(op, ts);
      const base = oc.start - oc.offset;
      const k0 = Math.max(0, Math.floor((Math.max(w0, oc.start) - base) / len) - 1);
      const k1 = Math.floor((Math.min(w1, oc.start + oc.length) - base) / len);
      for (const [cid, d] of Object.entries(op.data)) {
        const other = byId.get(cid);
        if (!other || !d.notes.length || !accepts(other)) continue;
        for (let k = k0; k <= k1; k++) {
          for (const n of d.notes) {
            const g = base + k * len + n.start;
            if (n.mute || g < oc.start || g >= oc.start + oc.length || g + n.length <= w0 || g >= w1) continue;
            push(other, n, g - origin);
          }
        }
      }
    }
  }
  return { ghosts, ghostNames: [...names] };
}

/** Syllables of the lyrics melody on the notes of the "Gesangsmelodie" channel (written there at the same ticks). */
function syllableLabels(ch: Channel | undefined, notes: Note[], lyrics: SongLyrics | null | undefined, ts: TimeSignature): Map<string, string> | null {
  if (!ch || ch.name !== MELODY_NAME || !lyrics || !notes.length) return null;
  const text = new Map<string, string>();
  for (const m of melodyTicks(lyrics, ticksPerBeat(ts), ts.num)) if (m.text) text.set(`${m.tick}:${m.midi}`, m.text);
  if (!text.size) return null;
  const out = new Map<string, string>();
  for (const n of notes) {
    const t = text.get(`${n.start}:${n.midi}`);
    if (t) out.set(n.id, t);
  }
  return out.size ? out : null;
}

export default function PianoRoll() {
  const { manifest } = useManifest();
  const patternId = useCurrentPatternId();
  const patterns = useStudio((s) => s.project.patterns);
  const channels = useStudio((s) => s.project.channels);
  const timeSig = useStudio((s) => s.project.timeSig);
  const selectedId = useSession((s) => s.selectedChannelId);
  const clips = useStudio((s) => s.project.playlist.clips);
  const tracks = useStudio((s) => s.project.playlist.tracks);
  const contextClipId = useRollContext((s) => s.clipId);
  const pattern = patterns.find((p) => p.id === patternId) ?? patterns[0];
  const ch = channels.find((c) => c.id === selectedId) ?? channels[0];

  const [tool, setTool] = useState<Tool>('draw');
  const [snapId, setSnapId] = useState('1/16');
  const [slideMode, setSlideMode] = useState(false);
  const [showGhosts, setShowGhosts] = useGhostPref();
  const [scaleRoot, setScaleRoot] = useState(0);
  const [scaleId, setScaleId] = useState('');
  const [snapScale, setSnapScale] = useState(false);
  const [chordId, setChordId] = useState('');
  const [inversion, setInversion] = useState(0);
  const [laneMode, setLaneMode] = useState<LaneMode>('velocity');
  const [selInfo, setSelInfo] = useState<{ count: number; chord: string | null }>({ count: 0, chord: null });
  const [aiMenu, setAiMenu] = useState<{ x: number; y: number; items: AiItem[]; header: string } | null>(null);
  const [noteMenu, setNoteMenu] = useState<(NoteMenuState & { pasteAt: number }) | null>(null);
  const rightClick = useRef<RightClick | null>(null);
  const pointer = useLastPointer();
  /** Last selection this editor wrote to the session, to tell it apart from one set from outside. */
  const published = useRef<string[] | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [rowH, setRowH] = useState(14);
  const S = useRef<RollState>(initialState());
  const raf = useRef(0);

  const inst = ch ? getInstrument(ch.instrumentId) : undefined;
  const pads = inst?.pads?.length ? inst.pads : null;
  const padMode = !!pads;
  const notes = (ch && pattern?.data[ch.id]?.notes) || EMPTY;
  const range = useMemo<[number, number] | null>(
    () => (inst && ch && !inst.pads?.length ? rangeFor(inst, resolveOptions(inst, ch.pad, ch.options)) : null),
    [inst, ch],
  );

  const { ghosts, ghostNames } = useMemo(
    () => collectGhosts(ch, pattern, channels, patterns, clips, tracks, contextClipId, pads, timeSig),
    // `manifest`: getInstrument() only answers once it has loaded.
    [ch, pattern, channels, patterns, clips, tracks, contextClipId, pads, timeSig, manifest], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const lyrics = useStudio((s) => s.project.lyrics);
  const labels = useMemo(() => syllableLabels(ch, notes, lyrics, timeSig), [ch, notes, lyrics, timeSig]);

  // ---------- drawing ----------

  const paintOverlay = useCallback(() => {
    const s = S.current, ctx = overlayRef.current?.getContext('2d');
    if (!ctx || !s.w) return;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    drawOverlay(ctx, s);
  }, []);

  const paint = useCallback(() => {
    const s = S.current, ctx = mainRef.current?.getContext('2d');
    if (!ctx || !s.w || !s.h) return;
    if (s.needCenter) { centerView(s); s.needCenter = false; }
    if (s.reveal) { revealSelection(s); s.reveal = false; }
    clampView(s);
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    drawMain(ctx, s);
    paintOverlay();
  }, [paintOverlay]);

  const requestDraw = useCallback(() => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => { raf.current = 0; paint(); });
  }, [paint]);

  // Reset the id too: under StrictMode the cleanup runs once on mount, and a stale id would block requestDraw for good.
  useEffect(() => () => { cancelAnimationFrame(raf.current); raf.current = 0; }, []);

  // ---------- selection ----------

  const updateSelInfo = useCallback(() => {
    const s = S.current;
    const sel = s.notes.filter((n) => s.sel.has(n.id));
    setSelInfo({ count: sel.length, chord: !s.pads && sel.length > 1 ? detectChord(sel.map((n) => n.midi)) : null });
  }, []);

  /** Mirrors the local selection into useSession.noteSelection. */
  const publishSel = useCallback(() => {
    const sel = S.current.sel, cur = useSession.getState().noteSelection;
    if (cur.length === sel.size && cur.every((id) => sel.has(id))) return;
    const ids = [...sel];
    published.current = ids;
    useSession.getState().setNoteSelection(ids);
  }, []);

  const setSelection = useCallback((ids: string[]) => {
    S.current.sel = new Set(ids);
    updateSelInfo();
    publishSel();
    requestDraw();
  }, [updateSelInfo, publishSel, requestDraw]);

  /** Reads the notes straight from the store, so a selection set right after an edit sees the new ids. */
  const refreshNotes = useCallback(() => {
    const s = S.current;
    const p = useStudio.getState().project.patterns.find((x) => x.id === s.pid);
    s.notes = (s.cid && p?.data[s.cid]?.notes) || EMPTY;
  }, []);

  /** Takes over a selection from the session (e.g. set by the AI), limited to the notes shown here. */
  const adoptSel = useCallback((ids: readonly string[]) => {
    const s = S.current;
    refreshNotes();
    const have = new Set(s.notes.map((n) => n.id));
    s.sel = new Set(ids.filter((id) => have.has(id)));
    if (s.sel.size) s.reveal = true;
    updateSelInfo();
    requestDraw();
  }, [refreshNotes, updateSelInfo, requestDraw]);

  useEffect(() => useSession.subscribe((st, prev) => {
    if (st.noteSelection === prev.noteSelection || st.noteSelection === published.current) return;
    adoptSel(st.noteSelection);
  }), [adoptSel]);

  // Mirror React state into the ref the canvas code reads.
  useLayoutEffect(() => {
    const s = S.current;
    // On a view change the effect below decides about the selection; publishing here would wipe one set from outside.
    if (s.pid !== (pattern?.id ?? null) || s.cid !== (ch?.id ?? null)) s.sel = new Set();
    Object.assign(s, {
      pid: pattern?.id ?? null, cid: ch?.id ?? null, notes, ghosts, labels, color: ch?.color ?? '#f59e0b',
      pads, defaultPad: ch?.pad, range, patternLen: pattern ? patternLengthTicks(pattern, timeSig) : ticksPerBar(timeSig),
      bar: ticksPerBar(timeSig), beat: ticksPerBeat(timeSig),
      tool, snap: gridTicks(snapId), slideMode, showGhosts, scaleRoot, scaleId, snapScale, chordId, inversion, laneMode,
    });
    if (s.sel.size) {
      const ids = new Set(notes.map((n) => n.id));
      let stale = false;
      for (const id of s.sel) if (!ids.has(id)) { s.sel.delete(id); stale = true; }
      if (stale) { updateSelInfo(); publishSel(); }
    }
    requestDraw();
  });

  const viewKey = `${pattern?.id}:${ch?.id}`;
  useEffect(() => {
    const s = S.current;
    s.drag = null;
    s.needCenter = true;
    setNoteMenu(null);
    setAiMenu(null);
    if (padMode !== s.padView) {
      s.padView = padMode;
      setRowHeight(s, padMode ? 22 : 14, 0);
      setRowH(s.rowH);
    }
    // A new view keeps only a session selection that belongs to it (the AI may switch channel and select at once).
    adoptSel(useSession.getState().noteSelection);
    if (!s.sel.size) publishSel();
  }, [viewKey, padMode, adoptSel, publishSel]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect(), s = S.current, dpr = window.devicePixelRatio || 1;
      s.w = Math.floor(r.width);
      s.h = Math.floor(r.height);
      s.dpr = dpr;
      for (const cv of [mainRef.current, overlayRef.current]) {
        if (!cv) continue;
        cv.width = Math.round(s.w * dpr);
        cv.height = Math.round(s.h * dpr);
      }
      paint();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [paint]);

  // Playhead: drawn on the overlay canvas from the transport's frame callback, no React render.
  useEffect(() => {
    const s = S.current;
    const offPos = getEngine().transport.onPosition((tick) => {
      s.playTick = useTransport.getState().mode === 'pattern' ? tick : null;
      paintOverlay();
    });
    const offState = useTransport.subscribe((t, prev) => {
      if ((!t.playing && prev.playing) || t.mode !== prev.mode) { s.playTick = null; paintOverlay(); }
    });
    return () => { offPos(); offState(); };
  }, [paintOverlay]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = S.current, r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? s.h : 1;
      const dy = e.deltaY * unit, dx = e.deltaX * unit;
      if (e.ctrlKey || e.metaKey) zoomX(s, Math.exp(-(dy || dx) * 0.002), x);
      else if (e.shiftKey) {
        setRowHeight(s, s.rowHf * Math.exp(-(dy || dx) * 0.002), y);
        setRowH(s.rowH);
      } else if (e.altKey) s.sx += dy || dx;
      else { s.sy += dy; s.sx += dx; }
      requestDraw();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [requestDraw]);

  // ---------- audio preview ----------

  const preview = (n: { midi: number; pad?: string; velocity: number }) => {
    const s = S.current;
    if (!s.cid) return;
    const engine = getEngine();
    if (!s.pads) { void engine.previewChannel(s.cid, n.midi, n.velocity).catch(() => {}); return; }
    const pad = n.pad ?? s.defaultPad;
    if (pad === s.defaultPad) { void engine.previewChannel(s.cid, undefined, n.velocity).catch(() => {}); return; }
    const project = useStudio.getState().project;
    const channel = project.channels.find((c) => c.id === s.cid);
    const info = channel && getInstrument(channel.instrumentId);
    if (!channel || !info || !pad) return;
    const req = noteRequest(
      { ...channel, pad, options: resolveOptions(info, pad, channel.options) },
      { midi: 60, pad, velocity: n.velocity, lengthTicks: PPQ / 2 },
      project.bpm, secondsPerTick(project.bpm),
    );
    void engine.preview(req).catch(() => {});
  };

  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);
  const flashRow = (r: number) => {
    const s = S.current;
    s.flashRow = r;
    requestDraw();
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => { flashTimer.current = null; if (s.flashRow === r) { s.flashRow = -1; requestDraw(); } }, 180);
  };

  // ---------- editing helpers ----------

  const selectedNotes = () => { const s = S.current; return s.notes.filter((n) => s.sel.has(n.id)); };
  const targetNotes = () => { const sel = selectedNotes(); return sel.length ? sel : S.current.notes; };

  const applyOp = (op: NoteOp) => {
    const s = S.current;
    if (!s.pid || !s.cid) return;
    const ids = selectedNotes().map((n) => n.id);
    const res = useStudio.getState().applyNoteOp(s.pid, s.cid, op, ids.length ? ids : undefined);
    refreshNotes();
    setSelection(res);
  };

  /** A new note at `tick`/`row` with the last length and velocity. */
  const newNoteAt = (s: RollState, start: number, row: number): DNote => {
    if (s.pads) return { id: 'new:0', start, length: s.lastLen, midi: 60, pad: s.pads[clampRow(s, row)].id, velocity: s.lastVel, pan: 0 };
    let midi = 127 - clampRow(s, row);
    if (s.snapScale && s.scaleId) midi = clamp(snapMidiToScale(midi, s.scaleRoot, s.scaleId), 0, 127);
    return { id: 'new:0', start, length: s.lastLen, midi, velocity: s.lastVel, pan: 0, ...(s.slideMode ? { slide: true } : null) };
  };

  const startTick = (s: RollState, tick: number, free: boolean) =>
    Math.max(0, free || !s.snap ? Math.round(tick) : floorTick(tick, s.snap));

  const moveDrag = (s: RollState, orig: DNote[], anchor: DNote, tick: number, row: number, extra: Partial<MoveDrag>): MoveDrag => {
    const rows = orig.map((n) => rowOf(s, n));
    return {
      kind: 'move', orig, anchor, downTick: tick, downRow: row, dt: 0, drow: 0,
      minStart: Math.min(...orig.map((n) => n.start)), rowMin: Math.min(...rows), rowMax: Math.max(...rows),
      clone: false, create: false, ...extra,
    };
  };

  const local = (e: { clientX: number; clientY: number }) => {
    const r = mainRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const setCursor = (c: string) => {
    const cv = mainRef.current;
    if (cv && cv.style.cursor !== c) cv.style.cursor = c;
  };

  const cursorAt = (s: RollState, x: number, y: number) => {
    const region = regionAt(s, x, y);
    if (region === 'keys' || region === 'ruler') return 'pointer';
    if (region === 'lane') return 'ns-resize';
    if (region !== 'grid') return 'default';
    if (s.tool === 'slice') return 'col-resize';
    const hit = hitNote(s, x, y);
    if (s.tool === 'delete' || s.tool === 'mute') return hit ? 'pointer' : 'default';
    if (!hit) return 'crosshair';
    return hit.edge ? 'ew-resize' : 'move';
  };

  const paintLane = (s: RollState, d: Extract<RollState['drag'], { kind: 'lane' }>, x: number, y: number) => {
    const cands = s.sel.size ? s.notes.filter((n) => s.sel.has(n.id)) : s.notes;
    const xa = Math.min(d.lastX, x) - 4, xb = Math.max(d.lastX, x) + 4;
    for (const n of cands) {
      const bx = tickToX(s, n.start);
      if (bx < xa || bx > xb) continue;
      const f = x === d.lastX ? 1 : clamp((bx - d.lastX) / (x - d.lastX), 0, 1);
      d.values.set(n.id, laneValue(s, d.lastY + (y - d.lastY) * f));
    }
    d.lastX = x;
    d.lastY = y;
  };

  const notesInRect = (s: RollState, t0: number, t1: number, r0: number, r1: number) => {
    const ta = Math.min(t0, t1), tb = Math.max(t0, t1), ra = Math.min(r0, r1), rb = Math.max(r0, r1);
    return s.notes.filter((n) => {
      const r = rowOf(s, n);
      return r >= ra && r <= rb && n.start < tb && n.start + n.length > ta;
    }).map((n) => n.id);
  };

  // ---------- AI ----------

  const noteLabel = (n: number) => `${n} ${n === 1 ? 'Note' : 'Noten'}${ch ? ` · ${ch.name}` : ''}`;

  /** AI actions for the current selection. The first item is what Strg/Cmd+I opens. */
  const aiItems = (): AiItem[] => {
    if (!pattern) return [];
    const patternScope: AiScope = { kind: 'pattern', patternId: pattern.id };
    const editPattern: AiItem = { label: 'Ganzes Pattern mit KI bearbeiten …', run: (at) => openInlineAt(patternScope, pattern.name, at) };
    if (!ch) return [{ ...editPattern, shortcut: true }];
    const ids = selectedNotes().map((n) => n.id);
    if (ids.length) {
      const scope: AiScope = { kind: 'notes', patternId: pattern.id, channelId: ch.id, noteIds: ids };
      const items: AiItem[] = [
        { label: 'Mit KI bearbeiten …', shortcut: true, run: (at) => openInlineAt(scope, noteLabel(ids.length), at) },
        { label: 'Variieren', run: () => askAi('Variiere die ausgewählten Noten. Länge, Tonart und Charakter bleiben, Rhythmus und Tonfolge leicht abwandeln.', scope) },
        { label: 'Humanisieren', run: () => askAi('Humanisiere die ausgewählten Noten mit kleinen Abweichungen bei Timing und Velocity. Tonhöhen und Rhythmus bleiben gleich.', scope) },
      ];
      if (!padMode) {
        items.push({ label: 'Harmonie dazu', run: () => askAi('Schreibe eine passende zweite Stimme zu den ausgewählten Noten, in der Tonart des Songs.', scope) });
      }
      return items;
    }
    const scope: AiScope = { kind: 'channel', channelId: ch.id, patternId: pattern.id };
    return [
      {
        label: `${padMode ? 'Rhythmus' : 'Melodie'} für ${ch.name} schreiben …`, shortcut: true,
        run: (at) => openInlineAt(scope, `${ch.name} · ${pattern.name}`, at),
      },
      editPattern,
    ];
  };

  const aiHeader = () => (selInfo.count ? noteLabel(selInfo.count) : ch ? `${ch.name} · ${pattern?.name ?? ''}` : pattern?.name);

  // ---------- pointer ----------

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = S.current;
    if (s.drag) return;
    rightClick.current = null;
    containerRef.current?.focus({ preventScroll: true });
    if (!s.cid || !s.pid) return;
    const { x, y } = local(e);
    const region = regionAt(s, x, y);
    const tick = xToTick(s, x), rawRow = yToRow(s, y);

    // Alt+right-click opens the AI menu; a plain right-click opens the note menu, right-click and drag deletes.
    if (e.button === 2 && e.altKey) {
      const hit = region === 'grid' ? hitNote(s, x, y) : null;
      if (hit && !s.sel.has(hit.note.id)) setSelection([hit.note.id]);
      setAiMenu({ x: e.clientX, y: e.clientY, items: aiItems(), header: s.sel.size ? noteLabel(s.sel.size) : aiHeader() ?? '' });
      return;
    }

    if (e.button === 1) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      s.drag = { kind: 'pan', x, y, sx: s.sx, sy: s.sy };
      return;
    }
    if (region === 'keys') {
      if (e.button !== 0 || rawRow < 0 || rawRow >= rowCount(s)) return;
      flashRow(rawRow);
      preview(s.pads ? { midi: 60, pad: s.pads[rawRow].id, velocity: 0.8 } : { midi: 127 - rawRow, velocity: 0.8 });
      return;
    }
    if (region === 'ruler') {
      s.pasteTick = startTick(s, tick, e.altKey);
      requestDraw();
      return;
    }
    if (region === 'lane') {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const d = { kind: 'lane' as const, values: new Map<string, number>(), lastX: x, lastY: y };
      paintLane(s, d, x, y);
      s.drag = d;
      requestDraw();
      return;
    }
    if (region !== 'grid') return;

    const row = clampRow(s, rawRow);
    const onRows = rawRow >= 0 && rawRow < rowCount(s);
    const hit = hitNote(s, x, y);
    const mod = e.ctrlKey || e.metaKey;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (e.button === 2) {
      rightClick.current = { x, y, cx: e.clientX, cy: e.clientY, tick, hit: hit?.note.id ?? null, moved: false };
      s.drag = { kind: 'erase', ids: new Set() };
      requestDraw();
      return;
    }
    if (e.button !== 0) return;

    const grab = (n: Note, edge: boolean, clone: boolean) => {
      if (!s.sel.has(n.id)) setSelection([n.id]);
      const group = s.notes.filter((x2) => s.sel.has(x2.id));
      s.lastLen = n.length;
      s.lastVel = n.velocity;
      preview(n);
      if (edge && !clone) {
        s.drag = { kind: 'resize', orig: group, anchor: n, downTick: tick, dlen: 0, minLen: 1 };
      } else {
        s.drag = moveDrag(s, group, n, tick, row, { clone });
      }
      requestDraw();
    };
    const rect = (additive: boolean) => {
      s.drag = { kind: 'rect', t0: tick, t1: tick, r0: row, r1: row, base: additive ? [...s.sel] : [] };
      if (!additive) s.sel = new Set();
      requestDraw();
    };
    const toggle = (n: Note) => {
      const next = new Set(s.sel);
      if (next.has(n.id)) next.delete(n.id); else next.add(n.id);
      setSelection([...next]);
    };

    switch (s.tool) {
      case 'delete':
        s.drag = { kind: 'erase', ids: new Set(hit ? [hit.note.id] : []) };
        break;
      case 'mute':
        s.drag = { kind: 'mute', ids: new Set(hit ? [hit.note.id] : []) };
        break;
      case 'slice':
        s.drag = { kind: 'slice', tick: Math.max(0, e.altKey || !s.snap ? Math.round(tick) : snapTick(tick, s.snap)), r0: row, r1: row };
        break;
      case 'select':
        if (hit && !e.shiftKey) { if (mod) toggle(hit.note); else grab(hit.note, hit.edge, false); }
        else rect(e.shiftKey || mod);
        break;
      default: {
        if (hit) {
          if (mod) toggle(hit.note);
          else grab(hit.note, hit.edge, e.shiftKey);
          break;
        }
        if (e.shiftKey || mod) { rect(true); break; }
        if (!onRows) break;
        const start = startTick(s, tick, e.altKey);
        setSelection([]);
        if (s.tool === 'paint') {
          const n = newNoteAt(s, start, row);
          s.drag = { kind: 'paint', added: [{ ...n, hot: true }], t0: start, lastK: 0 };
          preview(n);
        } else if (s.chordId && !s.pads) {
          const root = newNoteAt(s, start, row);
          const chord = stampChord(root.midi, s.chordId, { start, length: s.lastLen, velocity: s.lastVel, inversion: s.inversion })
            .map((n, i) => ({ ...n, id: `new:${i}` }));
          if (!chord.length) break;
          s.drag = moveDrag(s, chord, root, tick, row, { create: true, chord: { root: root.midi, chordId: s.chordId } });
          for (const n of chord) preview(n);
        } else {
          const n = newNoteAt(s, start, row);
          s.drag = moveDrag(s, [n], n, tick, row, { create: true });
          preview(n);
        }
      }
    }
    requestDraw();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = S.current;
    const { x, y } = local(e);
    const d = s.drag;
    if (!d) { setCursor(cursorAt(s, x, y)); return; }
    const tick = xToTick(s, x), row = clampRow(s, yToRow(s, y));
    const free = e.altKey || !s.snap;

    switch (d.kind) {
      case 'pan':
        s.sx = d.sx - (x - d.x);
        s.sy = d.sy - (y - d.y);
        break;
      case 'move': {
        // A note placed by this click follows the grid cell under the pointer; existing notes keep their offset to it.
        const target = d.anchor.start + (tick - d.downTick);
        const ns = free ? Math.round(target) : d.create ? floorTick(tick, s.snap) : snapTick(target, s.snap);
        const dt = Math.max(-d.minStart, ns - d.anchor.start);
        const drow = clamp(row - d.downRow, -d.rowMin, rowCount(s) - 1 - d.rowMax);
        if (dt === d.dt && drow === d.drow) return;
        const pitch = drow !== d.drow;
        d.dt = dt;
        d.drow = drow;
        if (pitch) {
          const moved = movedNotes(s, d);
          if (d.chord) for (const n of moved) preview(n);
          else preview(moved.find((n) => n.id === d.anchor.id || n.id === `copy:${d.anchor.id}`) ?? moved[0]);
        }
        break;
      }
      case 'resize': {
        const end = d.anchor.start + d.anchor.length;
        const target = end + (tick - d.downTick);
        const minLen = free ? 1 : Math.min(s.snap, d.anchor.length);
        const newEnd = free ? Math.round(target) : snapTick(target, s.snap);
        const dlen = Math.max(minLen - d.anchor.length, newEnd - end);
        if (dlen === d.dlen && minLen === d.minLen) return;
        d.dlen = dlen;
        d.minLen = minLen;
        break;
      }
      case 'paint': {
        const len = Math.max(1, s.lastLen);
        const k = Math.floor((tick - d.t0) / len);
        if (k === d.lastK) return;
        const step = k > d.lastK ? 1 : -1;
        for (let i = d.lastK + step; step > 0 ? i <= k : i >= k; i += step) {
          const t = d.t0 + i * len;
          if (t < 0 || d.added.some((n) => n.start === t)) continue;
          const n = { ...newNoteAt(s, t, row), id: `new:${d.added.length}`, hot: true };
          d.added.push(n);
          preview(n);
        }
        d.lastK = k;
        break;
      }
      case 'rect':
        d.t1 = tick;
        d.r1 = row;
        s.sel = new Set([...d.base, ...notesInRect(s, d.t0, d.t1, d.r0, d.r1)]);
        break;
      case 'erase':
      case 'mute': {
        const hit = hitNote(s, x, y);
        const rc = d.kind === 'erase' ? rightClick.current : null;
        let changed = false;
        if (rc && !rc.moved) {
          if (Math.hypot(x - rc.x, y - rc.y) <= MENU_SLOP && (!hit || hit.note.id === rc.hit)) return;
          rc.moved = true;
          if (rc.hit) { d.ids.add(rc.hit); changed = true; }
        }
        if (hit && !d.ids.has(hit.note.id)) { d.ids.add(hit.note.id); changed = true; }
        if (!changed) return;
        break;
      }
      case 'slice':
        d.r1 = row;
        break;
      case 'lane':
        paintLane(s, d, x, y);
        break;
    }
    requestDraw();
  };

  const onPointerUp = () => {
    const s = S.current, d = s.drag, rc = rightClick.current;
    s.drag = null;
    rightClick.current = null;
    if (!d || !s.pid || !s.cid) { requestDraw(); return; }
    const st = useStudio.getState(), pid = s.pid, cid = s.cid;

    switch (d.kind) {
      case 'move': {
        const moved = movedNotes(s, d);
        if (d.create && d.chord) {
          st.stampChord(pid, cid, chordRoot(s, d), d.chord.chordId, {
            start: d.anchor.start + d.dt, length: d.anchor.length, velocity: d.anchor.velocity, inversion: s.inversion,
          });
          refreshNotes();
        } else if (d.create) {
          st.addNotes(pid, cid, moved.map(stripId));
          refreshNotes();
        } else if (d.clone) {
          if (d.dt || d.drow) {
            const ids = st.addNotes(pid, cid, moved.map(stripId));
            refreshNotes();
            setSelection(ids);
          }
        } else if (d.dt || d.drow) {
          st.updateNotes(pid, cid, moved.map((n): NotePatch => ({ id: n.id, start: n.start, midi: n.midi, ...(s.pads ? { pad: n.pad } : null) })));
          refreshNotes();
        }
        break;
      }
      case 'resize':
        if (d.dlen) {
          const res = resizedNotes(d);
          st.updateNotes(pid, cid, res.map((n) => ({ id: n.id, length: n.length })));
          s.lastLen = res.find((n) => n.id === d.anchor.id)?.length ?? s.lastLen;
          refreshNotes();
        }
        break;
      case 'paint':
        st.addNotes(pid, cid, d.added.map(stripId));
        refreshNotes();
        break;
      case 'rect':
        setSelection([...s.sel]);
        break;
      case 'erase':
        if (rc && !rc.moved) { openGridMenu(rc); break; }
        if (d.ids.size) {
          st.removeNotes(pid, cid, [...d.ids]);
          refreshNotes();
          updateSelInfo();
        }
        break;
      case 'mute':
        if (d.ids.size) {
          st.updateNotes(pid, cid, s.notes.filter((n) => d.ids.has(n.id)).map((n) => ({ id: n.id, mute: !n.mute })));
          refreshNotes();
        }
        break;
      case 'slice': {
        const ra = Math.min(d.r0, d.r1), rb = Math.max(d.r0, d.r1);
        const ids = s.notes
          .filter((n) => { const r = rowOf(s, n); return r >= ra && r <= rb && n.start < d.tick && n.start + n.length > d.tick; })
          .map((n) => n.id);
        if (ids.length) {
          st.applyNoteOp(pid, cid, { type: 'slice', tick: d.tick }, ids);
          refreshNotes();
          setSelection([]);
        }
        break;
      }
      case 'lane':
        if (d.values.size) {
          const pan = s.laneMode === 'pan';
          st.updateNotes(pid, cid, [...d.values].map(([id, v]): NotePatch => (pan ? { id, pan: v } : { id, velocity: v })));
          refreshNotes();
        }
        break;
    }
    requestDraw();
  };

  const onPointerCancel = () => {
    const d = S.current.drag;
    S.current.drag = null;
    rightClick.current = null;
    if (d?.kind === 'rect') setSelection([...d.base]);
    requestDraw();
  };

  const openGridMenu = (rc: RightClick) => {
    const s = S.current;
    if (rc.hit) {
      if (!s.sel.has(rc.hit)) setSelection([rc.hit]);
      setNoteMenu({ x: rc.cx, y: rc.cy, mode: 'notes', header: noteLabel(s.sel.size), ai: aiItems(), pasteAt: s.pasteTick });
    } else {
      const header = s.sel.size ? noteLabel(s.sel.size) : ch && pattern ? `${ch.name} · ${pattern.name}` : pattern?.name ?? 'Piano Roll';
      setNoteMenu({ x: rc.cx, y: rc.cy, mode: 'empty', header, ai: aiItems(), pasteAt: startTick(s, rc.tick, false) });
    }
  };

  // ---------- keyboard ----------

  /** `pos`: an explicit tick (menu on free space); otherwise playhead, end of the selection or the ruler click. */
  const paste = (pos?: number) => {
    const s = S.current, clip = clipboardNotes();
    if (!clip.length || !s.pid || !s.cid) return;
    const t = useTransport.getState();
    let at = s.pasteTick;
    const sel = selectedNotes();
    if (pos !== undefined) at = pos;
    else if (t.playing && t.mode === 'pattern' && s.playTick !== null) at = floorTick(s.playTick, s.snap);
    else if (sel.length) {
      const end = Math.max(...sel.map((n) => n.start + n.length));
      at = s.snap ? Math.ceil(end / s.snap) * s.snap : end;
    }
    const valid = new Set(s.pads?.map((p) => p.id));
    const add = clip.map((n) => {
      const out = { ...stripId(n), start: n.start + at };
      if (s.pads && (!n.pad || !valid.has(n.pad))) out.pad = s.defaultPad;
      return out;
    });
    const ids = useStudio.getState().addNotes(s.pid, s.cid, add);
    refreshNotes();
    setSelection(ids);
  };

  const removeSelected = () => {
    const s = S.current, ids = selectedNotes().map((n) => n.id);
    if (!ids.length || !s.pid || !s.cid) return;
    useStudio.getState().removeNotes(s.pid, s.cid, ids);
    refreshNotes();
    setSelection([]);
  };

  const cutSelected = () => {
    const sel = selectedNotes();
    if (!sel.length) return;
    copyToClipboard(sel);
    removeSelected();
  };

  const duplicateNotes = () => {
    const s = S.current, src = targetNotes();
    if (!src.length || !s.pid || !s.cid) return;
    const added = useStudio.getState().addNotes(s.pid, s.cid, duplicate(src, s.beat).map(stripId));
    refreshNotes();
    setSelection(added);
  };

  /** Semitones for melodic notes; pad instruments move one pad per step in the given direction. */
  const transposeBy = (semitones: number) => {
    const s = S.current;
    if (!s.pid || !s.cid || !semitones) return;
    const st = useStudio.getState(), sel = selectedNotes(), ids = sel.map((n) => n.id);
    if (s.pads) {
      const pads = s.pads, dir = Math.sign(semitones);
      const patches = targetNotes().map((n) => ({ id: n.id, pad: pads[clampRow(s, padIndex(s, n.pad) - dir)].id }));
      if (patches.length) { st.updateNotes(s.pid, s.cid, patches); refreshNotes(); }
    } else if (s.notes.length) {
      st.applyNoteOp(s.pid, s.cid, { type: 'transpose', semitones }, ids.length ? ids : undefined);
      refreshNotes();
      if (sel.length === 1) { const n = s.notes.find((x) => x.id === ids[0]); if (n) preview(n); }
    }
    requestDraw();
  };

  const shiftBy = (ticks: number) => {
    const s = S.current;
    if (!s.pid || !s.cid || !s.notes.length) return;
    const ids = selectedNotes().map((n) => n.id);
    useStudio.getState().applyNoteOp(s.pid, s.cid, { type: 'shift', ticks }, ids.length ? ids : undefined);
    refreshNotes();
    requestDraw();
  };

  const quantizeNotes = () => applyOp({ type: 'quantize', grid: S.current.snap || PPQ / 4 });

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (isTyping(e.target)) return;
    const s = S.current;
    if (isAiShortcut(e)) {
      // Handled here with the editor's scope; the shell's global handler skips prevented events.
      e.preventDefault();
      e.stopPropagation();
      aiItems()[0]?.run(pointer.last.current);
      return;
    }
    // Space, undo, redo, save and the rest of the global shortcuts fall through to the shell: nothing below matches them.
    if (!s.pid || !s.cid) return;
    const sel = selectedNotes();
    const up = e.key === 'ArrowUp' || e.key === 'ArrowRight';
    const run = (fn: () => void) => { e.preventDefault(); fn(); };

    if (matches(e, 'pr:delete')) return run(removeSelected);
    if (matches(e, 'pr:selectAll')) return run(() => setSelection(s.notes.map((n) => n.id)));
    if (matches(e, 'pr:copy')) return run(() => copyToClipboard(targetNotes()));
    if (matches(e, 'pr:cut')) return run(cutSelected);
    if (matches(e, 'pr:paste')) return run(() => paste());
    if (matches(e, 'pr:duplicate')) return run(duplicateNotes);
    if (matches(e, 'pr:quantize')) return run(quantizeNotes);
    if (matches(e, 'pr:deselect')) return run(() => setSelection([]));
    if (matches(e, 'pr:octave')) return run(() => transposeBy(up ? 12 : -12));
    if (matches(e, 'pr:transpose')) return run(() => transposeBy(up ? 1 : -1));
    if (matches(e, 'pr:shiftBar')) return run(() => shiftBy(s.bar * (up ? 1 : -1)));
    if (matches(e, 'pr:shift')) return run(() => shiftBy((s.snap || 1) * (up ? 1 : -1)));
    if (matches(e, 'pr:mute')) return run(() => applyOp({ type: 'mute', mute: !targetNotes().every((n) => n.mute) }));
    if (matches(e, 'pr:slide')) {
      return run(() => {
        if (s.pads) return;
        if (sel.length) applyOp({ type: 'slide', slide: !sel.every((n) => n.slide) });
        else setSlideMode((v) => !v);
      });
    }
    const t = TOOLS.find((x) => matches(e, `pr:tool:${x.id}`));
    if (t) run(() => setTool(t.id));
  };

  // ---------- toolbar ----------

  const refocus = () => containerRef.current?.focus({ preventScroll: true });
  const zoomXBy = (f: number) => { const s = S.current; zoomX(s, f, KEYS_W + (s.w - KEYS_W) / 2); requestDraw(); };
  const zoomYTo = (h: number) => { const s = S.current; setRowHeight(s, h, gridH(s) / 2 + 20); requestDraw(); };

  useEffect(() => registerEditorZoom('pianoRoll', (dir) => {
    const s = S.current;
    if (dir === 0) {
      // Same as opening the view: fit the pattern into the width and scroll to the notes.
      s.fitted = false;
      s.needCenter = true;
    } else zoomX(s, dir > 0 ? 1.4 : 1 / 1.4, KEYS_W + (s.w - KEYS_W) / 2);
    requestDraw();
  }), [requestDraw]);

  const noteMenuActions: NoteMenuActions = {
    copy: () => copyToClipboard(targetNotes()),
    cut: cutSelected,
    duplicate: duplicateNotes,
    paste: () => paste(noteMenu?.mode === 'empty' ? noteMenu.pasteAt : undefined),
    quantize: quantizeNotes,
    velocity: (v) => applyOp({ type: 'setVelocity', velocity: v }),
    mute: (on) => applyOp({ type: 'mute', mute: on }),
    slide: (on) => applyOp({ type: 'slide', slide: on }),
    transpose: transposeBy,
    remove: removeSelected,
    selectAll: () => setSelection(S.current.notes.map((n) => n.id)),
    setTool,
  };
  const menuSel = noteMenu ? selectedNotes() : [];

  const chData = ch && pattern ? pattern.data[ch.id] : undefined;
  const usesSteps = !!chData?.steps.some((st) => st.on);
  const showEmpty = !!ch && !!pattern && notes.length === 0;
  const writeWithAi = () => aiItems()[0]?.run(null);

  const channelPick = (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="min-w-0 shrink">
          <Select value={ch?.id ?? ''} onValueChange={(v) => { useSession.getState().selectChannel(v); refocus(); }}>
            <SelectTrigger size="sm" className="h-7 max-w-40 min-w-0 text-xs" aria-label="Channel">
              <SelectValue placeholder="Channel" />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              {channels.map((c) => (
                <SelectItem key={c.id} value={c.id} className="text-xs">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} />
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </TooltipTrigger>
      <TooltipContent>Channel, dessen Noten du bearbeitest</TooltipContent>
    </Tooltip>
  );

  const row = 'flex items-center justify-between gap-3';
  const moreCtl = (
    <div className="flex flex-col gap-2.5">
      <div className={row}>
        <Label className="text-xs">Lane</Label>
        <Pick
          label="Lane" value={laneMode} onChange={(v) => { setLaneMode(v as LaneMode); refocus(); }} className="w-28"
          options={[{ id: 'velocity', name: 'Velocity' }, { id: 'pan', name: 'Pan' }, { id: 'off', name: 'Aus' }]}
        />
      </div>
      <div className={row}>
        <Label htmlFor="pr-ghosts" className="text-xs">Andere Channels anzeigen</Label>
        <Switch id="pr-ghosts" size="sm" checked={showGhosts} onCheckedChange={setShowGhosts} />
      </div>
      {!padMode && (
        <>
          <div className={row}>
            <Label htmlFor="pr-slide" className="text-xs">Slide-Modus <Kbd>{kbd('pr:slide')}</Kbd></Label>
            <Switch id="pr-slide" size="sm" checked={slideMode} onCheckedChange={setSlideMode} />
          </div>
          <Separator />
          <div className={row}>
            <Label className="text-xs">Skala</Label>
            <div className="flex gap-1">
              <Pick
                label="Grundton" value={String(scaleRoot)} onChange={(v) => { setScaleRoot(Number(v)); refocus(); }} className="w-16"
                options={NOTE_NAMES.map((n, i) => ({ id: String(i), name: n }))}
              />
              <Pick
                label="Skala" value={scaleId || 'off'} onChange={(v) => { setScaleId(v === 'off' ? '' : v); refocus(); }} className="w-28"
                options={[{ id: 'off', name: 'Aus' }, ...SCALES.map((sc) => ({ id: sc.id, name: sc.name }))]}
              />
            </div>
          </div>
          <div className={row}>
            <Label htmlFor="pr-snapscale" className={`text-xs ${scaleId ? '' : 'text-muted-foreground'}`}>Snap to Scale</Label>
            <Switch id="pr-snapscale" size="sm" disabled={!scaleId} checked={snapScale} onCheckedChange={setSnapScale} />
          </div>
          <div className={row}>
            <Label className="text-xs">Akkord-Stempel</Label>
            <Pick
              label="Akkord" value={chordId || 'off'} onChange={(v) => { setChordId(v === 'off' ? '' : v); refocus(); }} className="w-28"
              options={[{ id: 'off', name: 'Aus' }, ...CHORDS.map((c) => ({ id: c.id, name: c.name }))]}
            />
          </div>
          {chordId && (
            <div className={row}>
              <Label className="text-xs">Umkehrung</Label>
              <Pick
                label="Umkehrung" value={String(inversion)} onChange={(v) => { setInversion(Number(v)); refocus(); }} className="w-32"
                options={[-2, -1, 0, 1, 2, 3].map((i) => ({ id: String(i), name: i === 0 ? 'Grundstellung' : `Umkehrung ${i}` }))}
              />
            </div>
          )}
          <p className="text-xs whitespace-normal text-muted-foreground">Ein Klick mit Akkord-Stempel setzt den ganzen Akkord.</p>
        </>
      )}
    </div>
  );

  return (
    <div
      ref={containerRef} tabIndex={0} onKeyDown={onKeyDown} data-editor="pianoRoll" className="@container flex h-full flex-col outline-none"
      onPointerMove={pointer.onPointerMove} onPointerLeave={pointer.onPointerLeave}
    >
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1 text-xs whitespace-nowrap">
        <div className={`${TOOLBAR_ROW} min-w-0 flex-1`} onWheel={onToolbarWheel}>
          {channelPick}
          <Sep />
          <ToggleGroup
            type="single" size="sm" spacing={0} variant="outline" value={tool} aria-label="Werkzeug"
            onValueChange={(v) => { if (v) setTool(v as Tool); }}
          >
            {TOOLS.map((t) => (
              <Tooltip key={t.id}>
                <TooltipTrigger asChild>
                  <ToggleGroupItem value={t.id} aria-label={t.label} className="h-7 px-1.5">
                    <t.icon />
                  </ToggleGroupItem>
                </TooltipTrigger>
                <TooltipContent className="max-w-64">
                  <span className="font-medium">{t.label}</span> <Kbd>{kbd(`pr:tool:${t.id}`)}</Kbd>
                  <div className="mt-0.5 opacity-80">{t.title}</div>
                </TooltipContent>
              </Tooltip>
            ))}
          </ToggleGroup>
          <Sep />
          <Tip tip="Raster für Setzen, Ziehen und Länge. Alt beim Ziehen hebt es auf.">
            <div className="shrink-0">
              <Pick label="Raster" value={snapId} onChange={(v) => { setSnapId(v); refocus(); }} options={GRIDS} className="w-20" />
            </div>
          </Tip>
          <div className="flex shrink-0 items-center @max-[560px]:hidden">
            <Tip tip={<>Horizontal verkleinern <Kbd>{kbd('view:zoomOut')}</Kbd> oder Strg+Mausrad</>}>
              <Button variant="ghost" size="icon-sm" aria-label="Horizontal verkleinern" onClick={() => zoomXBy(1 / 1.4)}><ZoomOut /></Button>
            </Tip>
            <Tip tip={<>Horizontal vergrößern <Kbd>{kbd('view:zoomIn')}</Kbd> oder Strg+Mausrad</>}>
              <Button variant="ghost" size="icon-sm" aria-label="Horizontal vergrößern" onClick={() => zoomXBy(1.4)}><ZoomIn /></Button>
            </Tip>
            <Tip tip="Zeilenhöhe (Umschalt+Mausrad)">
              <div className="ml-1 w-16 shrink-0 @max-[760px]:hidden">
                <Slider
                  min={6} max={40} step={1} value={[rowH]} aria-label="Zeilenhöhe"
                  onValueChange={([v]) => { setRowH(v); zoomYTo(v); }}
                />
              </div>
            </Tip>
          </div>
          <Sep />
          <Tip tip={<OthersTip on={showGhosts} names={ghostNames} />}>
            <Toggle
              size="sm" variant="outline" pressed={showGhosts} aria-label="Andere Channels anzeigen"
              className="h-7 shrink-0 px-1.5 text-xs data-[state=on]:bg-primary/15 data-[state=on]:text-primary"
              onPressedChange={(v) => { setShowGhosts(v); refocus(); }}
            >
              <Layers /><span className="@max-[900px]:hidden">Andere Channels</span>
            </Toggle>
          </Tip>
          {selInfo.count > 0 && (
            <span className="ml-1 min-w-0 truncate text-muted-foreground" title={`${selInfo.count} Noten ausgewählt`}>
              {selInfo.count}<span className="@max-[640px]:hidden"> ausgewählt</span>
              {selInfo.chord && <span className="ml-1 font-semibold text-primary">{selInfo.chord}</span>}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ToolsMenu padMode={padMode} selected={selInfo.count} snapId={snapId} scaleRoot={scaleRoot} scaleId={scaleId} onApply={applyOp} />
          <AiMenuButton
            items={aiItems} header={aiHeader}
            title={`KI auf die ausgewählten Noten oder den Channel ansetzen (${aiKeyHint()}, Alt+Rechtsklick im Raster)`}
          />
          <MoreMenu title={padMode ? 'Lane und andere Channels' : 'Lane, andere Channels, Slide, Skala und Akkord'} width={280}>
            {moreCtl}
          </MoreMenu>
        </div>
      </div>
      <div ref={areaRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={mainRef}
          className="absolute inset-0 h-full w-full touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onLostPointerCapture={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
        />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        {!ch && (
          <div className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">
            Noch keine Channels. Erst im Channel Rack ein Instrument anlegen.
          </div>
        )}
        {showEmpty && (
          <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center px-3" style={{ paddingLeft: KEYS_W + 12 }}>
            <div className="pointer-events-auto flex max-w-sm flex-col gap-2 rounded-lg border bg-popover/95 p-3 text-xs text-popover-foreground shadow-sm">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <p className="whitespace-normal">
                  {usesSteps
                    ? 'Dieser Channel nutzt Steps im Channel Rack. Noten im Piano Roll spielen zusätzlich dazu.'
                    : 'Noch keine Noten. Zeichne mit dem Stift oder lass die KI schreiben.'}
                </p>
              </div>
              <div className="flex justify-end gap-1.5">
                {!usesSteps && (
                  <Button variant="ghost" size="sm" onClick={() => { setTool('draw'); refocus(); }}>
                    <Pencil data-icon="inline-start" />Stift
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={writeWithAi}>
                  <Sparkles data-icon="inline-start" />Mit KI Noten schreiben
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
      {aiMenu && <AiMenu x={aiMenu.x} y={aiMenu.y} header={aiMenu.header} items={aiMenu.items} onClose={() => setAiMenu(null)} />}
      {noteMenu && (
        <NoteMenu
          menu={noteMenu} actions={noteMenuActions} padMode={padMode} canPaste={clipboardNotes().length > 0}
          hasNotes={notes.length > 0} allMuted={menuSel.length > 0 && menuSel.every((n) => n.mute)}
          allSlide={menuSel.length > 0 && menuSel.every((n) => n.slide)} tool={tool} tools={TOOLS}
          onClose={() => setNoteMenu(null)} onRefocus={refocus}
        />
      )}
    </div>
  );
}
