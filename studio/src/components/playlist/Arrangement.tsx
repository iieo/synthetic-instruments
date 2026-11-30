'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getEngine } from '@/lib/audio/engine';
import { assetStore } from '@/lib/audio/assets';
import { useTransport } from '@/lib/audio/Transport';
import { patternLengthTicks, secondsToTicks, songLengthTicks, ticksPerBar } from '@/lib/model/time';
import { MASTER_ID, PPQ, TICKS_PER_STEP, type AutomationClip, type AutomationPoint, type Clip, type Id, type PlaylistTrack, type Project } from '@/lib/model/types';
import { floorTick, gridTicks, snapTick } from '@/lib/music/grid';
import { useStudio } from '@/lib/store';
import { resolveCurrentPatternId, useSession } from '@/lib/store/session';
import { Headphones, Pencil, Plus, Trash2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChannelToggle } from '@/components/ui/channel-toggle';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { cn } from '@/lib/utils';
import { confirmAction } from '../shell/ConfirmDialog';
import { aiItems } from './ai';
import { openPattern } from './edit';
import { paramInfo, type ParamInfo } from './automationTargets';
import { autoBody, clipRect, drawGrid, drawRuler, headerH, type DragPreview, type Rect } from './draw';
import PlaylistMenu, { RenameField, type PlaylistMenuState } from './PlaylistMenu';
import { AUDIO_DRAG_TYPE, PATTERN_DRAG_TYPE, clampTrackH, clampZoom, usePlaylistView } from './view';

const HEAD_W = 156;
const RULER_H = 22;
const EXTRA_H = 40;
/** A right-click that has not moved further than this (and onto no other clip) opens the menu instead of erasing. */
const MENU_SLOP = 4;

interface RightClick { cx: number; cy: number; clientX: number; clientY: number; hit: Id | null; moved: boolean }

type Zone = 'left' | 'right' | 'header' | 'body';
interface Hit { clip: Clip; rect: Rect; zone: Zone }

type Drag =
  | { kind: 'move'; ids: Id[]; anchor: Clip; track0: number; x0: number; y0: number; moved: boolean; copy: boolean }
  | { kind: 'resizeL' | 'resizeR'; ids: Id[]; anchor: Clip; x0: number }
  | { kind: 'marquee'; x0: number; y0: number; base: Id[] }
  | { kind: 'paint' }
  | { kind: 'erase' | 'mute'; ids: Set<Id> }
  | { kind: 'point'; clip: AutomationClip; index: number; points: AutomationPoint[]; info: ParamInfo; rect: Rect };

const indexCache = new WeakMap<PlaylistTrack[], Map<Id, number>>();
function trackIndex(tracks: PlaylistTrack[]) {
  let m = indexCache.get(tracks);
  if (!m) { m = new Map(tracks.map((t, i) => [t.id, i])); indexCache.set(tracks, m); }
  return m;
}

function assetTicks(project: Project, assetId: Id): number | null {
  const a = project.audioAssets[assetId];
  return a ? secondsToTicks(a.frames / a.sampleRate, project.bpm) : null;
}

/** What the draw tool paints: the brush, or the current pattern. */
function brushClip(project: Project) {
  const brush = usePlaylistView.getState().brush;
  if (brush?.kind === 'audio') {
    const len = assetTicks(project, brush.assetId);
    if (len) return { brush, length: len, color: '#38bdf8', label: project.audioAssets[brush.assetId].name };
  }
  const pid = brush?.kind === 'pattern' && project.patterns.some((p) => p.id === brush.patternId) ? brush.patternId : resolveCurrentPatternId();
  const pat = project.patterns.find((p) => p.id === pid);
  if (!pat) return null;
  return { brush: { kind: 'pattern' as const, patternId: pid }, length: patternLengthTicks(pat, project.timeSig), color: pat.color, label: pat.name };
}

export default function Arrangement() {
  const tracks = useStudio((s) => s.project.playlist.tracks);
  const timeSig = useStudio((s) => s.project.timeSig);
  const songLen = useStudio((s) => songLengthTicks(s.project));
  const pxPerQuarter = usePlaylistView((s) => s.pxPerQuarter);
  const trackH = usePlaylistView((s) => s.trackH);
  const snapId = usePlaylistView((s) => s.snapId);
  const selTrackId = usePlaylistView((s) => s.selTrackId);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [menu, setMenu] = useState<PlaylistMenuState | null>(null);
  const [rename, setRename] = useState<{ x: number; y: number; patternId: Id } | null>(null);
  const rightClick = useRef<RightClick | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const headsRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const rulerHeadRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const preview = useRef<DragPreview>({});
  const rulerDrag = useRef<{ x0: number; t0: number; pending: [number, number] | null } | null>(null);
  const pendingZoom = useRef<{ tick: number; vx: number } | null>(null);
  const lastHeadX = useRef(0);
  /** When the user last scrolled by hand; auto-follow waits after that. */
  const userScrollAt = useRef(0);
  const autoScrolling = useRef(false);
  const frame = useRef(0);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ppt = pxPerQuarter / PPQ;
  const bar = ticksPerBar(timeSig);
  const snap = gridTicks(snapId);
  const view = useRef({ ppt, trackH, snap, bar, w: 0, h: 0 });
  view.current = { ppt, trackH, snap, bar, w: size.w, h: size.h };

  const contentW = Math.max(size.w, Math.ceil((songLen + 16 * bar) * ppt));
  const contentH = Math.max(size.h, tracks.length * trackH + EXTRA_H);

  // Only transport ticks may follow the playhead. A redraw from a hand scroll must never snap the view
  // back, and following pauses briefly after a hand scroll and while the playhead is out of view.
  const placeHead = useCallback((tick = false) => {
    const el = scrollRef.current, head = headRef.current, rhead = rulerHeadRef.current;
    if (!el || !head || !rhead) return;
    const v = view.current;
    const { position, mode, playing } = useTransport.getState();
    let x = position * v.ppt - el.scrollLeft;
    if (tick && playing && mode === 'song' && v.w > 0) {
      const wasVisible = lastHeadX.current >= 0 && lastHeadX.current <= v.w;
      const idle = performance.now() - userScrollAt.current > 2500;
      if (wasVisible && idle && (x > v.w - 16 || x < 0)) {
        const before = el.scrollLeft;
        el.scrollLeft = Math.max(0, position * v.ppt - 32);
        autoScrolling.current = el.scrollLeft !== before;
        x = position * v.ppt - el.scrollLeft;
      }
    }
    if (tick) lastHeadX.current = x;
    const show = mode === 'song' && x >= 0 && x <= v.w;
    head.style.display = rhead.style.display = show ? '' : 'none';
    head.style.transform = rhead.style.transform = `translateX(${Math.round(x)}px)`;
  }, []);

  const drawNow = useCallback(() => {
    const el = scrollRef.current, canvas = canvasRef.current, ruler = rulerRef.current;
    const v = view.current;
    if (!el || !canvas || !ruler || v.w <= 0 || v.h <= 0) return;
    const project = useStudio.getState().project;
    const pv = usePlaylistView.getState();
    const tr = useTransport.getState();
    drawGrid(canvas, {
      project, trackIndex: trackIndex(project.playlist.tracks), ppt: v.ppt, trackH: v.trackH,
      scrollX: el.scrollLeft, scrollY: el.scrollTop, width: v.w, height: v.h, snap: v.snap,
      selection: pv.selection, selTrackId: pv.selTrackId, loop: tr.loop, songMode: tr.mode === 'song', drag: preview.current,
    });
    drawRuler(ruler, {
      ppt: v.ppt, scrollX: el.scrollLeft, width: v.w, height: RULER_H, bar: v.bar,
      loop: tr.loop, songMode: tr.mode === 'song', pending: rulerDrag.current?.pending ?? null,
    });
    placeHead();
    // Embedded audio decodes asynchronously; draw again once the waveform is there.
    const waiting = project.playlist.clips.some((c) => c.kind === 'audio' && !assetStore.get(c.assetId) && !assetStore.hasFailed(c.assetId) && project.audioAssets[c.assetId]?.wavBase64);
    if (waiting && !waitTimer.current) waitTimer.current = setTimeout(() => { waitTimer.current = null; drawRef.current(); }, 500);
  }, [placeHead]);
  const drawRef = useRef(drawNow);
  drawRef.current = drawNow;

  const requestDraw = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => { frame.current = 0; drawNow(); });
  }, [drawNow]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    const z = pendingZoom.current;
    if (el && z) {
      el.scrollLeft = Math.max(0, z.tick * ppt - z.vx);
      pendingZoom.current = null;
    }
    drawNow();
  }, [ppt, trackH, snap, size, tracks, contentW, selTrackId, drawNow]);

  useEffect(() => {
    const el = scrollRef.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      const pv = usePlaylistView.getState();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const r = el.getBoundingClientRect();
        const vx = e.clientX - r.left;
        pendingZoom.current = { tick: (el.scrollLeft + vx) / view.current.ppt, vx };
        pv.set({ pxPerQuarter: clampZoom(pv.pxPerQuarter * Math.exp(-e.deltaY * 0.004)) });
      } else if (e.altKey) {
        e.preventDefault();
        pv.set({ trackH: clampTrackH(pv.trackH * Math.exp(-e.deltaY * 0.003)) });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    const unsubs = [
      useStudio.subscribe((s, p) => {
        if (s.project !== p.project) {
          if (s.project.playlist.clips !== p.project.playlist.clips) {
            const pv = usePlaylistView.getState();
            if (pv.selection.size) {
              const live = new Set(s.project.playlist.clips.map((c) => c.id));
              const kept = [...pv.selection].filter((id) => live.has(id));
              if (kept.length !== pv.selection.size) pv.select(kept);
            }
          }
          requestDraw();
        }
      }),
      usePlaylistView.subscribe((s, p) => {
        if (s.selection !== p.selection) requestDraw();
        // Zoom from the toolbar keeps the view centered.
        if (s.pxPerQuarter !== p.pxPerQuarter && !pendingZoom.current) {
          const vx = el.clientWidth / 2;
          pendingZoom.current = { tick: (el.scrollLeft + vx) / ((p.pxPerQuarter) / PPQ), vx };
        }
      }),
      useTransport.subscribe((s, p) => {
        if (s.loop !== p.loop || s.mode !== p.mode) requestDraw();
        else if (s.position !== p.position || s.playing !== p.playing) placeHead(true);
      }),
      useSession.subscribe((s, p) => {
        if (s.currentPatternId && s.currentPatternId !== p.currentPatternId) {
          usePlaylistView.getState().set({ brush: { kind: 'pattern', patternId: s.currentPatternId } });
        }
      }),
    ];
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', onWheel);
      for (const u of unsubs) u();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      if (waitTimer.current) clearTimeout(waitTimer.current);
      waitTimer.current = null;
    };
  }, [requestDraw, placeHead]);

  // ---------- geometry ----------

  const toContent = (e: { clientX: number; clientY: number }) => {
    const el = scrollRef.current!;
    const r = el.getBoundingClientRect();
    const vx = e.clientX - r.left, vy = e.clientY - r.top;
    return { vx, vy, cx: vx + el.scrollLeft, cy: vy + el.scrollTop };
  };

  const hitClip = (cx: number, cy: number): Hit | null => {
    const project = useStudio.getState().project;
    const v = view.current;
    const track = project.playlist.tracks[Math.floor(cy / v.trackH)];
    if (!track || cy < 0) return null;
    const clips = project.playlist.clips;
    const ti = Math.floor(cy / v.trackH);
    for (let i = clips.length - 1; i >= 0; i--) {
      const c = clips[i];
      if (c.trackId !== track.id) continue;
      const r = clipRect(c, ti, v.ppt, v.trackH);
      if (cx < r.x || cx > r.x + r.w) continue;
      const edge = Math.min(6, r.w / 4);
      const zone: Zone = cx - r.x <= edge ? 'left' : r.x + r.w - cx <= edge ? 'right' : cy - r.y <= headerH(r.h) ? 'header' : 'body';
      return { clip: c, rect: r, zone };
    }
    return null;
  };

  const valueY = (value: number, info: ParamInfo, r: Rect) => {
    const { top, bottom } = autoBody(r);
    const span = info.max - info.min || 1;
    return bottom - ((Math.max(info.min, Math.min(info.max, value)) - info.min) / span) * (bottom - top);
  };
  const yValue = (y: number, info: ParamInfo, r: Rect) => {
    const { top, bottom } = autoBody(r);
    const f = Math.max(0, Math.min(1, (bottom - y) / Math.max(1, bottom - top)));
    return info.min + f * (info.max - info.min);
  };

  const hitPoint = (clip: AutomationClip, r: Rect, cx: number, cy: number) => {
    const project = useStudio.getState().project;
    const lane = project.automations.find((a) => a.id === clip.automationId);
    if (!lane) return -1;
    const info = paramInfo(project, lane.target);
    const origin = clip.start - clip.offset;
    return lane.points.findIndex((p) => Math.abs((origin + p.tick) * view.current.ppt - cx) <= 5 && Math.abs(valueY(p.value, info, r) - cy) <= 5);
  };

  // ---------- grid pointer ----------

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current!;
    const { vx, vy, cx, cy } = toContent(e);
    if (vx >= el.clientWidth || vy >= el.clientHeight) return; // scrollbar
    (el.closest('[tabindex]') as HTMLElement | null)?.focus({ preventScroll: true });
    const st = useStudio.getState();
    const project = st.project;
    const pv = usePlaylistView.getState();
    const v = view.current;
    const track = project.playlist.tracks[Math.floor(cy / v.trackH)];
    if (track && track.id !== pv.selTrackId) pv.set({ selTrackId: track.id });
    const hit = hitClip(cx, cy);
    const mod = e.ctrlKey || e.metaKey;
    const capture = () => el.setPointerCapture(e.pointerId);
    rightClick.current = null;

    if (e.button === 2 || (e.button === 0 && pv.tool === 'delete')) {
      if (hit?.clip.kind === 'automation' && e.button === 2) {
        const i = hitPoint(hit.clip, hit.rect, cx, cy);
        const lane = project.automations.find((a) => a.id === (hit.clip as AutomationClip).automationId);
        if (i >= 0 && lane) {
          if (lane.points.length > 1) st.updateAutomation(lane.id, { points: lane.points.filter((_, j) => j !== i) });
          return;
        }
      }
      // Right button: erasing starts once the pointer moves; a click without movement opens the menu.
      const right = e.button === 2;
      if (right) rightClick.current = { cx, cy, clientX: e.clientX, clientY: e.clientY, hit: hit?.clip.id ?? null, moved: false };
      const ids = new Set<Id>(hit && !right ? [hit.clip.id] : []);
      drag.current = { kind: 'erase', ids };
      preview.current = { hidden: ids };
      capture();
      requestDraw();
      return;
    }
    if (e.button !== 0) return;

    if (pv.tool === 'mute') {
      const ids = new Set<Id>(hit ? [hit.clip.id] : []);
      drag.current = { kind: 'mute', ids };
      preview.current = { muted: ids };
      capture();
      requestDraw();
      return;
    }

    if (!hit) {
      if (e.shiftKey || pv.tool === 'select') {
        drag.current = { kind: 'marquee', x0: cx, y0: cy, base: mod ? [...pv.selection] : [] };
        if (!mod) pv.select([]);
      } else {
        if (pv.selection.size) pv.select([]);
        if (!track) return;
        drag.current = { kind: 'paint' };
        updatePaint(cx, cy, e.altKey);
      }
      capture();
      return;
    }

    const clip = hit.clip;
    if (mod) {
      const next = new Set(pv.selection);
      if (next.has(clip.id)) next.delete(clip.id); else next.add(clip.id);
      pv.set({ selection: next });
      return;
    }
    if (clip.kind === 'pattern') pv.set({ brush: { kind: 'pattern', patternId: clip.patternId } });
    else if (clip.kind === 'audio') pv.set({ brush: { kind: 'audio', assetId: clip.assetId } });

    if (clip.kind === 'automation' && hit.zone === 'body') {
      const lane = project.automations.find((a) => a.id === clip.automationId);
      if (!lane) return;
      const info = paramInfo(project, lane.target);
      const points = lane.points.map((p) => ({ ...p }));
      let index = hitPoint(clip, hit.rect, cx, cy);
      if (index < 0) {
        const origin = clip.start - clip.offset;
        const pointSnap = e.altKey || !v.snap ? 0 : Math.min(v.snap, TICKS_PER_STEP);
        const tick = Math.max(0, snapTick(cx / v.ppt, pointSnap) - origin);
        points.push({ tick, value: yValue(cy, info, hit.rect) });
        index = points.length - 1;
      }
      if (!pv.selection.has(clip.id)) pv.select([clip.id]);
      drag.current = { kind: 'point', clip, index, points, info, rect: hit.rect };
      preview.current = { points: { automationId: clip.automationId, points } };
      capture();
      requestDraw();
      return;
    }

    if (!pv.selection.has(clip.id)) pv.select([clip.id]);
    const ids = [...usePlaylistView.getState().selection];
    if (hit.zone === 'left' || hit.zone === 'right') {
      drag.current = { kind: hit.zone === 'left' ? 'resizeL' : 'resizeR', ids, anchor: clip, x0: cx };
    } else {
      const track0 = trackIndex(project.playlist.tracks).get(clip.trackId) ?? 0;
      drag.current = { kind: 'move', ids, anchor: clip, track0, x0: cx, y0: cy, moved: false, copy: e.shiftKey };
    }
    capture();
  };

  const updatePaint = (cx: number, cy: number, free: boolean) => {
    const project = useStudio.getState().project;
    const v = view.current;
    const ti = Math.max(0, Math.min(project.playlist.tracks.length - 1, Math.floor(cy / v.trackH)));
    const b = brushClip(project);
    if (!b) return;
    const start = Math.max(0, floorTick(cx / v.ppt, free ? 0 : v.snap));
    preview.current = { ghost: { track: ti, start, length: b.length, color: b.color, label: b.label } };
    requestDraw();
  };

  const updateCursor = (cx: number, cy: number) => {
    const el = scrollRef.current!;
    const hit = hitClip(cx, cy);
    const tool = usePlaylistView.getState().tool;
    let cursor = tool === 'draw' ? 'crosshair' : 'default';
    if (tool === 'mute' || tool === 'delete') cursor = 'pointer';
    else if (hit) {
      if (hit.zone === 'left' || hit.zone === 'right') cursor = 'ew-resize';
      else if (hit.clip.kind === 'automation' && hit.zone === 'body') cursor = hitPoint(hit.clip, hit.rect, cx, cy) >= 0 ? 'move' : 'copy';
      else cursor = 'grab';
    }
    if (el.style.cursor !== cursor) el.style.cursor = cursor;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { cx, cy } = toContent(e);
    const d = drag.current;
    if (!d) { updateCursor(cx, cy); return; }
    const project = useStudio.getState().project;
    const v = view.current;
    const g = e.altKey ? 0 : v.snap;
    const byId = (id: Id) => project.playlist.clips.find((c) => c.id === id);

    if (d.kind === 'move') {
      if (!d.moved && Math.abs(cx - d.x0) < 3 && Math.abs(cy - d.y0) < 3) return;
      d.moved = true;
      const clips = d.ids.map(byId).filter((c): c is Clip => !!c);
      if (!clips.length) return;
      const idx = trackIndex(project.playlist.tracks);
      let dt = snapTick(d.anchor.start + (cx - d.x0) / v.ppt, g) - d.anchor.start;
      dt = Math.max(dt, -Math.min(...clips.map((c) => c.start)));
      const tis = clips.map((c) => idx.get(c.trackId) ?? 0);
      const target = Math.floor(cy / v.trackH);
      const dTrack = Math.max(-Math.min(...tis), Math.min(project.playlist.tracks.length - 1 - Math.max(...tis), target - d.track0));
      const overrides = new Map(clips.map((c, i) => [c.id, { start: c.start + dt, trackId: project.playlist.tracks[tis[i] + dTrack].id }]));
      preview.current = { overrides };
    } else if (d.kind === 'resizeR' || d.kind === 'resizeL') {
      const minLen = v.snap || TICKS_PER_STEP;
      const clips = d.ids.map(byId).filter((c): c is Clip => !!c);
      const overrides = new Map<Id, { start?: number; length?: number; offset?: number }>();
      if (d.kind === 'resizeR') {
        const end = d.anchor.start + d.anchor.length;
        const dl = snapTick(end + (cx - d.x0) / v.ppt, g) - end;
        for (const c of clips) {
          let len = Math.max(Math.min(minLen, c.length), c.length + dl);
          if (c.kind === 'audio') {
            const max = assetTicks(project, c.assetId);
            if (max) len = Math.min(len, Math.max(1, max - c.offset));
          }
          overrides.set(c.id, { length: len });
        }
      } else {
        const ds = snapTick(d.anchor.start + (cx - d.x0) / v.ppt, g) - d.anchor.start;
        for (const c of clips) {
          const dc = Math.max(-c.offset, -c.start, Math.min(c.length - Math.min(minLen, c.length), ds));
          overrides.set(c.id, { start: c.start + dc, offset: c.offset + dc, length: c.length - dc });
        }
      }
      preview.current = { overrides };
    } else if (d.kind === 'marquee') {
      const m = { x0: d.x0, y0: d.y0, x1: cx, y1: cy };
      preview.current = { marquee: m };
      const x0 = Math.min(m.x0, m.x1), x1 = Math.max(m.x0, m.x1), y0 = Math.min(m.y0, m.y1), y1 = Math.max(m.y0, m.y1);
      const idx = trackIndex(project.playlist.tracks);
      const hits = project.playlist.clips.filter((c) => {
        const ti = idx.get(c.trackId);
        if (ti === undefined) return false;
        const r = clipRect(c, ti, v.ppt, v.trackH);
        return r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0;
      }).map((c) => c.id);
      usePlaylistView.getState().select([...d.base, ...hits]);
    } else if (d.kind === 'paint') {
      updatePaint(cx, cy, e.altKey);
      return;
    } else if (d.kind === 'erase' || d.kind === 'mute') {
      const hit = hitClip(cx, cy);
      const rc = d.kind === 'erase' ? rightClick.current : null;
      if (rc && !rc.moved) {
        if (Math.hypot(cx - rc.cx, cy - rc.cy) <= MENU_SLOP && (!hit || hit.clip.id === rc.hit)) return;
        rc.moved = true;
        if (rc.hit) d.ids.add(rc.hit);
      }
      if (hit) d.ids.add(hit.clip.id);
      preview.current = d.kind === 'erase' ? { hidden: new Set(d.ids) } : { muted: new Set(d.ids) };
    } else if (d.kind === 'point') {
      const origin = d.clip.start - d.clip.offset;
      const pointSnap = g ? Math.min(g, TICKS_PER_STEP) : 0;
      const tick = Math.max(0, snapTick(cx / v.ppt, pointSnap) - origin);
      d.points[d.index] = { ...d.points[d.index], tick, value: yValue(cy, d.info, d.rect) };
      preview.current = { points: { automationId: d.clip.automationId, points: d.points } };
    }
    requestDraw();
  };

  const finish = (commit: boolean, e?: React.PointerEvent) => {
    const d = drag.current;
    const pre = preview.current;
    const rc = rightClick.current;
    drag.current = null;
    preview.current = {};
    rightClick.current = null;
    requestDraw();
    if (!d || !commit) return;
    if (d.kind === 'erase' && rc && !rc.moved) { openGridMenu(rc); return; }
    const st = useStudio.getState();
    const pv = usePlaylistView.getState();
    const project = st.project;

    if (d.kind === 'move') {
      if (!d.moved) {
        if (e) {
          const { cx, cy } = toContent(e);
          if (hitClip(cx, cy)?.clip.id === d.anchor.id) pv.select([d.anchor.id]);
        }
        return;
      }
      const overrides = pre.overrides;
      if (!overrides?.size) return;
      if (d.copy) {
        st.batch('copyClips', () => {
          const ids = new Set(d.ids);
          const src = project.playlist.clips.filter((c) => ids.has(c.id));
          const dt = (overrides.get(d.anchor.id)?.start ?? d.anchor.start) - d.anchor.start;
          const copies = st.duplicateClips(d.ids, dt);
          st.updateClips(copies.map((id, i) => ({ id, trackId: overrides.get(src[i].id)?.trackId ?? src[i].trackId })));
          pv.select(copies);
        });
      } else {
        st.updateClips([...overrides].map(([id, o]) => ({ id, ...o })));
      }
    } else if (d.kind === 'resizeL' || d.kind === 'resizeR') {
      if (pre.overrides?.size) st.updateClips([...pre.overrides].map(([id, o]) => ({ id, ...o })));
    } else if (d.kind === 'paint') {
      const g = pre.ghost;
      const track = g && project.playlist.tracks[g.track];
      if (!g || !track) return;
      const b = brushClip(project);
      if (!b) return;
      const id = b.brush.kind === 'audio'
        ? st.placeClip({ kind: 'audio', assetId: b.brush.assetId, trackId: track.id, start: g.start, length: g.length, gain: 1, mixerTrack: MASTER_ID })
        : st.placeClip({ kind: 'pattern', patternId: b.brush.patternId, trackId: track.id, start: g.start, length: g.length });
      pv.select([id]);
    } else if (d.kind === 'erase') {
      if (d.ids.size) {
        st.removeClips([...d.ids]);
        pv.select([...pv.selection].filter((id) => !d.ids.has(id)));
      }
    } else if (d.kind === 'mute') {
      const patches = project.playlist.clips.filter((c) => d.ids.has(c.id)).map((c) => ({ id: c.id, mute: !c.mute }));
      if (patches.length) st.updateClips(patches);
    } else if (d.kind === 'point') {
      const points = [...d.points].sort((a, b) => a.tick - b.tick);
      st.updateAutomation(d.clip.automationId, { points });
    }
  };

  const openGridMenu = (rc: RightClick) => {
    const v = view.current;
    const pv = usePlaylistView.getState();
    const tick = Math.max(0, rc.cx / v.ppt);
    const base = { x: rc.clientX, y: rc.clientY, tick, snapped: floorTick(tick, v.snap), track: Math.max(0, Math.floor(rc.cy / v.trackH)) };
    if (rc.hit) {
      if (!pv.selection.has(rc.hit)) pv.select([rc.hit]);
      setMenu({ ...base, kind: 'clip', clipId: rc.hit, ai: aiItems() });
    } else {
      setMenu({ ...base, kind: 'empty', ai: aiItems() });
    }
  };

  const refocus = () => (scrollRef.current?.closest('[tabindex]') as HTMLElement | null)?.focus({ preventScroll: true });

  const onDoubleClick = (e: React.MouseEvent) => {
    const { cx, cy } = toContent(e);
    const hit = hitClip(cx, cy);
    if (hit?.clip.kind !== 'pattern' || hit.zone === 'left' || hit.zone === 'right') return;
    openPattern(hit.clip.patternId, 'auto', { clipId: hit.clip.id, trackId: hit.clip.trackId });
  };

  // ---------- drop from the picker ----------

  const onDragOver = (e: React.DragEvent) => {
    const types = e.dataTransfer.types;
    if (!types.includes(PATTERN_DRAG_TYPE) && !types.includes(AUDIO_DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const onDrop = (e: React.DragEvent) => {
    const patternId = e.dataTransfer.getData(PATTERN_DRAG_TYPE);
    const assetId = e.dataTransfer.getData(AUDIO_DRAG_TYPE);
    if (!patternId && !assetId) return;
    e.preventDefault();
    const st = useStudio.getState();
    const project = st.project;
    const { cx, cy } = toContent(e);
    const v = view.current;
    const start = Math.max(0, floorTick(cx / v.ppt, e.altKey ? 0 : v.snap));
    const trackId = project.playlist.tracks[Math.floor(cy / v.trackH)]?.id ?? st.addPlaylistTrack();
    const pv = usePlaylistView.getState();
    if (patternId) {
      const pat = project.patterns.find((p) => p.id === patternId);
      if (!pat) return;
      const id = st.placeClip({ kind: 'pattern', patternId, trackId, start, length: patternLengthTicks(pat, project.timeSig) });
      pv.set({ brush: { kind: 'pattern', patternId }, selection: new Set([id]), selTrackId: trackId });
    } else {
      const length = assetTicks(project, assetId);
      if (!length) return;
      const id = st.placeClip({ kind: 'audio', assetId, trackId, start, length, gain: 1, mixerTrack: MASTER_ID });
      pv.set({ brush: { kind: 'audio', assetId }, selection: new Set([id]), selTrackId: trackId });
    }
  };

  // ---------- ruler ----------

  const rulerTick = (clientX: number) => {
    const el = scrollRef.current!;
    const r = el.getBoundingClientRect();
    return Math.max(0, (clientX - r.left + el.scrollLeft) / view.current.ppt);
  };

  const onRulerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    rulerDrag.current = { x0: e.clientX, t0: rulerTick(e.clientX), pending: null };
  };
  const onRulerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = rulerDrag.current;
    if (!d || (!d.pending && Math.abs(e.clientX - d.x0) < 4)) return;
    const g = e.altKey ? 0 : view.current.snap || TICKS_PER_STEP;
    let a = snapTick(Math.min(d.t0, rulerTick(e.clientX)), g);
    let b = snapTick(Math.max(d.t0, rulerTick(e.clientX)), g);
    if (b <= a) b = a + (g || TICKS_PER_STEP);
    a = Math.max(0, a);
    d.pending = [a, b];
    requestDraw();
  };
  const onRulerMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    rulerDrag.current = null;
    const tick = rulerTick(e.clientX);
    setMenu({ x: e.clientX, y: e.clientY, kind: 'ruler', tick, snapped: floorTick(tick, view.current.snap), track: 0, ai: [] });
  };
  const onRulerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = rulerDrag.current;
    rulerDrag.current = null;
    if (!d) return;
    const transport = getEngine().transport;
    if (d.pending) transport.setLoop(d.pending);
    else transport.seek(floorTick(d.t0, e.altKey ? 0 : view.current.snap));
    requestDraw();
  };

  // ---------- render ----------

  const onScroll = () => {
    const el = scrollRef.current!;
    if (autoScrolling.current) autoScrolling.current = false;
    else userScrollAt.current = performance.now();
    if (headsRef.current) headsRef.current.style.transform = `translateY(${-el.scrollTop}px)`;
    requestDraw();
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 border-b" style={{ height: RULER_H }}>
        <div className="flex shrink-0 items-center border-r bg-secondary px-2 text-xs text-muted-foreground" style={{ width: HEAD_W }}>
          Spuren
        </div>
        <div
          className="relative min-w-0 flex-1 cursor-pointer overflow-hidden"
          title="Klick springt, Ziehen setzt den Loop, Rechtsklick öffnet das Menü"
          onPointerDown={onRulerDown}
          onPointerMove={onRulerMove}
          onPointerUp={onRulerUp}
          onPointerCancel={() => { rulerDrag.current = null; requestDraw(); }}
          onLostPointerCapture={() => { rulerDrag.current = null; requestDraw(); }}
          onContextMenu={onRulerMenu}
        >
          <canvas ref={rulerRef} className="block" style={{ width: size.w, height: RULER_H }} />
          <div ref={rulerHeadRef} className="pointer-events-none absolute top-0 left-0 h-full" style={{ display: 'none' }}>
            <div className="absolute bottom-0 -left-[5px] h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-primary" />
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="relative shrink-0 overflow-hidden border-r bg-card" style={{ width: HEAD_W }}>
          <div ref={headsRef}>
            {tracks.map((t) => <TrackHeader key={t.id} track={t} tracks={tracks} height={trackH} selected={t.id === selTrackId} />)}
            <div className="flex items-center px-1.5" style={{ height: EXTRA_H }}>
              <Button
                variant="ghost" size="sm"
                className="h-7 gap-1.5 px-2 text-xs text-muted-foreground"
                onClick={() => usePlaylistView.getState().set({ selTrackId: useStudio.getState().addPlaylistTrack() })}
              >
                <Plus /> Spur
              </Button>
            </div>
          </div>
        </div>

        <div className="relative min-w-0 flex-1">
          <div
            ref={scrollRef}
            className="absolute inset-0 overflow-auto"
            onScroll={onScroll}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => finish(true, e)}
            onPointerCancel={() => finish(false)}
            onLostPointerCapture={() => finish(false)}
            onDoubleClick={onDoubleClick}
            onContextMenu={(e) => e.preventDefault()}
            onDragOver={onDragOver}
            onDrop={onDrop}
          >
            <div style={{ width: contentW, height: contentH }}>
              <canvas ref={canvasRef} className="sticky top-0 left-0 block" style={{ width: size.w, height: size.h }} />
            </div>
          </div>
          <div
            ref={headRef}
            className="pointer-events-none absolute top-0 left-0 w-px bg-primary"
            style={{ display: 'none', height: size.h }}
          />
        </div>
      </div>
      {menu && (
        <PlaylistMenu
          menu={menu} onClose={() => setMenu(null)} onRefocus={refocus}
          onRename={(patternId) => setRename({ x: menu.x, y: menu.y, patternId })}
        />
      )}
      {rename && <RenameField {...rename} onDone={() => { setRename(null); refocus(); }} />}
    </div>
  );
}

/**
 * Playlist tracks have only a mute flag, so solo works like in FL: it mutes every other track,
 * and a second click unmutes them all again.
 */
function isSoloed(track: PlaylistTrack, tracks: PlaylistTrack[]) {
  return tracks.length > 1 && !track.mute && tracks.every((t) => t.id === track.id || t.mute);
}

// Track mute and solo only act on the song: in pattern mode the click would seem to do nothing.
function toSongMode() {
  const t = getEngine().transport;
  if (t.state.mode !== 'song') t.setMode('song');
}

function TrackHeader({ track, tracks, height, selected }: { track: PlaylistTrack; tracks: PlaylistTrack[]; height: number; selected: boolean }) {
  const st = useStudio.getState();
  const nameRef = useRef<HTMLInputElement>(null);
  const solo = isSoloed(track, tracks);
  const remove = async () => {
    const used = useStudio.getState().project.playlist.clips.some((c) => c.trackId === track.id);
    if (used && !(await confirmAction({
      title: `Spur „${track.name}“ entfernen?`,
      description: 'Alle Clips auf dieser Spur werden mit entfernt.',
      confirmLabel: 'Entfernen',
      destructive: true,
    }))) return;
    st.removePlaylistTrack(track.id);
  };
  const toggleSolo = () => {
    toSongMode();
    st.batch('toggleSolo', () => {
      for (const t of tracks) {
        const mute = solo ? false : t.id !== track.id;
        if (t.mute !== mute) st.updatePlaylistTrack(t.id, { mute });
      }
    });
  };
  const compact = height < 30;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn('group flex items-center gap-1 border-b pr-1', selected && 'bg-secondary', track.mute && 'opacity-60')}
          style={{ height }}
          onPointerDown={() => usePlaylistView.getState().set({ selTrackId: track.id })}
        >
          <span className="h-full w-1 shrink-0" style={{ background: track.color }} />
          <input
            ref={nameRef}
            className="h-6 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 text-xs hover:border-input focus:border-ring focus:outline-none"
            value={track.name}
            autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
            onChange={(e) => st.updatePlaylistTrack(track.id, { name: e.target.value })}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }}
            title="Spur umbenennen"
          />
          <ChannelToggle
            size="sm" tone="mute" pressed={track.mute}
            aria-label={track.mute ? 'Spur einschalten' : 'Spur stummschalten'}
            title={track.mute ? 'Stumm. Klick schaltet ein' : 'Stumm schalten'}
            className={cn('w-5', compact && 'h-5', 'data-pressed:border-transparent data-pressed:bg-destructive data-pressed:text-white')}
            onPressedChange={(p) => { toSongMode(); st.updatePlaylistTrack(track.id, { mute: p }); }}
          >
            <VolumeX />
          </ChannelToggle>
          <ChannelToggle
            size="sm" tone="solo" pressed={solo}
            aria-label="Solo"
            title={solo ? 'Solo an. Klick schaltet alle Spuren wieder ein' : 'Solo: alle anderen Spuren stumm'}
            className={cn('w-5', compact && 'h-5', 'data-pressed:border-transparent data-pressed:bg-channel-solo data-pressed:text-black')}
            onPressedChange={toggleSolo}
          >
            <Headphones />
          </ChannelToggle>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-44">
        <ContextMenuItem className="h-7 text-xs" onSelect={() => setTimeout(() => nameRef.current?.select(), 0)}><Pencil /> Umbenennen</ContextMenuItem>
        <ContextMenuItem className="h-7 text-xs" onSelect={() => st.updatePlaylistTrack(track.id, { mute: !track.mute })}><VolumeX /> {track.mute ? 'Einschalten' : 'Stumm schalten'}</ContextMenuItem>
        <ContextMenuItem className="h-7 text-xs" disabled={tracks.length < 2} onSelect={toggleSolo}><Headphones /> {solo ? 'Solo aufheben' : 'Solo'}</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" className="h-7 text-xs" onSelect={remove}><Trash2 /> Spur entfernen</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
