'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { enableInput, monitorLatencyMs, useRecording } from '@/lib/audio/recording';
import { findVocalTrack, keyLabel, setupVocalTrack, VOCAL_STYLES, type VocalStyle } from '@/lib/audio/vocals';
import { useStudio } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import KeyPicker from './KeyPicker';
import RecordNowButton from './RecordNowButton';

/** One click vocal track with a style choice, plus how to sing into it. Part of the recording panel. */
export default function VocalSetup() {
  const [style, setStyle] = useState<VocalStyle>('pop');
  const [done, setDone] = useState<string | null>(null);
  const key = useStudio((s) => s.project.key ?? null);
  const hasVocal = useStudio((s) => !!findVocalTrack(s.project));
  const inputEnabled = useRecording((s) => s.inputEnabled);
  const monitoring = useRecording((s) => s.monitoring);
  const info = VOCAL_STYLES.find((s) => s.id === style)!;

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <span className="text-sm font-medium">Gesang</span>
      <div className="flex items-center gap-2">
        <Select value={style} onValueChange={(v) => setStyle(v as VocalStyle)}>
          <SelectTrigger size="sm" className="w-32 shrink-0 text-xs" aria-label="Autotune-Stil"><SelectValue /></SelectTrigger>
          <SelectContent>
            {VOCAL_STYLES.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant="outline"
          className="min-w-0 flex-1 gap-1.5 text-xs"
          onClick={() => {
            const r = setupVocalTrack({ style });
            setDone(`Eingerichtet: ${r.created.length ? r.created.join(', ') : 'Kette auf der vorhandenen Spur erneuert'}.`);
            if (!useRecording.getState().inputEnabled) void enableInput();
          }}
        >
          <Sparkles className="size-3.5" />
          {hasVocal ? 'Gesangsspur erneuern' : 'Gesangsspur einrichten'}
        </Button>
      </div>
      <KeyPicker label="Tonart des Songs" />
      <p className="text-2xs text-muted-foreground">
        {info.description} {key ? `Autotune zieht auf ${keyLabel(key)}.` : 'Ohne Tonart rastet Autotune auf jeden Halbton ein.'}
      </p>
      {done && <p className="text-2xs text-success">{done}</p>}
      {monitoring && inputEnabled && (
        <p className="text-2xs text-channel-solo">Mithören verzögert um etwa {monitorLatencyMs()} ms (Autotune allein 25 ms). Nur mit Kopfhörern, sonst koppelt es zurück.</p>
      )}
      <ul className="list-disc space-y-0.5 pl-4 text-2xs text-muted-foreground">
        <li>Kopfhörer aufsetzen, damit der Beat nicht mit aufs Mikro kommt.</li>
        <li>Etwa eine Handbreit Abstand zum Mikro, bei lauten Stellen etwas zurück.</li>
        <li>Pegel beim lautesten Singen im grünen bis gelben Bereich halten, nie rot.</li>
        <li>Nach dem Vorzähler einsingen. Jeder Durchgang wird ein eigener Take, der neueste spielt.</li>
      </ul>
      {hasVocal && <div className="-mx-2"><RecordNowButton /></div>}
    </div>
  );
}
