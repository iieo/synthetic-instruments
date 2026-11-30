'use client';

import { useEffect, useMemo, useRef } from 'react';
import { getEngine } from '@/lib/audio/engine';
import type { FxDefinition } from '@/lib/audio/fx/types';
import type { FxSlot, Id } from '@/lib/model/types';
import { chartColor, themeColor, useFrame } from '../frame';
import { EQ_BAND_COUNT, eqResponse } from '../fxContract';
import { setParam } from '../ParamEditor';
import { useStudio } from '@/lib/store';

const F_MIN = 20, F_MAX = 20000, G_MAX = 18;
const H = 160;
const POINTS = 240;
// Types without gain (cuts, notch, bandpass) sit on the 0 dB line.
const HAS_GAIN = new Set([1, 2, 3]);

const xOfF = (f: number, w: number) => (Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN)) * w;
const fOfX = (x: number, w: number) => (w <= 0 ? F_MIN : F_MIN * Math.pow(F_MAX / F_MIN, Math.max(0, Math.min(1, x / w))));
const yOfG = (g: number) => H / 2 - (g / G_MAX) * (H / 2 - 6);
const gOfY = (y: number) => ((H / 2 - y) / (H / 2 - 6)) * G_MAX;

const FREQS = Float32Array.from({ length: POINTS }, (_, i) => F_MIN * Math.pow(F_MAX / F_MIN, i / (POINTS - 1)));

export default function EqView({ def, slot, trackId }: { def: FxDefinition; slot: FxSlot; trackId: Id }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number | null>(null);
  const spec = useMemo(() => new Map(def.params.map((p) => [p.id, p])), [def]);
  const p = slot.params;
  const sr = getEngine().ctx.sampleRate;

  const curve = useMemo(() => {
    try { return Array.from(eqResponse(p, FREQS, sr) as ArrayLike<number>); } catch { return null; }
  }, [p, sr]);

  const bands = Array.from({ length: EQ_BAND_COUNT }, (_, i) => i + 1)
    .filter((n) => (p[`b${n}On`] ?? 0) >= 0.5)
    .map((n) => ({ n, f: p[`b${n}Freq`] ?? 1000, g: HAS_GAIN.has(Math.round(p[`b${n}Type`] ?? 2)) ? (p[`b${n}Gain`] ?? 0) : 0, type: Math.round(p[`b${n}Type`] ?? 2) }));

  const clamp = (id: string, v: number) => {
    const s = spec.get(id);
    return s ? Math.max(s.min, Math.min(s.max, v)) : v;
  };
  const set = (id: string, v: number) => { if (spec.has(id)) setParam(trackId, slot.id, id, clamp(id, v)); };
  const setMany = (vals: Record<string, number>, label: string) => {
    const out: Record<string, number> = {};
    for (const [id, v] of Object.entries(vals)) if (spec.has(id)) out[id] = clamp(id, v);
    useStudio.getState().setFxParams(trackId, slot.id, out, label);
  };

  const spectrum = useRef<Float32Array<ArrayBuffer> | null>(null);
  useFrame(() => {
    const cv = canvas.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    const w = cv.clientWidth;
    if (w <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.round(w * dpr), ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const grid = themeColor('--border');
    g.fillStyle = themeColor('--background');
    g.fillRect(0, 0, w, H);

    // Grid
    g.strokeStyle = grid;
    g.lineWidth = 1;
    g.font = '11px ui-monospace, monospace';
    g.fillStyle = themeColor('--muted-foreground');
    for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
      const x = Math.round(xOfF(f, w)) + 0.5;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
      g.fillText(f >= 1000 ? `${f / 1000}k` : String(f), x + 2, H - 3);
    }
    for (const db of [-12, -6, 0, 6, 12]) {
      const y = Math.round(yOfG(db)) + 0.5;
      g.strokeStyle = grid;
      g.globalAlpha = db === 0 ? 1 : 0.5;
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      g.globalAlpha = 1;
      g.fillText(`${db > 0 ? '+' : ''}${db}`, 2, y - 2);
    }

    // Spectrum of the track (post fader), behind the curve.
    const an = getEngine().mixer.meter(trackId);
    if (an) {
      if (!spectrum.current || spectrum.current.length !== an.frequencyBinCount) spectrum.current = new Float32Array(an.frequencyBinCount);
      const s = spectrum.current;
      an.getFloatFrequencyData(s);
      g.beginPath();
      g.moveTo(0, H);
      const binHz = sr / 2 / s.length;
      for (let x = 0; x <= w; x += 2) {
        const f = fOfX(x, w);
        const db = s[Math.min(s.length - 1, Math.round(f / binHz))];
        // -100..-10 dBFS onto the lower part of the view
        const y = H - Math.max(0, Math.min(1, (db + 100) / 90)) * H * 0.85;
        g.lineTo(x, y);
      }
      g.lineTo(w, H);
      g.closePath();
      g.fillStyle = themeColor('--chart-2');
      g.globalAlpha = 0.14;
      g.fill();
      g.globalAlpha = 1;
    }

    if (curve) {
      g.beginPath();
      for (let i = 0; i < POINTS; i++) {
        const x = xOfF(FREQS[i], w);
        const y = yOfG(Math.max(-G_MAX - 6, Math.min(G_MAX + 6, curve[i])));
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      const c = themeColor('--chart-1');
      g.strokeStyle = c;
      g.lineWidth = 2;
      g.stroke();
      g.lineTo(w, yOfG(0)); g.lineTo(0, yOfG(0)); g.closePath();
      g.fillStyle = c;
      g.globalAlpha = 0.1;
      g.fill();
      g.globalAlpha = 1;
    }

    for (const b of bands) {
      const x = xOfF(b.f, w), y = yOfG(b.g);
      g.beginPath();
      g.arc(x, y, drag.current === b.n ? 7 : 5.5, 0, Math.PI * 2);
      g.fillStyle = chartColor(b.n - 1);
      g.fill();
      g.strokeStyle = themeColor('--background');
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = themeColor('--background');
      g.font = 'bold 9px ui-sans-serif, sans-serif';
      g.textAlign = 'center';
      g.fillText(String(b.n), x, y + 3);
      g.textAlign = 'start';
    }
  });

  const hit = (e: React.PointerEvent | React.WheelEvent | React.MouseEvent | WheelEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let best: number | null = null, bestD = 10;
    for (const b of bands) {
      const d = Math.hypot(xOfF(b.f, r.width) - x, yOfG(b.g) - y);
      if (d < bestD) { bestD = d; best = b.n; }
    }
    return { x, y, w: r.width, band: best };
  };

  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e: WheelEvent) => {
    const h = hit(e);
    if (h.band === null) return;
    e.preventDefault();
    const id = `b${h.band}Q`;
    const q = p[id] ?? 0.707;
    set(id, Math.round(q * (e.deltaY < 0 ? 1.12 : 1 / 1.12) * 1000) / 1000);
  };
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => wheelRef.current(e);
    cv.addEventListener('wheel', onWheel, { passive: false });
    return () => cv.removeEventListener('wheel', onWheel);
  }, []);

  const move = (n: number, x: number, y: number, w: number) => {
    const vals: Record<string, number> = { [`b${n}Freq`]: Math.round(fOfX(x, w) * 10) / 10 };
    if (HAS_GAIN.has(Math.round(p[`b${n}Type`] ?? 2))) vals[`b${n}Gain`] = Math.round(gOfY(y) * 10) / 10;
    setMany(vals, `drag${n}`);
  };

  return (
    <div>
      <canvas
        ref={canvas}
        className="block w-full cursor-crosshair touch-none rounded-md border"
        style={{ height: H }}
        title="Punkte ziehen: Frequenz und Pegel. Mausrad: Güte. Doppelklick: neues Band"
        onPointerDown={(e) => {
          const h = hit(e);
          if (h.band === null) return;
          drag.current = h.band;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current === null) return;
          const h = hit(e);
          move(drag.current, h.x, h.y, h.w);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onLostPointerCapture={() => { drag.current = null; }}
        onDoubleClick={(e) => {
          const h = hit(e);
          if (h.band !== null) return;
          const free = Array.from({ length: EQ_BAND_COUNT }, (_, i) => i + 1).find((n) => (p[`b${n}On`] ?? 0) < 0.5);
          if (!free) return;
          setMany({
            [`b${free}Type`]: 2,
            [`b${free}On`]: 1,
            [`b${free}Freq`]: Math.round(fOfX(h.x, h.w) * 10) / 10,
            [`b${free}Gain`]: Math.round(gOfY(h.y) * 10) / 10,
          }, `add${free}`);
        }}
      />
      {!curve && <div className="mt-1 text-xs text-muted-foreground">Kurve nicht verfügbar.</div>}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-muted-foreground">Bänder</span>
        {Array.from({ length: EQ_BAND_COUNT }, (_, i) => i + 1).map((n) => {
          const on = (p[`b${n}On`] ?? 0) >= 0.5;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              className={`h-6 w-6 rounded-md border font-mono text-2xs font-semibold ${on ? 'border-transparent text-background' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}
              style={on ? { background: chartColor(n - 1) } : undefined}
              title={`Band ${n} ${on ? 'aus' : 'an'}schalten`}
              onClick={() => set(`b${n}On`, on ? 0 : 1)}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}
