'use client';

import { useEffect, useState } from 'react';
import { punchStartTick, setPreroll, setPunch, useRecording } from '@/lib/audio/recording';
import { useTransport } from '@/lib/audio/Transport';
import { sectionBars } from '@/lib/audio/vocals';
import { ticksPerBar } from '@/lib/model/time';
import { useStudio } from '@/lib/store';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

/** "Nur einen Bereich aufnehmen": punch range in bars, a part from the lyrics, and the preroll. */
export default function PunchRange() {
  const punch = useRecording((s) => s.punch);
  const preroll = useRecording((s) => s.preroll);
  const capturing = useRecording((s) => s.capturing);
  const timeSig = useStudio((s) => s.project.timeSig);
  const parts = useStudio((s) => s.project.lyrics);
  const bar = ticksPerBar(timeSig);
  const sections = sectionBars(parts);
  const from = punch ? Math.round(punch[0] / bar) + 1 : 1;
  const to = punch ? Math.round(punch[1] / bar) + 1 : 5;
  const [draft, setDraft] = useState({ from: String(from), to: String(to) });
  useEffect(() => setDraft({ from: String(from), to: String(to) }), [from, to]);

  const apply = (f: number, t: number) => {
    if (!(f >= 1 && t > f)) { setDraft({ from: String(from), to: String(to) }); return; }
    setPunch([(f - 1) * bar, (t - 1) * bar]);
  };

  const enable = (on: boolean) => {
    if (!on) { setPunch(null); return; }
    const { loop, position, mode } = useTransport.getState();
    if (loop && loop[1] > loop[0]) { setPunch(loop); return; }
    const start = mode === 'song' && Number.isFinite(position) ? Math.floor(position / bar) * bar : 0;
    setPunch([start, start + 4 * bar]);
  };

  const part = sections.find((s) => punch && (s.from - 1) * bar === punch[0] && (s.to - 1) * bar === punch[1]);
  const startBar = punch ? Math.round(punchStartTick(punch, preroll) / bar) + 1 : 1;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="rec-punch" className="flex flex-col items-start gap-0.5 text-xs">
          <span>Nur einen Bereich aufnehmen</span>
          <span className="text-2xs font-normal text-muted-foreground">Punch-In und Punch-Out, der Rest bleibt unberührt.</span>
        </Label>
        <Switch id="rec-punch" checked={!!punch} disabled={capturing} onCheckedChange={enable} />
      </div>
      {punch && (
        <>
          {sections.length > 0 && (
            <Select value={part?.name ?? ''} onValueChange={(name) => { const s = sections.find((x) => x.name === name); if (s) apply(s.from, s.to); }}>
              <SelectTrigger size="sm" className="w-full text-xs" aria-label="Teil aus dem Songtext"><SelectValue placeholder="Teil aus dem Songtext wählen" /></SelectTrigger>
              <SelectContent>
                {sections.map((s) => <SelectItem key={`${s.name}-${s.from}`} value={s.name} className="text-xs">{s.name} (Takt {s.from} bis {s.to})</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Takt</span>
            <Input
              className="h-7 w-14 font-mono text-xs" type="number" min={1} aria-label="Bereich ab Takt" disabled={capturing}
              value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })}
              onBlur={() => apply(Number(draft.from), Number(draft.to))} onKeyDown={(e) => { if (e.key === 'Enter') apply(Number(draft.from), Number(draft.to)); }}
            />
            <span className="text-muted-foreground">bis</span>
            <Input
              className="h-7 w-14 font-mono text-xs" type="number" min={2} aria-label="Bereich bis Takt" disabled={capturing}
              value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })}
              onBlur={() => apply(Number(draft.from), Number(draft.to))} onKeyDown={(e) => { if (e.key === 'Enter') apply(Number(draft.from), Number(draft.to)); }}
            />
            <Select value={String(preroll)} onValueChange={(v) => setPreroll(Number(v))}>
              <SelectTrigger size="sm" className="ml-auto w-28 text-xs" aria-label="Vorlauf"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0" className="text-xs">Kein Vorlauf</SelectItem>
                <SelectItem value="1" className="text-xs">1 Takt Vorlauf</SelectItem>
                <SelectItem value="2" className="text-xs">2 Takte Vorlauf</SelectItem>
                <SelectItem value="4" className="text-xs">4 Takte Vorlauf</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-2xs text-muted-foreground">
            „Aufnahme starten“ spielt ab Takt {startBar} und nimmt nur Takt {from} bis {to} auf. Ältere Takes dort werden stumm. Mit Aufnahme und Abspielen in der Transportleiste gilt der Bereich ebenso.
          </p>
        </>
      )}
    </div>
  );
}
