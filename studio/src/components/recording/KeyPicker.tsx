'use client';

import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { KEY_NAMES, KEY_SCALE_NAMES } from '@/lib/audio/keys';
import { KEY_SCALES, type KeyScale } from '@/lib/model/types';
import { useStudio } from '@/lib/store';

const NONE = 'none';

/** Key of the project (root and scale), used by autotune. */
export default function KeyPicker({ label = 'Tonart' }: { label?: string }) {
  const key = useStudio((s) => s.project.key ?? null);
  const set = (root: number, scale: KeyScale) => useStudio.getState().setProjectKey({ root, scale });
  return (
    <div className="flex items-center justify-between gap-2">
      <Label className="text-xs">{label}</Label>
      <div className="flex gap-1">
        <Select
          value={key ? String(key.root) : NONE}
          onValueChange={(v) => (v === NONE ? useStudio.getState().setProjectKey(null) : set(Number(v), key?.scale ?? 'minor'))}
        >
          <SelectTrigger size="sm" className="w-16 text-xs" aria-label="Grundton"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE} className="text-xs">keine</SelectItem>
            {KEY_NAMES.map((n, i) => <SelectItem key={n} value={String(i)} className="text-xs">{n}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={key?.scale ?? 'minor'} disabled={!key} onValueChange={(v) => key && set(key.root, v as KeyScale)}>
          <SelectTrigger size="sm" className="w-28 text-xs" aria-label="Skala"><SelectValue /></SelectTrigger>
          <SelectContent>
            {KEY_SCALES.map((s) => <SelectItem key={s} value={s} className="text-xs">{KEY_SCALE_NAMES[s]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
