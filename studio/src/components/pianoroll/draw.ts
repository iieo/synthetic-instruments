import { inScale, isBlackKey, noteName, pitchClass } from '@/lib/music';
import {
  KEYS_W, RULER_H, displayNotes, gridH, gridW, laneHeight, rowCount, rowOf, rowToY, tickToX, xToTick,
  type DNote, type RollState,
} from './state';

const C = {
  bg: '#1d2125',
  rowWhite: '#30373e',
  rowBlack: '#292f35',
  rowOut: '#21262b',
  rowRoot: '#3a3528',
  sep: '#262b30',
  octave: '#171b1f',
  sub: '#2b3238',
  beat: '#3b434b',
  bar: '#58626c',
  end: 'rgba(0,0,0,0.3)',
  ghost: 'rgba(205,214,224,0.15)',
  ruler: '#22272c',
  text: '#8b96a1',
  lane: '#1f2428',
  accent: '#f59e0b',
  danger: '#ef4444',
  fg: '#d6dde4',
  card: '#2a3036',
  popover: '#343b42',
};

let tokenAt = -1;

/** Pulls the theme tokens into C, at most once a second, so the canvas follows the CSS variables. */
function syncTokens() {
  if (typeof document === 'undefined') return;
  const now = performance.now();
  if (tokenAt >= 0 && now - tokenAt < 1000) return;
  tokenAt = now;
  const cs = getComputedStyle(document.documentElement);
  const read = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  C.bg = read('--background', C.bg);
  C.text = read('--muted-foreground', C.text);
  C.accent = read('--primary', C.accent);
  C.danger = read('--destructive', C.danger);
  C.fg = read('--foreground', C.fg);
  C.card = read('--card', C.card);
  C.popover = read('--popover', C.popover);
}

type Rgb = [number, number, number];

function rgbOf(c: string): Rgb {
  const m6 = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (m6) { const v = parseInt(m6[1], 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
  const m3 = /^#?([0-9a-f]{3})$/i.exec(c.trim());
  if (m3) return [0, 1, 2].map((i) => parseInt(m3[1][i] + m3[1][i], 16)) as Rgb;
  return [245, 158, 11];
}

const shade = ([r, g, b]: Rgb, f: number) => `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;

function visibleRows(s: RollState, gh: number): [number, number] {
  return [Math.max(0, Math.floor(s.sy / s.rowH)), Math.min(rowCount(s) - 1, Math.floor((s.sy + gh) / s.rowH))];
}

/** Ids drawn like a selection: the selection, or the notes of a running move/resize/paint gesture. */
const isHot = (s: RollState, n: DNote) => n.hot || s.sel.has(n.id);

export function drawMain(ctx: CanvasRenderingContext2D, s: RollState) {
  syncTokens();
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, s.w, s.h);
  const gh = gridH(s);
  const notes = displayNotes(s);
  drawGrid(ctx, s, notes, gh);
  drawKeys(ctx, s, gh);
  drawRuler(ctx, s);
  ctx.fillStyle = C.ruler;
  ctx.fillRect(0, 0, KEYS_W, RULER_H);
  if (laneHeight(s)) drawLane(ctx, s, notes, gh);
}

function drawGrid(ctx: CanvasRenderingContext2D, s: RollState, notes: DNote[], gh: number) {
  const gw = gridW(s);
  ctx.save();
  ctx.beginPath();
  ctx.rect(KEYS_W, RULER_H, gw, gh);
  ctx.clip();
  const [r0, r1] = visibleRows(s, gh);
  const scale = !s.pads && s.scaleId ? s.scaleId : '';
  const [lo, hi] = s.range ?? [0, 127];

  for (let r = r0; r <= r1; r++) {
    const y = rowToY(s, r);
    const m = 127 - r;
    let fill: string;
    if (s.pads) fill = r % 2 ? C.rowBlack : C.rowWhite;
    else if (scale && !inScale(m, s.scaleRoot, scale)) fill = C.rowOut;
    else if (scale && pitchClass(m - s.scaleRoot) === 0) fill = C.rowRoot;
    else fill = isBlackKey(m) ? C.rowBlack : C.rowWhite;
    ctx.fillStyle = fill;
    ctx.fillRect(KEYS_W, y, gw, s.rowH);
    if (!s.pads && s.range && (m < lo || m > hi)) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(KEYS_W, y, gw, s.rowH);
    }
    ctx.fillStyle = !s.pads && m % 12 === 0 ? C.octave : C.sep;
    ctx.fillRect(KEYS_W, y + s.rowH - 1, gw, 1);
  }
  const rowsBottom = rowToY(s, rowCount(s));
  if (rowsBottom < RULER_H + gh) {
    ctx.fillStyle = C.bg;
    ctx.fillRect(KEYS_W, rowsBottom, gw, RULER_H + gh - rowsBottom);
  }

  const t0 = Math.max(0, xToTick(s, KEYS_W)), t1 = xToTick(s, s.w);
  const lines = (step: number, color: string) => {
    if (step <= 0) return;
    ctx.fillStyle = color;
    for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) ctx.fillRect(Math.round(tickToX(s, t)), RULER_H, 1, gh);
  };
  if (s.snap && s.snap * s.ppt >= 6) lines(s.snap, C.sub);
  if (s.beat * s.ppt >= 4) lines(s.beat, C.beat);
  lines(s.bar, C.bar);

  const ex = Math.max(KEYS_W, tickToX(s, s.patternLen));
  if (ex < s.w) {
    ctx.fillStyle = C.end;
    ctx.fillRect(ex, RULER_H, s.w - ex, gh);
  }

  if (s.showGhosts && s.ghosts.length) {
    for (const g of s.ghosts) {
      if (g.row < r0 || g.row > r1) continue;
      const x0 = tickToX(s, g.start), x1 = tickToX(s, g.start + g.length);
      if (x1 < KEYS_W || x0 > s.w) continue;
      const y = rowToY(s, g.row) + 1, w = Math.max(2, x1 - x0 - 1), h = Math.max(2, s.rowH - 2);
      if (g.color) {
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = g.color;
        ctx.fillRect(x0, y, w, h);
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(x0 + 0.5, y + 0.5, w - 1, h - 1);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = C.ghost;
        ctx.fillRect(x0, y, w, h);
      }
    }
  }

  drawNotes(ctx, s, notes, r0, r1);

  const d = s.drag;
  if (d?.kind === 'rect') {
    const xa = tickToX(s, Math.min(d.t0, d.t1)), xb = tickToX(s, Math.max(d.t0, d.t1));
    const ya = rowToY(s, Math.min(d.r0, d.r1)), yb = rowToY(s, Math.max(d.r0, d.r1) + 1);
    ctx.fillStyle = C.accent;
    ctx.globalAlpha = 0.12;
    ctx.fillRect(xa, ya, xb - xa, yb - ya);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(xa) + 0.5, Math.round(ya) + 0.5, Math.round(xb - xa), Math.round(yb - ya));
  } else if (d?.kind === 'slice') {
    const x = Math.round(tickToX(s, d.tick));
    const ya = rowToY(s, Math.min(d.r0, d.r1)), yb = rowToY(s, Math.max(d.r0, d.r1) + 1);
    ctx.fillStyle = C.danger;
    ctx.fillRect(x - 1, ya, 2, yb - ya);
  }
  ctx.restore();
}

function drawNotes(ctx: CanvasRenderingContext2D, s: RollState, notes: DNote[], r0: number, r1: number) {
  const rgb = rgbOf(s.color);
  const [lo, hi] = s.range ?? [0, 127];
  ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  for (const n of notes) {
    const r = rowOf(s, n);
    if (r < r0 || r > r1) continue;
    const x0 = Math.round(tickToX(s, n.start)), x1 = Math.round(tickToX(s, n.start + n.length));
    if (x1 < KEYS_W || x0 > s.w) continue;
    const y = rowToY(s, r) + 1, hh = Math.max(2, s.rowH - 2), ww = Math.max(3, x1 - x0 - 1);
    const hot = isHot(s, n);
    const slide = !!n.slide && !s.pads;

    ctx.globalAlpha = n.mute ? 0.3 : slide ? 0.8 : 1;
    ctx.fillStyle = shade(rgb, 0.4 + 0.6 * n.velocity);
    ctx.fillRect(x0, y, ww, hh);
    if (!s.pads && s.range && (n.midi < lo || n.midi > hi)) {
      const a = ctx.globalAlpha;
      ctx.fillStyle = C.danger;
      ctx.globalAlpha = a * 0.55;
      ctx.fillRect(x0, y, ww, hh);
      ctx.globalAlpha = a;
    }
    if (slide) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y, ww, hh);
      ctx.clip();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = -hh; k < ww; k += 5) { ctx.moveTo(x0 + k, y + hh); ctx.lineTo(x0 + k + hh, y); }
      ctx.stroke();
      const tw = Math.min(7, hh * 0.6, ww - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(x0 + 1, y + 1);
      ctx.lineTo(x0 + 1, y + hh - 1);
      ctx.lineTo(x0 + 1 + tw, y + hh / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hot ? '#ffffff' : 'rgba(0,0,0,0.55)';
    ctx.lineWidth = hot ? 1.5 : 1;
    ctx.strokeRect(x0 + 0.5, y + 0.5, ww - 1, hh - 1);
    const syllable = s.labels?.get(n.id);
    if (syllable && hh >= 8 && ww > 8) {
      ctx.fillStyle = n.mute ? 'rgba(214,221,228,0.6)' : 'rgba(0,0,0,0.85)';
      ctx.fillText(syllable, x0 + 3, y + hh / 2 + 0.5, ww - 5);
    } else if (!s.pads && hh >= 10 && ww > 24) {
      ctx.fillStyle = n.mute ? 'rgba(214,221,228,0.6)' : 'rgba(0,0,0,0.75)';
      ctx.fillText(noteName(n.midi), x0 + (slide ? 10 : 3), y + hh / 2 + 0.5, ww - 6);
    }
  }
  ctx.globalAlpha = 1;
}

function drawKeys(ctx: CanvasRenderingContext2D, s: RollState, gh: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, RULER_H, KEYS_W, gh);
  ctx.clip();
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, RULER_H, KEYS_W, gh);
  const [r0, r1] = visibleRows(s, gh);
  ctx.textBaseline = 'middle';

  if (s.pads) {
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
    for (let r = r0; r <= r1; r++) {
      const y = rowToY(s, r), pad = s.pads[r];
      ctx.fillStyle = s.flashRow === r ? '#4b4030' : r % 2 ? C.card : C.popover;
      ctx.fillRect(0, y, KEYS_W - 1, s.rowH);
      if (pad.id === s.defaultPad) {
        ctx.fillStyle = C.accent;
        ctx.fillRect(0, y, 3, s.rowH);
      }
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, y + s.rowH - 1, KEYS_W - 1, 1);
      if (s.rowH >= 9) {
        ctx.fillStyle = C.fg;
        ctx.fillText(pad.label, 6, y + s.rowH / 2, KEYS_W - 10);
      }
    }
  } else {
    const [lo, hi] = s.range ?? [0, 127];
    ctx.font = `${Math.min(10, s.rowH - 1)}px ui-sans-serif, system-ui, sans-serif`;
    for (let r = r0; r <= r1; r++) {
      const y = rowToY(s, r), m = 127 - r;
      const inRange = m >= lo && m <= hi;
      ctx.fillStyle = s.flashRow === r ? C.accent : inRange ? '#dfe4e8' : '#7f878e';
      ctx.fillRect(0, y, KEYS_W - 1, s.rowH);
      if (isBlackKey(m)) {
        ctx.fillStyle = s.flashRow === r ? '#b45309' : inRange ? '#16191c' : '#3a3f45';
        ctx.fillRect(0, y, Math.round(KEYS_W * 0.62), s.rowH);
      }
      const pc = m % 12;
      if (pc === 0 || pc === 5) {
        ctx.fillStyle = '#8e979f';
        ctx.fillRect(0, y + s.rowH - 1, KEYS_W - 1, 1);
      }
      if (pc === 0 && s.rowH >= 8) {
        ctx.fillStyle = '#4b5560';
        ctx.fillText(noteName(m), KEYS_W - 24, y + s.rowH / 2 + 0.5);
      }
    }
  }
  ctx.fillStyle = '#111417';
  ctx.fillRect(KEYS_W - 1, RULER_H, 1, gh);
  ctx.restore();
}

function drawRuler(ctx: CanvasRenderingContext2D, s: RollState) {
  const gw = gridW(s);
  ctx.save();
  ctx.beginPath();
  ctx.rect(KEYS_W, 0, gw, RULER_H);
  ctx.clip();
  ctx.fillStyle = C.ruler;
  ctx.fillRect(KEYS_W, 0, gw, RULER_H);
  const ex = tickToX(s, s.patternLen);
  if (ex < s.w) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(Math.max(KEYS_W, ex), 0, s.w - Math.max(KEYS_W, ex), RULER_H);
  }
  const t0 = Math.max(0, xToTick(s, KEYS_W)), t1 = xToTick(s, s.w);
  if (s.beat * s.ppt >= 8) {
    ctx.fillStyle = '#3f474f';
    for (let t = Math.ceil(t0 / s.beat) * s.beat; t <= t1; t += s.beat) ctx.fillRect(Math.round(tickToX(s, t)), RULER_H - 5, 1, 5);
  }
  let every = 1;
  while (s.bar * s.ppt * every < 34) every *= 2;
  ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  for (let b = Math.floor(t0 / s.bar); b * s.bar <= t1; b++) {
    const x = Math.round(tickToX(s, b * s.bar));
    const label = b % every === 0;
    ctx.fillStyle = label ? '#6b757f' : '#3f474f';
    ctx.fillRect(x, label ? 3 : RULER_H - 8, 1, label ? RULER_H - 3 : 8);
    if (label) {
      ctx.fillStyle = C.text;
      ctx.fillText(String(b + 1), x + 4, RULER_H / 2);
    }
  }
  const px = tickToX(s, s.pasteTick);
  if (px >= KEYS_W - 4 && px <= s.w + 4) {
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.moveTo(px - 4, RULER_H - 6);
    ctx.lineTo(px + 4, RULER_H - 6);
    ctx.lineTo(px, RULER_H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#111417';
  ctx.fillRect(KEYS_W, RULER_H - 1, gw, 1);
  ctx.restore();
}

function drawLane(ctx: CanvasRenderingContext2D, s: RollState, notes: DNote[], gh: number) {
  const top = RULER_H + gh, lh = laneHeight(s), gw = gridW(s);
  const pan = s.laneMode === 'pan';
  ctx.fillStyle = C.ruler;
  ctx.fillRect(0, top, KEYS_W, lh);
  ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.text;
  ctx.fillText(pan ? 'Pan' : 'Velocity', 6, top + lh / 2);
  if (pan) {
    ctx.fillText('L', KEYS_W - 12, top + 10);
    ctx.fillText('R', KEYS_W - 12, top + lh - 10);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(KEYS_W, top, gw, lh);
  ctx.clip();
  ctx.fillStyle = C.lane;
  ctx.fillRect(KEYS_W, top, gw, lh);
  const t0 = Math.max(0, xToTick(s, KEYS_W)), t1 = xToTick(s, s.w);
  ctx.fillStyle = '#2c3339';
  for (let t = Math.ceil(t0 / s.bar) * s.bar; t <= t1; t += s.bar) ctx.fillRect(Math.round(tickToX(s, t)), top, 1, lh);
  const ex = tickToX(s, s.patternLen);
  if (ex < s.w) {
    ctx.fillStyle = C.end;
    ctx.fillRect(Math.max(KEYS_W, ex), top, s.w, lh);
  }

  const y0 = top + 6, y1 = top + lh - 6, ym = (y0 + y1) / 2;
  if (pan) {
    ctx.fillStyle = '#3b434b';
    ctx.fillRect(KEYS_W, Math.round(ym), gw, 1);
  }
  const rgb = rgbOf(s.color);
  const anySel = s.sel.size > 0;
  // Selected and gesture notes last, so they sit on top of chord neighbours.
  const ordered = [...notes].sort((a, b) => Number(isHot(s, a)) - Number(isHot(s, b)));
  for (const n of ordered) {
    const x = Math.round(tickToX(s, n.start));
    if (x < KEYS_W - 4 || x > s.w + 4) continue;
    const hot = isHot(s, n);
    ctx.globalAlpha = anySel && !hot ? 0.35 : n.mute ? 0.4 : 1;
    ctx.fillStyle = hot ? '#ffffff' : shade(rgb, 0.4 + 0.6 * n.velocity);
    const yv = pan ? ym + n.pan * (y1 - y0) / 2 : y1 - n.velocity * (y1 - y0);
    const ya = pan ? Math.min(ym, yv) : yv;
    ctx.fillRect(x, ya, 2, Math.max(1, Math.abs((pan ? ym : y1) - yv)));
    ctx.beginPath();
    ctx.arc(x + 1, yv, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#111417';
  ctx.fillRect(0, top, s.w, 1);
  ctx.restore();
}

export function drawOverlay(ctx: CanvasRenderingContext2D, s: RollState) {
  ctx.clearRect(0, 0, s.w, s.h);
  if (s.playTick === null) return;
  const x = Math.round(tickToX(s, s.playTick));
  if (x < KEYS_W || x > s.w) return;
  const bottom = RULER_H + gridH(s) + laneHeight(s);
  ctx.fillStyle = C.fg;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(x, 0, 1, bottom);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(x - 5, 0);
  ctx.lineTo(x + 6, 0);
  ctx.lineTo(x + 0.5, 7);
  ctx.closePath();
  ctx.fill();
}

