'use client';

import { memo, useRef, useState } from 'react';
import { ArrowUp, Cable, Check, Headphones, Mic, Palette, Pencil, Route, Sparkles, Split, Trash2, VolumeX } from 'lucide-react';
import { ChannelToggle } from '@/components/ui/channel-toggle';
import {
  ContextMenu, ContextMenuCheckboxItem, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuShortcut,
  ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { PanControl } from '@/components/ui/pan-control';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AudioConfigProvider } from '@/hooks/use-audio-config';
import { createMixerTrack, PALETTE } from '@/lib/model/defaults';
import { MASTER_ID, type MixerTrack } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';
import { AiMenu, type Point } from '../pianoroll/AiMenu';
import { mixerAiItems, trackLabel } from './ai';
import { kbd } from '../shell/shortcuts';
import { StripFader, StripMeter, ValueMenu } from './controls';
import { formatDb } from './frame';
import { useMixerUi } from './state';
import { Tip } from './Tip';

export const FADER_H = 150;

const { volume: DEFAULT_VOLUME, pan: DEFAULT_PAN } = createMixerTrack();

interface StripProps {
  track: MixerTrack;
  index: number;
  selected: boolean;
  /** The selected track, for the send button at the bottom. */
  source: MixerTrack | undefined;
  outputs: { id: string; label: string }[];
  extra?: React.ReactNode;
  faderHeight?: number;
}

const panText = (p: number) => (p === 0 ? 'Mitte' : `${Math.round(Math.abs(p) * 100)} % ${p < 0 ? 'links' : 'rechts'}`);

/** One armed track at a time keeps it obvious where a recording lands. */
function toggleArm(t: MixerTrack) {
  const a = useStudio.getState();
  a.batch('toggleArm', () => {
    for (const o of a.project.mixer.tracks) if (o.armed && o.id !== t.id) a.updateMixerTrack(o.id, { armed: false });
    a.updateMixerTrack(t.id, { armed: !t.armed });
  });
}

export const Strip = memo(function Strip({ track: t, index, selected, source, outputs, extra, faderHeight = FADER_H }: StripProps) {
  const a = useStudio.getState();
  const isMaster = t.id === MASTER_ID;
  const [editing, setEditing] = useState(false);
  const [aiMenu, setAiMenu] = useState<Point | null>(null);
  const menuAt = useRef<Point | null>(null);

  return (
    <AudioConfigProvider value={{ dimmed: t.mute }}>
      <div
        className={cn(
          'flex w-[84px] shrink-0 flex-col items-center gap-1 rounded-md border px-1 pt-1 pb-1',
          selected ? 'border-primary/70 bg-secondary' : 'border-border bg-card',
          isMaster && 'mr-2',
        )}
        onPointerDown={() => useMixerUi.getState().select(t.id)}
        data-strip={t.id}
      >
        <ContextMenu modal={false}>
          <ContextMenuTrigger asChild>
            <div
              className="flex w-full flex-col gap-1"
              onContextMenu={(e) => {
                useMixerUi.getState().select(t.id);
                menuAt.current = { x: e.clientX, y: e.clientY };
                if (e.altKey) { e.preventDefault(); setAiMenu({ x: e.clientX, y: e.clientY }); }
              }}
            >
              <div className="flex w-full items-center gap-1">
                <Tip label="Farbe wählen">
                  <label className="relative size-3 shrink-0 cursor-pointer rounded-full ring-1 ring-black/40" style={{ background: t.color }} aria-label="Farbe">
                    <input type="color" className="absolute inset-0 size-full cursor-pointer opacity-0" value={t.color} onChange={(e) => a.updateMixerTrack(t.id, { color: e.target.value })} />
                  </label>
                </Tip>
                <span className="font-mono text-2xs text-muted-foreground tabular-nums">{isMaster ? 'Master' : `Insert ${index}`}</span>
              </div>
              {editing ? (
                <input
                  autoFocus
                  className="h-6 w-full rounded-sm border border-ring bg-field px-1 text-xs outline-none"
                  defaultValue={t.name}
                  aria-label="Name der Spur"
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== t.name) a.updateMixerTrack(t.id, { name: v }); setEditing(false); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(false); }}
                />
              ) : (
                <div
                  className="h-6 w-full truncate rounded-sm px-1 text-center text-xs leading-6"
                  style={{ background: `linear-gradient(180deg, ${t.color}40, ${t.color}10)` }}
                  title={`${t.name}. Doppelklick benennt um, Rechtsklick öffnet das Menü`}
                  onDoubleClick={() => setEditing(true)}
                >
                  {t.name}
                </div>
              )}
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent className="min-w-56" onCloseAutoFocus={(e) => e.preventDefault()}>
            <ContextMenuLabel className="text-2xs text-muted-foreground">{trackLabel(t)}</ContextMenuLabel>
            {mixerAiItems(t).map((it) => (
              <ContextMenuItem key={it.label} className="h-7 text-xs" onSelect={() => it.run(menuAt.current)}>
                <Sparkles className="text-primary" />
                {it.shortcut ? 'Eigene Anweisung …' : it.label}
              </ContextMenuItem>
            ))}
            <ContextMenuSeparator />
            <ContextMenuCheckboxItem className="h-7 text-xs" checked={t.mute} onCheckedChange={(on) => a.updateMixerTrack(t.id, { mute: on })}>
              Stumm
              <ContextMenuShortcut className="text-2xs">{kbd('mx:mute')}</ContextMenuShortcut>
            </ContextMenuCheckboxItem>
            {!isMaster && (
              <ContextMenuCheckboxItem className="h-7 text-xs" checked={t.solo} onCheckedChange={(on) => a.updateMixerTrack(t.id, { solo: on })}>
                Solo
                <ContextMenuShortcut className="text-2xs">{kbd('mx:solo')}</ContextMenuShortcut>
              </ContextMenuCheckboxItem>
            )}
            <ContextMenuSeparator />
            <ContextMenuItem className="h-7 text-xs" onSelect={() => setEditing(true)}>
              <Pencil /> Umbenennen
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger className="h-7 text-xs"><Palette /> Farbe</ContextMenuSubTrigger>
              <ContextMenuSubContent className="grid grid-cols-5 gap-1 p-1.5">
                {PALETTE.map((c) => (
                  <ContextMenuItem
                    key={c}
                    aria-label={`Farbe ${c}`}
                    className="grid size-6 place-items-center p-0"
                    style={{ background: c }}
                    onSelect={() => a.updateMixerTrack(t.id, { color: c })}
                  >
                    {c === t.color && <Check className="size-3.5 text-black" />}
                  </ContextMenuItem>
                ))}
              </ContextMenuSubContent>
            </ContextMenuSub>
            {!isMaster && (
              <>
                <ContextMenuSub>
                  <ContextMenuSubTrigger className="h-7 text-xs"><Route /> Ausgang</ContextMenuSubTrigger>
                  <ContextMenuSubContent className="max-h-72 min-w-44">
                    {outputs.filter((o) => o.id !== t.id).map((o) => (
                      <ContextMenuItem key={o.id} className="h-7 text-xs" onSelect={() => a.updateMixerTrack(t.id, { output: o.id })}>
                        <Check className={o.id === t.output ? '' : 'invisible'} /> {o.label}
                      </ContextMenuItem>
                    ))}
                  </ContextMenuSubContent>
                </ContextMenuSub>
                <ContextMenuSub>
                  <ContextMenuSubTrigger className="h-7 text-xs"><Split /> Send zu</ContextMenuSubTrigger>
                  <ContextMenuSubContent className="max-h-72 min-w-44">
                    {outputs.filter((o) => o.id !== t.id && o.id !== t.output).map((o) => {
                      const has = t.sends.some((s) => s.targetId === o.id);
                      return (
                        <ContextMenuItem
                          key={o.id} className="h-7 text-xs"
                          onSelect={() => (has ? a.setSidechain(t.id, o.id, false) : a.setSend(t.id, o.id, 1))}
                        >
                          <Check className={has ? '' : 'invisible'} /> {o.label}
                        </ContextMenuItem>
                      );
                    })}
                  </ContextMenuSubContent>
                </ContextMenuSub>
                <ContextMenuSeparator />
                <ContextMenuItem variant="destructive" className="h-7 text-xs" onSelect={() => a.removeMixerTrack(t.id)}>
                  <Trash2 /> Spur löschen
                </ContextMenuItem>
              </>
            )}
          </ContextMenuContent>
        </ContextMenu>
        {aiMenu && <AiMenu x={aiMenu.x} y={aiMenu.y} header={trackLabel(t)} items={mixerAiItems(t)} onClose={() => setAiMenu(null)} />}

        <ValueMenu
          label={`${t.name} · Panorama`} className="w-full" automation={`mixer/${t.id}/pan`}
          items={[{ label: 'Auf Standard zurücksetzen', hint: 'Mitte', onSelect: () => a.updateMixerTrack(t.id, { pan: DEFAULT_PAN }) }]}
        >
          <Tip label={`Panorama ${panText(t.pan)}. Doppelklick: Mitte, Rechtsklick: Menü`}>
            <PanControl
              size="sm"
              value={t.pan}
              aria-label="Panorama"
              className="w-full px-0.5"
              onValueChange={(v) => a.updateMixerTrack(t.id, { pan: Math.abs(v) < 0.01 ? 0 : v })}
            />
          </Tip>
        </ValueMenu>
        <div className="font-mono text-2xs leading-none text-muted-foreground tabular-nums">{t.pan === 0 ? 'C' : `${t.pan < 0 ? 'L' : 'R'}${Math.round(Math.abs(t.pan) * 100)}`}</div>

        <ValueMenu
          label={`${t.name} · Lautstärke`} className="flex items-stretch gap-1" automation={`mixer/${t.id}/volume`}
          title="Lautstärke: ziehen, Doppelklick auf den Regler setzt 0 dB, Alt zieht fein, Rechtsklick: Menü"
          items={[
            { label: 'Auf Standard zurücksetzen', hint: `${formatDb(DEFAULT_VOLUME)} dB`, onSelect: () => a.updateMixerTrack(t.id, { volume: DEFAULT_VOLUME }) },
            { label: 'Auf 0 dB setzen', hint: '0 dB', onSelect: () => a.updateMixerTrack(t.id, { volume: 1 }) },
          ]}
        >
          <StripFader gain={t.volume} height={faderHeight} label={`Lautstärke ${t.name}`} onChange={(v) => a.updateMixerTrack(t.id, { volume: v })} />
          <StripMeter trackId={t.id} height={faderHeight} />
        </ValueMenu>
        <div className="w-full rounded-sm bg-field text-center font-mono text-2xs leading-5 text-foreground tabular-nums">{formatDb(t.volume)} dB</div>

        <div className="flex w-full justify-between">
          <Tip label={t.mute ? 'Stumm. Klick schaltet ein' : 'Stumm schalten'} kbd={kbd('mx:mute')}>
            <ChannelToggle
              size="sm" tone="mute" pressed={t.mute}
              aria-label={t.mute ? 'Spur einschalten' : 'Spur stummschalten'}
              className="w-6 data-pressed:border-transparent data-pressed:bg-destructive data-pressed:text-white"
              onPressedChange={(p) => a.updateMixerTrack(t.id, { mute: p })}
            >
              <VolumeX />
            </ChannelToggle>
          </Tip>
          <Tip label={isMaster ? 'Der Master hat kein Solo' : t.solo ? 'Solo an. Klick hebt auf' : 'Solo'} kbd={isMaster ? undefined : kbd('mx:solo')}>
            <span>
              <ChannelToggle
                size="sm" tone="solo" pressed={t.solo} disabled={isMaster}
                aria-label="Solo"
                className="w-6 data-pressed:border-transparent data-pressed:bg-channel-solo data-pressed:text-black"
                onPressedChange={(p) => a.updateMixerTrack(t.id, { solo: p })}
              >
                <Headphones />
              </ChannelToggle>
            </span>
          </Tip>
          <Tip label={t.armed ? 'Aufnahmebereit. Klick hebt auf' : 'Für die Aufnahme scharf schalten'}>
            <ChannelToggle
              size="sm" pressed={!!t.armed}
              aria-label="Aufnahmebereit"
              className="w-6 data-pressed:bg-destructive data-pressed:text-white"
              onPressedChange={() => toggleArm(t)}
            >
              <Mic />
            </ChannelToggle>
          </Tip>
        </div>

        {isMaster ? (
          <div className="h-6 w-full text-center text-2xs leading-6 text-muted-foreground">Ausgang</div>
        ) : (
          <Select value={t.output} onValueChange={(v) => a.updateMixerTrack(t.id, { output: v })}>
            <SelectTrigger size="sm" aria-label="Ausgang" className="h-6! w-full gap-0.5 px-1 text-2xs [&_svg]:size-3" onPointerDown={(e) => e.stopPropagation()}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {outputs.filter((o) => o.id !== t.id).map((o) => <SelectItem key={o.id} value={o.id} className="text-xs">{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {extra}
        <SendButton target={t} source={source} />
      </div>
    </AudioConfigProvider>
  );
});

/** FL-style route button: does the selected track feed this one? Click connects or disconnects, right-click: sidechain only. */
function SendButton({ target, source }: { target: MixerTrack; source: MixerTrack | undefined }) {
  if (!source || source.id === target.id || source.id === MASTER_ID) return <div className="h-5" />;
  const a = useStudio.getState();
  const send = source.sends.find((s) => s.targetId === target.id);
  const isOutput = source.output === target.id;
  let cls = 'text-muted-foreground/60 hover:text-foreground';
  let Icon = ArrowUp;
  let title = `${source.name} hierher senden. Rechtsklick: nur Sidechain`;
  if (isOutput) { cls = 'text-primary'; title = `Ausgang von ${source.name}`; }
  else if (send && send.amount === 0) { cls = 'text-chart-4'; Icon = Cable; title = `Sidechain von ${source.name}. Klick trennt`; }
  else if (send) { cls = 'text-success'; Icon = Split; title = `Send von ${source.name} (${Math.round(send.amount * 100)} %). Klick trennt`; }
  return (
    <Tip label={title}>
      <button
        type="button"
        aria-label={title}
        className={cn('grid h-5 w-full place-items-center rounded-sm hover:bg-muted', cls)}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          if (isOutput) return;
          if (send) a.setSidechain(source.id, target.id, false);
          else a.setSend(source.id, target.id, 1);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (isOutput) return;
          if (!send) a.setSidechain(source.id, target.id, true);
          else if (send.amount > 0) a.setSend(source.id, target.id, 0, true);
          else a.setSidechain(source.id, target.id, false);
        }}
      >
        <Icon className="size-3.5" />
      </button>
    </Tip>
  );
}
