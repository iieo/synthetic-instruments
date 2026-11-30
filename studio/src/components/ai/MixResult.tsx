'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface Band { name: string; db: number; deviation: number | null }

export interface MixSection {
  title: string;
  seconds: string | null;
  peak: string | null;
  truePeak: string | null;
  crest: string | null;
  clipped: number;
  lufs: string | null;
  lufsMax: string | null;
  /** "Mono" or the correlation, e.g. "0,82". */
  stereo: string | null;
  width: string | null;
  bands: Band[];
  verdict: string | null;
}

const num = (s: string) => (s === '+inf' ? Infinity : s === '-inf' ? -Infinity : Number(s.replace(',', '.')));

/**
 * Reads the text analyze_mix returns (formatAnalysis in lib/ai/analysis.ts). Lines that do not
 * belong to a section (warnings) end up as their own section with only a verdict.
 * Returns null when nothing in it looks like a measurement, so the caller can show the raw text.
 */
export function parseMixResult(text: string): MixSection[] | null {
  const out: MixSection[] = [];
  for (const chunk of text.split(/\n\s*\n/)) {
    const lines = chunk.split('\n');
    const head = lines[0].match(/^(.*) \(([-+\d,inf]+) s\)$/);
    if (!head) {
      if (chunk.trim()) out.push({ title: '', seconds: null, peak: null, truePeak: null, crest: null, clipped: 0, lufs: null, lufsMax: null, stereo: null, width: null, bands: [], verdict: chunk.trim() });
      continue;
    }
    const s: MixSection = { title: head[1], seconds: head[2], peak: null, truePeak: null, crest: null, clipped: 0, lufs: null, lufsMax: null, stereo: null, width: null, bands: [], verdict: null };
    for (const raw of lines.slice(1)) {
      const l = raw.trim();
      let m: RegExpMatchArray | null;
      if ((m = l.match(/^Peak (\S+) dBFS, True Peak (\S+) dBTP, RMS (\S+) dBFS, Crest (\S+) dB, Clipping (\d+) Samples$/))) {
        s.peak = m[1]; s.truePeak = m[2]; s.crest = m[4]; s.clipped = Number(m[5]);
      } else if ((m = l.match(/^Lautheit integriert (\S+) LUFS, lauteste 3 s (\S+) LUFS$/))) {
        s.lufs = m[1]; s.lufsMax = m[2];
      } else if (l === 'Mono') {
        s.stereo = 'Mono';
      } else if ((m = l.match(/^Stereo: Korrelation (\S+), Breite (\d+) % Seitenanteil$/))) {
        s.stereo = m[1]; s.width = m[2];
      } else if ((m = l.match(/^Spektrum \([^)]*\): (.*)$/))) {
        for (const part of m[1].split(', ')) {
          const b = part.match(/^(.+?) (\S+) dB(?: \(([-+]?[\d,]+|[-+]inf)\))?$/);
          if (b) s.bands.push({ name: b[1], db: num(b[2]), deviation: b[3] ? num(b[3]) : null });
        }
      } else if ((m = l.match(/^Bewertung: (.*)$/))) {
        s.verdict = m[1];
      }
    }
    out.push(s);
  }
  return out.some((s) => s.lufs !== null || s.bands.length) ? out : null;
}

function Kpi({ label, value, unit, warn }: { label: string; value: string | null; unit: string; warn?: boolean }) {
  return (
    <div className="min-w-0 rounded-md bg-field px-1.5 py-1">
      <div className="truncate text-xs text-muted-foreground">{label}</div>
      <div className={cn('truncate font-mono text-xs tabular-nums', warn ? 'text-destructive' : 'text-foreground')}>
        {value ?? '?'} <span className="text-xs text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}

const FLOOR = -40;

function BandRow({ band }: { band: Band }) {
  const pct = Number.isFinite(band.db) ? Math.max(0, Math.min(1, (band.db - FLOOR) / -FLOOR)) * 100 : 0;
  const dev = band.deviation;
  const tone = dev === null ? 'bg-muted-foreground/60' : dev > 6 ? 'bg-primary' : dev >= 4 ? 'bg-primary/60' : dev < -6 ? 'bg-info' : dev <= -4 ? 'bg-info/60' : 'bg-success/80';
  return (
    <div className="grid grid-cols-[4.5rem_1fr_3rem_2.5rem] items-center gap-1.5 text-xs">
      <span className="truncate text-muted-foreground">{band.name}</span>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', tone)} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-right font-mono text-xs tabular-nums">{Number.isFinite(band.db) ? band.db.toFixed(1).replace('.', ',') : '-inf'}</span>
      <span className={cn('text-right font-mono text-xs tabular-nums', dev !== null && Math.abs(dev) >= 4 ? 'text-foreground' : 'text-muted-foreground')}>
        {dev === null || !Number.isFinite(dev) ? '' : `${dev >= 0 ? '+' : ''}${Math.round(dev)}`}
      </span>
    </div>
  );
}

/** analyze_mix results as measurement cards instead of text. */
export default function MixResult({ sections }: { sections: MixSection[] }) {
  return (
    <div className="@container space-y-3">
      {sections.map((s, i) => (
        <div key={i} className="space-y-1.5">
          {s.title && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span>
              {s.seconds && <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{s.seconds} s</span>}
              {s.clipped > 0 && <Badge variant="destructive" className="h-5 px-1.5 text-xs">Clipping</Badge>}
            </div>
          )}
          {s.lufs !== null && (
            <div className="grid grid-cols-2 gap-1 @[26rem]:grid-cols-4">
              <Kpi label="Lautheit" value={s.lufs} unit="LUFS" />
              <Kpi label="True Peak" value={s.truePeak} unit="dBTP" warn={s.truePeak !== null && num(s.truePeak) > -1} />
              <Kpi label="Crest" value={s.crest} unit="dB" />
              <Kpi label="Stereo" value={s.stereo === 'Mono' ? 'Mono' : s.stereo} unit={s.stereo && s.stereo !== 'Mono' ? `Korr. · ${s.width ?? '?'} %` : ''} />
            </div>
          )}
          {s.bands.length > 0 && (
            <div className="space-y-0.5">
              {s.bands.map((b) => <BandRow key={b.name} band={b} />)}
            </div>
          )}
          {s.verdict && <p className="text-xs leading-relaxed text-muted-foreground">{s.verdict}</p>}
        </div>
      ))}
    </div>
  );
}
