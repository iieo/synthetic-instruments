'use client';

import { Drum, Keyboard, Library, Settings, type LucideIcon } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { openAiSettings } from '../ai/panelState';
import { useBrowserUi } from '../browser/state';
import { openNewBeat, openShortcuts, toggleMixerDock } from './commands';
import IconButton from './IconButton';
import { panelById } from './panels';
import { kbd } from './shortcuts';
import { useWindows, type MainTab } from './windows';

/** Left icon rail: instrument browser, the editors and settings. */
export default function Rail() {
  const browserOpen = useBrowserUi((s) => !s.collapsed);
  const mainTab = useWindows((s) => s.mainTab);
  const mixerShown = useWindows((s) => !!s.windows.mixer?.open);
  const pianoShown = useWindows((s) => !!s.windows.pianoRoll?.open);
  const dialogOpen = useWindows((s) => s.dialogOpen);

  const editor = (id: MainTab) => {
    const p = panelById(id)!;
    const active = id === 'pianoRoll' ? pianoShown : mainTab === id;
    return <RailButton key={id} icon={p.icon} label={p.title} kbd={kbd(`view:${id}`)} active={active} onClick={() => useWindows.getState().showMain(id)} />;
  };
  const mixer = panelById('mixer')!;

  return (
    <nav aria-label="Navigation" className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-sidebar-border bg-sidebar py-2">
      <RailButton icon={Library} label={browserOpen ? 'Instrumente ausblenden' : 'Instrumente'} active={browserOpen} onClick={() => useBrowserUi.getState().toggle()} />
      <Separator className="my-1 w-6" />
      {editor('playlist')}
      {editor('channelRack')}
      {editor('pianoRoll')}
      {editor('lyrics')}
      <RailButton icon={mixer.icon} label="Mixer" kbd={kbd('view:mixer')} active={mixerShown} onClick={toggleMixerDock} />
      <RailButton icon={Drum} label="Neuer Beat" active={dialogOpen} onClick={openNewBeat} />
      <div className="flex-1" />
      <RailButton icon={Keyboard} label="Tastenkürzel" kbd={kbd('help:shortcuts')} onClick={openShortcuts} />
      <RailButton icon={Settings} label="Einstellungen" onClick={openAiSettings} />
    </nav>
  );
}

function RailButton({ icon: Icon, label, kbd, active, onClick }: { icon: LucideIcon; label: string; kbd?: string; active?: boolean; onClick: () => void }) {
  return (
    <IconButton
      label={label}
      kbd={kbd}
      side="right"
      size="icon"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'relative text-muted-foreground hover:text-foreground',
        active && 'bg-sidebar-accent text-sidebar-primary hover:text-sidebar-primary before:absolute before:inset-y-1.5 before:-left-2 before:w-0.5 before:rounded-full before:bg-sidebar-primary',
      )}
    >
      <Icon className="size-[18px]" />
    </IconButton>
  );
}
