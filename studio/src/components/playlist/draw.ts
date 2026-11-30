import { assetStore } from '@/lib/audio/assets';
import { secondsPerTick, ticksPerBar, ticksPerBeat } from '@/lib/model/time';
import type { AutomationPoint, Clip, Id, Project } from '@/lib/model/types';
import { paramInfo } from './automationTargets';
import { peakRange, peaksOf } from './peaks';
import { patternPreview } from './preview';

export const COLORS = {
  bg: '#1d2125',
  rowA: '#2a3036',
  rowB: '#262b31',
  rowSel: '#323a42',
  panel2: '#343b42',
  line: '#444d56',
  text: '#d6dde4',
  dim: '#8b96a1',
  accent: '#f59e0b',
  audio: '#38bdf8',
  automation: '#a78bfa',
};

export interface Rect { x: number; y: number; w: number; h: number }

/** Live preview of a gesture; drawn instead of the project state until the gesture commits. */
export interface DragPreview {
  overrides?: Map<Id, Partial<Pick<Clip, 'start' | 'length' | 'offset' | 'trackId'>>>;
  hidden?: ReadonlySet<Id>;
  /** Clips whose mute flag is shown flipped. */
  muted?: ReadonlySet<Id>;
  points?: { automationId: Id; points: AutomationPoint[] };
  ghost?: { track: number; start: number; length: number; color: string; label: string };
  /** Marquee in content pixels. */
  marquee?: { x0: number; y0: number; x1: number; y1: number };
}

export interface Scene {
  project: Project;
  trackIndex: Map<Id, number>;
  ppt: number;
  trackH: number;
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
  snap: number;
  selection: ReadonlySet<Id>;
  selTrackId: Id | null;
  loop: [number, number] | null;
  songMode: boolean;
  drag: DragPreview;
}

export const headerH = (h: number) => Math.min(14, Math.floor(h / 2));

export function clipRect(clip: Pick<Clip, 'start' | 'length'>, track: number, ppt: number, trackH: number): Rect {
  return { x: clip.start * ppt, y: track * trackH + 1, w: Math.max(2, clip.length * ppt), h: trackH - 2 };
}

/** Value area of an automation clip (below the header strip). */
export function autoBody(r: Rect) {
  return { top: r.y + headerH(r.h) + 3, bottom: r.y + r.h - 3 };
}

export function clipColor(project: Project, clip: Clip): string {
  if (clip.kind === 'pattern') return project.patterns.find((p) => p.id === clip.patternId)?.color ?? COLORS.dim;
  return clip.kind === 'audio' ? COLORS.audio : COLORS.automation;
}

export function clipLabel(project: Project, clip: Clip): string {
  if (clip.kind === 'pattern') return project.patterns.find((p) => p.id === clip.patternId)?.name ?? 'Pattern fehlt';
  if (clip.kind === 'audio') return project.audioAssets[clip.assetId]?.name ?? 'Audio fehlt';
  const lane = project.automations.find((a) => a.id === clip.automationId);
  if (!lane) return 'Automation fehlt';
  // The live target name follows renames of tracks and effects; the stored name is the fallback.
  const info = paramInfo(project, lane.target);
  return info.label !== lane.target ? info.label : lane.name;
}

/** Applies the drag preview to a clip. */
export function effectiveClip(clip: Clip, drag: DragPreview): Clip {
  const o = drag.overrides?.get(clip.id);
  let c = o ? ({ ...clip, ...o } as Clip) : clip;
  if (drag.muted?.has(clip.id)) c = { ...c, mute: !c.mute };
  return c;
}

export function lanePoints(project: Project, automationId: Id, drag: DragPreview): AutomationPoint[] {
  if (drag.points?.automationId === automationId) return [...drag.points.points].sort((a, b) => a.tick - b.tick);
  return project.automations.find((a) => a.id === automationId)?.points ?? [];
}

function setupCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** Step between drawn grid lines so they stay at least `minPx` apart. */
function lineStep(base: number, ppt: number, minPx: number) {
  let step = base;
  while (step * ppt < minPx) step *= 2;
  return step;
}

export function drawGrid(canvas: HTMLCanvasElement, s: Scene) {
  const ctx = setupCanvas(canvas, s.width, s.height);
  const { project, ppt, trackH, scrollX, scrollY, width, height } = s;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(-scrollX, -scrollY);

  const tracks = project.playlist.tracks;
  const first = Math.max(0, Math.floor(scrollY / trackH));
  const last = Math.min(tracks.length - 1, Math.floor((scrollY + height) / trackH));
  for (let i = first; i <= last; i++) {
    const t = tracks[i];
    ctx.fillStyle = t.id === s.selTrackId ? COLORS.rowSel : i % 2 ? COLORS.rowB : COLORS.rowA;
    ctx.fillRect(scrollX, i * trackH, width, trackH);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(scrollX, (i + 1) * trackH - 1, width, 1);
  }
  const gridBottom = Math.min(scrollY + height, tracks.length * trackH);

  const t0 = scrollX / ppt, t1 = (scrollX + width) / ppt;
  const bar = ticksPerBar(project.timeSig), beat = ticksPerBeat(project.timeSig);
  const vline = (step: number, color: string) => {
    ctx.fillStyle = color;
    for (let t = Math.floor(t0 / step) * step; t <= t1; t += step) ctx.fillRect(Math.round(t * ppt), scrollY, 1, gridBottom - scrollY);
  };
  if (s.snap > 0 && s.snap < beat && s.snap * ppt >= 10) vline(s.snap, 'rgba(255,255,255,0.025)');
  if (beat * ppt >= 8) vline(beat, 'rgba(255,255,255,0.05)');
  vline(lineStep(bar, ppt, 6), 'rgba(255,255,255,0.13)');

  if (s.loop) {
    const [a, b] = s.loop;
    ctx.fillStyle = s.songMode ? 'rgba(245,158,11,0.07)' : 'rgba(245,158,11,0.03)';
    ctx.fillRect(a * ppt, scrollY, (b - a) * ppt, gridBottom - scrollY);
    ctx.fillStyle = 'rgba(245,158,11,0.45)';
    ctx.fillRect(Math.round(a * ppt), scrollY, 1, gridBottom - scrollY);
    ctx.fillRect(Math.round(b * ppt), scrollY, 1, gridBottom - scrollY);
  }

  ctx.font = '12px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  for (const raw of project.playlist.clips) {
    if (s.drag.hidden?.has(raw.id)) continue;
    const clip = effectiveClip(raw, s.drag);
    const ti = s.trackIndex.get(clip.trackId);
    if (ti === undefined) continue;
    const r = clipRect(clip, ti, ppt, trackH);
    if (r.x > scrollX + width || r.x + r.w < scrollX || r.y > scrollY + height || r.y + r.h < scrollY) continue;
    drawClip(ctx, s, clip, r, t0, t1);
  }

  const g = s.drag.ghost;
  if (g) {
    const r = clipRect(g, g.track, ppt, trackH);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = g.color;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.globalAlpha = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = g.color;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(g.label, r.x + 4, r.y + headerH(r.h) / 2 + 1);
  }

  const m = s.drag.marquee;
  if (m) {
    const x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1), w = Math.abs(m.x1 - m.x0), h = Math.abs(m.y1 - m.y0);
    ctx.fillStyle = 'rgba(245,158,11,0.1)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = COLORS.accent;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }
  ctx.restore();
}

function drawClip(ctx: CanvasRenderingContext2D, s: Scene, clip: Clip, r: Rect, t0: number, t1: number) {
  const { project, ppt } = s;
  const color = clipColor(project, clip);
  const hh = headerH(r.h);
  const muted = !!clip.mute;
  const selected = s.selection.has(clip.id);
  const end = clip.start + clip.length;
  const vis0 = Math.max(clip.start, t0), vis1 = Math.min(end, t1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();

  ctx.fillStyle = muted ? '#4b5563' : color;
  ctx.globalAlpha = muted ? 0.15 : 0.22;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.globalAlpha = muted ? 0.4 : 0.9;
  ctx.fillRect(r.x, r.y, r.w, hh);
  ctx.globalAlpha = muted ? 0.45 : 1;

  const top = r.y + hh + 2, bottom = r.y + r.h - 2;
  if (clip.kind === 'pattern') {
    const pat = project.patterns.find((p) => p.id === clip.patternId);
    if (pat) {
      const pv = patternPreview(pat, project.channels, project.timeSig);
      const len = pv.length;
      const origin = clip.start - clip.offset;
      const k0 = Math.floor((vis0 - origin) / len), k1 = Math.ceil((vis1 - origin) / len);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (let k = k0; k <= k1; k++) {
        const t = origin + k * len;
        if (t > clip.start && t < end) ctx.fillRect(Math.round(t * ppt), r.y + hh, 1, r.h - hh);
      }
      if (pv.rows && bottom - top >= 4 && len * ppt >= 4) {
        const rowH = Math.min(6, (bottom - top) / pv.rows);
        const y0 = top + (bottom - top - rowH * pv.rows) / 2;
        const ev = pv.events;
        ctx.fillStyle = muted ? '#9ca3af' : color;
        for (let k = k0; k <= k1; k++) {
          const base = origin + k * len;
          for (let i = 0; i < ev.length; i += 3) {
            const st = base + ev[i];
            if (st + ev[i + 1] < vis0 || st > vis1) continue;
            ctx.fillRect(st * ppt, y0 + ev[i + 2] * rowH, Math.max(1, ev[i + 1] * ppt - 1), rowH >= 3 ? rowH - 1 : Math.max(1.5, rowH));
          }
        }
      }
    }
  } else if (clip.kind === 'audio') {
    const buf = assetStore.get(clip.assetId);
    if (!buf) {
      ctx.fillStyle = COLORS.dim;
      if (bottom - top >= 10) ctx.fillText('Audio wird geladen oder fehlt', r.x + 4 + Math.max(0, s.scrollX - r.x), (top + bottom) / 2);
    } else if (bottom > top) {
      const peaks = peaksOf(buf);
      const factor = secondsPerTick(project.bpm) * buf.sampleRate;
      const mid = (top + bottom) / 2, amp = ((bottom - top) / 2) * Math.min(1.5, Math.max(0.1, clip.gain));
      ctx.fillStyle = muted ? '#9ca3af' : COLORS.audio;
      const px0 = Math.floor(vis0 * ppt), px1 = Math.ceil(vis1 * ppt);
      for (let px = px0; px < px1; px++) {
        const a = (px / ppt - clip.start + clip.offset) * factor;
        const b = ((px + 1) / ppt - clip.start + clip.offset) * factor;
        const pr = peakRange(peaks, a, b);
        if (!pr) continue;
        const y1 = Math.max(top, mid - pr[1] * amp), y2 = Math.min(bottom, mid - pr[0] * amp);
        ctx.fillRect(px, y1, 1, Math.max(1, y2 - y1));
      }
    }
  } else {
    const lane = project.automations.find((a) => a.id === clip.automationId);
    if (lane) drawAutomation(ctx, s, clip, r, lanePoints(project, lane.id, s.drag), paramInfo(project, lane.target), muted);
  }

  ctx.globalAlpha = 1;
  if (hh >= 9) {
    ctx.fillStyle = muted ? '#9ca3af' : '#0b0f14';
    const label = clipLabel(project, clip);
    // Keep the name visible when the clip starts left of the viewport.
    const tx = Math.max(r.x + 4, Math.min(s.scrollX + 4, r.x + r.w - 40));
    ctx.fillText(label, tx, r.y + hh / 2 + 1);
  }
  ctx.restore();

  ctx.strokeStyle = selected ? '#ffffff' : 'rgba(0,0,0,0.55)';
  ctx.lineWidth = selected ? 1.5 : 1;
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  ctx.lineWidth = 1;
}

function drawAutomation(
  ctx: CanvasRenderingContext2D, s: Scene, clip: Clip, r: Rect, pts: AutomationPoint[],
  info: { min: number; max: number }, muted: boolean,
) {
  const { top, bottom } = autoBody(r);
  if (bottom <= top || !pts.length) return;
  const span = info.max - info.min || 1;
  const vy = (v: number) => bottom - ((Math.max(info.min, Math.min(info.max, v)) - info.min) / span) * (bottom - top);
  const origin = clip.start - clip.offset;
  const xs: number[] = [], ys: number[] = [];
  xs.push(r.x - 2); ys.push(vy(pts[0].value));
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const x = (origin + p.tick) * s.ppt;
    if (i > 0 && pts[i - 1].curve === 'hold') { xs.push(x); ys.push(vy(pts[i - 1].value)); }
    xs.push(x); ys.push(vy(p.value));
  }
  xs.push(r.x + r.w + 2); ys.push(vy(pts[pts.length - 1].value));

  ctx.beginPath();
  ctx.moveTo(xs[0], bottom);
  for (let i = 0; i < xs.length; i++) ctx.lineTo(xs[i], ys[i]);
  ctx.lineTo(xs[xs.length - 1], bottom);
  ctx.closePath();
  ctx.fillStyle = muted ? 'rgba(156,163,175,0.15)' : 'rgba(167,139,250,0.22)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  for (let i = 1; i < xs.length; i++) ctx.lineTo(xs[i], ys[i]);
  ctx.strokeStyle = muted ? '#9ca3af' : '#ddd6fe';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.lineWidth = 1;

  ctx.fillStyle = muted ? '#9ca3af' : '#f5f3ff';
  for (const p of pts) {
    const t = origin + p.tick;
    if (t < clip.start || t > clip.start + clip.length) continue;
    ctx.beginPath();
    ctx.arc(t * s.ppt, vy(p.value), 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export interface RulerScene {
  ppt: number;
  scrollX: number;
  width: number;
  height: number;
  bar: number;
  loop: [number, number] | null;
  songMode: boolean;
  /** Loop being dragged, drawn instead of `loop`. */
  pending: [number, number] | null;
}

export function drawRuler(canvas: HTMLCanvasElement, s: RulerScene) {
  const ctx = setupCanvas(canvas, s.width, s.height);
  const { ppt, scrollX, width, height, bar } = s;
  ctx.fillStyle = COLORS.panel2;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = COLORS.line;
  ctx.fillRect(0, height - 1, width, 1);

  const loop = s.pending ?? s.loop;
  if (loop) {
    const x0 = loop[0] * ppt - scrollX, x1 = loop[1] * ppt - scrollX;
    ctx.fillStyle = s.songMode || s.pending ? 'rgba(245,158,11,0.55)' : 'rgba(245,158,11,0.25)';
    ctx.fillRect(x0, 0, x1 - x0, 5);
    ctx.fillRect(x0, 0, 1, height);
    ctx.fillRect(x1 - 1, 0, 1, height);
  }

  const t0 = scrollX / ppt, t1 = (scrollX + width) / ppt;
  const labelStep = lineStep(bar, ppt, 32);
  const tickStep = lineStep(bar / 4, ppt, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let t = Math.floor(t0 / tickStep) * tickStep; t <= t1; t += tickStep) {
    const x = Math.round(t * ppt - scrollX);
    const major = t % bar === 0;
    ctx.fillRect(x, major ? height - 9 : height - 4, 1, major ? 8 : 3);
  }
  ctx.font = '11px ui-monospace, Menlo, monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = COLORS.text;
  for (let t = Math.floor(t0 / labelStep) * labelStep; t <= t1; t += labelStep) {
    ctx.fillText(String(Math.round(t / bar) + 1), Math.round(t * ppt - scrollX) + 3, 6);
  }
}
