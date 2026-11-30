'use client';

import { useRef } from 'react';
import { getEngine } from '@/lib/audio/engine';
import type { FxSlot, Id } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { themeColor, useFrame } from '../frame';

const GR_MAX = 24;

/** Gain reduction meter (compressor, limiter), transfer curve for the compressor, sidechain hint. */
export default function DynamicsView({ slot, trackId, curve }: { slot: FxSlot; trackId: Id; curve: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const graph = useRef<HTMLCanvasElement>(null);
  const shown = useRef(NaN);
  const tracks = useStudio((s) => s.project.mixer.tracks);
  const sources = tracks.filter((t) => t.sends.some((x) => x.targetId === trackId));
  const drawnParams = useRef<FxSlot['params'] | null>(null);

  useFrame(() => {
    const raw = getEngine().mixer.fxInstance(trackId, slot.id)?.probe?.().reduction;
    const r = Number.isFinite(raw) ? Math.min(0, raw!) : 0;
    if (Math.abs(r - shown.current) < 0.05 && drawnParams.current === slot.params) return;
    shown.current = r;
    drawnParams.current = slot.params;
    if (bar.current) bar.current.style.width = `${Math.min(1, -r / GR_MAX) * 100}%`;
    if (label.current) label.current.textContent = `${r.toFixed(1)} dB`;
    drawCurve(r);
  });

  const drawCurve = (reduction: number) => {
    const cv = graph.current;
    const g = cv?.getContext('2d');
    if (!cv || !g || !curve) return;
    const S = 110, dpr = window.devicePixelRatio || 1;
    const px = Math.round(S * dpr);
    if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = themeColor('--background');
    g.fillRect(0, 0, S, S);
    const lo = -60;
    const pos = (db: number) => (1 - (db - lo) / -lo) * S;
    g.strokeStyle = themeColor('--border');
    g.globalAlpha = 0.5;
    for (const d of [-48, -36, -24, -12]) {
      const v = Math.round(pos(d)) + 0.5;
      g.beginPath(); g.moveTo(0, v); g.lineTo(S, v); g.moveTo(S - v, 0); g.lineTo(S - v, S); g.stroke();
    }
    g.globalAlpha = 1;
    g.beginPath(); g.moveTo(0, S); g.lineTo(S, 0); g.stroke();
    const th = slot.params.threshold ?? -18;
    const ratio = Math.max(1, slot.params.ratio ?? 4);
    const knee = Math.max(0, slot.params.knee ?? 0);
    const out = (x: number) => {
      const over = x - th;
      if (knee > 0 && Math.abs(over) <= knee / 2) return x + ((1 / ratio - 1) * (over + knee / 2) ** 2) / (2 * knee);
      return over > 0 ? th + over / ratio : x;
    };
    g.strokeStyle = themeColor('--chart-1');
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= S; i++) {
      const x = lo + (i / S) * -lo;
      const y = pos(out(x));
      if (i) g.lineTo(i, y); else g.moveTo(i, y);
    }
    g.stroke();
    g.lineWidth = 1;
    if (reduction < -0.05) {
      g.fillStyle = themeColor('--chart-5');
      g.fillRect(S - 4, 0, 4, (-reduction / -lo) * S);
    }
  };

  return (
    <div className="flex gap-2">
      {curve && <canvas ref={graph} className="h-[110px] w-[110px] shrink-0 rounded-md border" title="Kennlinie: Eingang (x) gegen Ausgang (y) in dB" />}
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Pegelreduktion</span>
          <span ref={label} className="font-mono text-2xs text-foreground tabular-nums">0.0 dB</span>
        </div>
        <div className="relative h-2.5 overflow-hidden rounded-sm bg-secondary">
          <div ref={bar} className="absolute top-0 right-0 h-full bg-chart-5" style={{ width: 0 }} />
        </div>
        <div className="flex justify-between font-mono text-2xs text-muted-foreground tabular-nums"><span>-{GR_MAX}</span><span>-12</span><span>0</span></div>
        <div className={sources.length ? 'text-chart-4' : 'text-muted-foreground'}>
          {sources.length
            ? `Sidechain-Quellen: ${sources.map((t) => t.name).join(', ')}`
            : 'Keine Sidechain-Quelle. Wähle die Quellspur und füge unter Sends „Nur Sidechain“ zu dieser Spur hinzu.'}
        </div>
      </div>
    </div>
  );
}
