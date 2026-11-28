'use client';

import { Mic } from 'lucide-react';
import { toast } from 'sonner';
import { enableInput, prepareRecording, startRecording, useRecording } from '@/lib/audio/recording';
import { keyLabel, setupVocalTrack } from '@/lib/audio/vocals';
import { useStudio } from '@/lib/store';
import type { Command } from '../shell/commands';
import { useWindows } from '../shell/windows';

/**
 * "Gesang aufnehmen": vocal track (pop autotune, project key), microphone open, take prepared from
 * bar 1 with one bar count-in. Recording itself starts with the toast button, a click of the user.
 */
export function quickVocals() {
  const r = setupVocalTrack({ style: 'pop' });
  prepareRecording({ startTick: 0, loop: null, countIn: 1 });
  useWindows.getState().showMain('playlist');
  void enableInput();
  const key = useStudio.getState().project.key;
  toast.success('Gesangsspur ist bereit', {
    description: `Autotune Pop in ${keyLabel(key)}${r.created.length ? `, neu: ${r.created.join(', ')}` : ''}. Kopfhörer auf, eine Handbreit Abstand zum Mikro.`,
    duration: 15000,
    action: {
      label: 'Aufnahme starten',
      onClick: () => void startRecording().then((ok) => {
        if (!ok) toast.error('Aufnahme nicht gestartet', { description: useRecording.getState().error ?? undefined });
      }),
    },
  });
}

export const vocalCommand: Command = {
  id: 'vocals:record', label: 'Gesang aufnehmen', group: 'Wiedergabe', icon: Mic,
  keywords: 'singen stimme vocals mikrofon autotune gesangsspur einsingen', run: quickVocals,
};
