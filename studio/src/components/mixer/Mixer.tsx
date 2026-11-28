'use client';

import { useEffect, useRef, useState } from 'react';
import { FileAudio, Loader2, Plus, SlidersVertical, Wand2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { importAudioFile } from '@/lib/audio/recording';
import { MASTER_ID } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { AiMenuButton, isAiShortcut, useLastPointer } from '../pianoroll/AiMenu';
import { isTextInput, matches } from '../shell/shortcuts';
import RecordingBar from '../recording/RecordingBar';
import { mixerAiItems, trackLabel } from './ai';
import FxPanel from './FxPanel';
import { applyMastering, masteringStyles } from './fxContract';
import RoutingPanel from './RoutingPanel';
import { useMixerUi } from './state';
import { FADER_H, Strip } from './Strip';

/** Height of a strip without its fader: header, name, pan, toggles, value, output. */
const STRIP_CHROME = 205;
import { Tip } from './Tip';
import { TOOLBAR_ROW, onToolbarWheel } from '../pianoroll/Toolbar';

export default function Mixer() {
  const tracks = useStudio((s) => s.project.mixer.tracks);
  const selectedId = useMixerUi((s) => s.selectedTrackId);
  const selected = tracks.find((t) => t.id === selectedId) ?? tracks[0];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pointer = useLastPointer();
  const stripsRef = useRef<HTMLDivElement>(null);
  const [faderH, setFaderH] = useState(FADER_H);

  // Faders follow the height of the dock instead of being cut off in a short one.
  useEffect(() => {
    const el = stripsRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setFaderH(Math.round(Math.max(72, Math.min(240, e.contentRect.height - STRIP_CHROME)))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = e.target;
    if (e.defaultPrevented || isTextInput(t) || (t instanceof HTMLElement && (t.tagName === 'SELECT' || t.getAttribute('role') === 'combobox'))) return;
    if (isAiShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      mixerAiItems(selected)[0].run(pointer.last.current);
      return;
    }
    // Keys from portaled menus bubble through React but are not inside the mixer's DOM.
    if (!(t instanceof Node) || !e.currentTarget.contains(t)) return;
    const a = useStudio.getState();
    if (matches(e, 'mx:select') && t === e.currentTarget) {
      e.preventDefault();
      const i = tracks.indexOf(selected);
      const next = tracks[Math.max(0, Math.min(tracks.length - 1, i + (e.key === 'ArrowLeft' ? -1 : 1)))];
      if (next) useMixerUi.getState().select(next.id);
    } else if (matches(e, 'mx:mute')) {
      e.preventDefault();
      a.updateMixerTrack(selected.id, { mute: !selected.mute });
    } else if (matches(e, 'mx:solo') && selected.id !== MASTER_ID) {
      e.preventDefault();
      a.updateMixerTrack(selected.id, { solo: !selected.solo });
    }
  };

  const outputs = tracks.map((t, i) => ({ id: t.id, label: t.id === MASTER_ID ? 'Master' : `${i} ${t.name}` }));

  const addTrack = () => {
    const id = useStudio.getState().addMixerTrack();
    useMixerUi.getState().select(id);
  };

  const importAudio = async () => {
    setBusy(true);
    setError(null);
    try { await importAudioFile(selected.id); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  return (
    <div
      data-editor="mixer" className="@container flex h-full flex-col bg-background outline-none" tabIndex={0} onKeyDown={onKeyDown}
      onPointerMove={pointer.onPointerMove} onPointerLeave={pointer.onPointerLeave}
    >
      <div className={`${TOOLBAR_ROW} h-9 border-b px-2`} onWheel={onToolbarWheel}>
        <RecordingBar />
        <div className="flex-1" />
        {error && (
          <span className="flex min-w-0 items-center gap-1 text-xs text-destructive">
            <span className="max-w-56 truncate" title={error}>{error}</span>
            <Button variant="ghost" size="icon-xs" aria-label="Meldung schließen" onClick={() => setError(null)}><X /></Button>
          </span>
        )}
        <DropdownMenu modal={false}>
          <Tip label="Spur hinzufügen oder Audio importieren">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-1 text-xs" aria-label="Hinzufügen">
                {busy ? <Loader2 className="animate-spin" /> : <Plus />}
                <span className="@max-[560px]:hidden">Hinzufügen</span>
              </Button>
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent align="end" className="min-w-56" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuItem className="h-7 text-xs" onSelect={addTrack}><SlidersVertical /> Insert-Spur</DropdownMenuItem>
            <DropdownMenuItem className="h-7 text-xs" disabled={busy} onSelect={() => void importAudio()}>
              <FileAudio />
              <span className="flex min-w-0 flex-col">
                <span>Audio importieren …</span>
                <span className="truncate text-2xs text-muted-foreground">in die Playlist, spielt über {selected.name}</span>
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex min-h-0 flex-1">
        <div ref={stripsRef} className="flex min-w-0 flex-1 items-start gap-1 overflow-auto p-2">
          {tracks.map((t, i) => (
            <Strip
              key={t.id}
              track={t}
              index={i}
              selected={t.id === selected.id}
              source={selected}
              outputs={outputs}
              extra={t.id === MASTER_ID ? <MasteringButton /> : undefined}
              faderHeight={faderH}
            />
          ))}
        </div>

        <aside className="flex w-[340px] shrink-0 @max-[860px]:w-[max(250px,45%)] flex-col gap-3 overflow-y-auto border-l bg-card p-2">
          <div className="flex h-7 items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: selected.color }} />
            <span className="min-w-0 truncate text-sm font-medium">{selected.name}</span>
            <span className="ml-auto shrink-0 font-mono text-2xs text-muted-foreground">{selected.id === MASTER_ID ? 'Master' : `Insert ${tracks.indexOf(selected)}`}</span>
            <AiMenuButton
              className="h-7"
              items={() => mixerAiItems(selected)}
              header={() => trackLabel(selected)}
              title={selected.id === MASTER_ID ? 'Mix-Check oder Mastern lassen' : 'Die KI auf diese Spur ansetzen'}
            />
          </div>
          <RoutingPanel track={selected} tracks={tracks} />
          <FxPanel track={selected} />
        </aside>
      </div>
    </div>
  );
}

function MasteringButton() {
  const styles = masteringStyles();
  if (!styles.length) return null;
  return (
    <DropdownMenu modal={false}>
      <Tip label="Mastering-Kette auf den Master legen. Rückgängig mit Strg+Z">
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="xs" className="h-6 w-full gap-1 px-1 text-2xs" onPointerDown={(e) => e.stopPropagation()}>
            <Wand2 className="size-3" /> Mastering
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="start" className="min-w-44" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuLabel className="text-2xs text-muted-foreground">Mastering-Stil</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {styles.map((s) => (
          <DropdownMenuItem
            key={s.id}
            className="h-7 text-xs"
            onSelect={() => {
              const ids = applyMastering(s.id, MASTER_ID);
              useMixerUi.getState().select(MASTER_ID);
              if (ids[0]) useMixerUi.getState().openSlot(ids[0]);
            }}
          >
            {s.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
