'use client';

import { CircleIcon, Loader2Icon, SquareIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { startRecording, stopRecording, useRecording } from '@/lib/audio/recording';
import { useTransport } from '@/lib/audio/Transport';

/**
 * The button the AI offers after prepare_recording. Only a click of the user opens the microphone
 * and starts the take; the AI never records on its own.
 */
export default function RecordNowButton() {
  const playing = useTransport((s) => s.playing || s.preparing);
  const armed = useTransport((s) => s.recording);
  const capturing = useRecording((s) => s.capturing);
  const opening = useRecording((s) => s.opening);
  const error = useRecording((s) => s.error);
  const [busy, setBusy] = useState(false);
  const running = playing && armed;

  return (
    <div className="flex flex-col gap-1 px-2 pb-2">
      {running ? (
        <Button size="sm" variant="secondary" className="gap-1.5" onClick={stopRecording}>
          <SquareIcon className="size-3 fill-current" />
          {capturing ? 'Aufnahme stoppen' : 'Vorzähler läuft, stoppen'}
        </Button>
      ) : (
        <Button
          size="sm"
          className="gap-1.5 bg-destructive text-white hover:bg-destructive/90"
          disabled={busy || opening}
          onClick={async () => {
            setBusy(true);
            try { await startRecording(); } finally { setBusy(false); }
          }}
        >
          {busy || opening ? <Loader2Icon className="size-3 animate-spin" /> : <CircleIcon className="size-3 fill-current" />}
          Aufnahme starten
        </Button>
      )}
      {error && !running && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
