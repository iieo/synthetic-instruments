'use client';

import { ArrowRight, Cable, Plus, Split, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MASTER_ID, type MixerTrack } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { CommandPicker } from './CommandPicker';
import { MiniKnob } from './controls';
import { formatDb } from './frame';
import { Tip } from './Tip';

/** Post-fader sends of the selected track, plus the tracks that send into it. */
export default function RoutingPanel({ track, tracks }: { track: MixerTrack; tracks: MixerTrack[] }) {
  const a = useStudio.getState();
  const isMaster = track.id === MASTER_ID;
  const nameOf = (id: string) => tracks.find((t) => t.id === id)?.name ?? id;
  const targets = tracks.filter((t) => t.id !== track.id && !track.sends.some((s) => s.targetId === t.id));
  const incoming = tracks.filter((t) => t.sends.some((s) => s.targetId === track.id));
  const dot = (c: string) => <span className="size-2 shrink-0 rounded-full" style={{ background: c }} />;

  const addButton = (
    <Button variant="ghost" size="sm" className="ml-auto h-6 gap-1 px-1.5 text-xs" disabled={!targets.length} aria-label="Send hinzufügen">
      <Plus /> Send
    </Button>
  );

  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <h3 className="text-xs font-medium text-muted-foreground">Sends</h3>
        <span className="text-2xs text-muted-foreground">nach dem Fader</span>
        {!isMaster && (
          <CommandPicker
            trigger={addButton}
            placeholder="Ziel suchen …"
            empty="Kein Ziel gefunden."
            onPick={(v) => {
              const [kind, id] = v.split(':');
              if (kind === 'sc') a.setSidechain(track.id, id, true);
              else a.setSend(track.id, id, 1);
            }}
            groups={[
              { heading: 'Send (hörbar)', items: targets.map((t) => ({ value: `send:${t.id}`, label: t.name, icon: dot(t.color) })) },
              {
                heading: 'Nur Sidechain',
                items: targets.filter((t) => t.id !== MASTER_ID).map((t) => ({ value: `sc:${t.id}`, label: t.name, icon: <Cable className="text-muted-foreground" /> })),
              },
            ]}
          />
        )}
      </div>
      {isMaster ? (
        <div className="text-xs text-muted-foreground">Die Master-Spur sendet nirgendwohin.</div>
      ) : (
        <>
          {track.sends.length === 0 && <div className="text-xs text-muted-foreground">Keine Sends. Ausgang: {nameOf(track.output)}.</div>}
          {track.sends.map((s) => {
            const sc = s.amount === 0;
            return (
              <div key={s.targetId} className="flex h-8 items-center gap-1.5 rounded-md border bg-card px-1.5 text-xs">
                {sc ? <Cable className="size-3.5 text-muted-foreground" /> : <Split className="size-3.5 text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate">{nameOf(s.targetId)}</span>
                {sc && (
                  <Tip label="Pegel 0: nicht hörbar, speist nur Sidechain-Eingänge">
                    <Badge variant="outline" className="text-2xs">Sidechain</Badge>
                  </Tip>
                )}
                <Tip label={`Pegel ${formatDb(s.amount)} dB. Auf 0 bleibt die Verbindung als Sidechain`}>
                  <span>
                    <MiniKnob
                      min={0} max={1} value={s.amount} defaultValue={1} size={20} label={`Send zu ${nameOf(s.targetId)}`}
                      onChange={(v) => a.setSend(track.id, s.targetId, v < 0.005 ? 0 : v, true)}
                    />
                  </span>
                </Tip>
                <span className="w-10 text-right font-mono text-2xs text-muted-foreground tabular-nums">{sc ? 'SC' : formatDb(s.amount)}</span>
                <Tip label="Send entfernen">
                  <Button variant="ghost" size="icon-xs" aria-label="Send entfernen" onClick={() => a.setSidechain(track.id, s.targetId, false)}><X /></Button>
                </Tip>
              </div>
            );
          })}
        </>
      )}
      {incoming.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <ArrowRight className="size-3" /> Empfängt von: {incoming.map((t) => {
            const s = t.sends.find((x) => x.targetId === track.id)!;
            return `${t.name}${s.amount === 0 ? ' (Sidechain)' : ''}`;
          }).join(', ')}
        </div>
      )}
    </section>
  );
}
