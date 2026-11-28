'use client';

import { CheckIcon, CopyIcon, Dices } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { MAX_SEED, SEED_MODES, SURPRISES, useCreativeSettings, type SeedMode } from '@/lib/ai/creative';
import type { Surprise } from '@/lib/music/seed';

/** "Kreativität" in the AI settings: seed mode, fixed seed and surprise level. */
export default function CreativeSettings() {
  const { seedMode, fixedSeed, surprise, setSeedMode, setFixedSeed, rollFixedSeed, setSurprise } = useCreativeSettings();
  const [draft, setDraft] = useState(String(fixedSeed));
  const [copied, setCopied] = useState(false);
  useEffect(() => setDraft(String(fixedSeed)), [fixedSeed]);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  const commitDraft = () => {
    const n = Number(draft);
    if (Number.isFinite(n) && n > 0) setFixedSeed(n);
    else setDraft(String(fixedSeed));
  };
  const copy = () => { void navigator.clipboard?.writeText(String(fixedSeed)).then(() => setCopied(true), () => {}); };
  const modeHint = SEED_MODES.find((m) => m.id === seedMode)?.hint;
  const surpriseHint = SURPRISES.find((s) => s.id === surprise)?.hint;

  return (
    <section className="space-y-1.5">
      <Label className="text-xs">Kreativität</Label>
      <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={seedMode} onValueChange={(v) => { if (v) setSeedMode(v as SeedMode); }}>
        {SEED_MODES.map((m) => <ToggleGroupItem key={m.id} value={m.id} className="px-3 text-xs">{m.label}</ToggleGroupItem>)}
      </ToggleGroup>
      {modeHint && <p className="text-xs text-muted-foreground">{modeHint[0].toUpperCase() + modeHint.slice(1)}.</p>}
      {seedMode === 'fixed' && (
        <div className="flex items-center gap-1.5">
          <Input
            aria-label="Seed"
            inputMode="numeric"
            className="h-7 w-32 bg-field font-mono text-xs md:text-xs"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, String(MAX_SEED).length))}
            onBlur={commitDraft}
            onKeyDown={(e) => { if (e.key === 'Enter') commitDraft(); }}
          />
          <Button size="icon-sm" variant="outline" title="Neuen Seed würfeln" aria-label="Neuen Seed würfeln" onClick={() => rollFixedSeed()}>
            <Dices />
          </Button>
          <Button size="icon-sm" variant="outline" title="Seed kopieren" aria-label="Seed kopieren" onClick={copy}>
            {copied ? <CheckIcon /> : <CopyIcon />}
          </Button>
        </div>
      )}
      {seedMode !== 'off' && (
        <>
          <p className="pt-1 text-xs text-muted-foreground">Überraschung</p>
          <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={surprise} onValueChange={(v) => { if (v) setSurprise(v as Surprise); }}>
            {SURPRISES.map((s) => <ToggleGroupItem key={s.id} value={s.id} className="px-3 text-xs">{s.label}</ToggleGroupItem>)}
          </ToggleGroup>
          {surpriseHint && <p className="text-xs text-muted-foreground">{surpriseHint[0].toUpperCase() + surpriseHint.slice(1)}.</p>}
        </>
      )}
    </section>
  );
}
