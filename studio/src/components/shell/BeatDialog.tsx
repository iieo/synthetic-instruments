'use client';

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import BeatGenerator from '../beatgen/BeatGenerator';
import { useWindows } from './windows';

/** "Neuer Beat": the beat generator as dialog. Opened via `useWindows.getState().open('beatgen')`. */
export default function BeatDialog() {
  const open = useWindows((s) => s.dialogOpen);
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? useWindows.getState().open('beatgen') : useWindows.getState().close('beatgen'))}>
      <DialogContent className="flex max-h-[min(720px,90vh)] flex-col gap-3 overflow-hidden sm:max-w-[760px]">
        <DialogHeader>
          <DialogTitle>Neuer Beat</DialogTitle>
          <DialogDescription className="text-[13px]">
            Genre wählen, anhören und ins Projekt übernehmen. Der Generator braucht keine KI.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto">
          <BeatGenerator />
        </div>
      </DialogContent>
    </Dialog>
  );
}
