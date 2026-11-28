'use client';

import { useEffect } from 'react';
import { getEngine } from '@/lib/audio/engine';
import { exportWav } from '@/lib/audio/export';
import { useAiUi } from '@/lib/ai/ui';
import { useStudio } from '@/lib/store';
import { getAiContext } from '../ai/context';
import InlinePrompt from '../ai/InlinePrompt';
import { focusComposer } from '../ai/panelState';
import StartScreen from '../ai/StartScreen';
import Browser from '../browser/Browser';
import TransportBar from '../transport/TransportBar';
import AiSidebar from './AiSidebar';
import BeatDialog from './BeatDialog';
import CommandPalette from './CommandPalette';
import { toggleMixerDock } from './commands';
import { PANELS } from './panels';
import Rail from './Rail';
import { installRangeFill } from './rangeFill';
import { useWindows, type MainTab } from './windows';
import Workspace from './Workspace';

const MAIN_KEYS: Record<string, MainTab> = { F5: 'playlist', F6: 'channelRack', F7: 'pianoRoll' };

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

export default function AppShell() {
  useEffect(() => installRangeFill(), []);

  useEffect(() => {
    const engine = getEngine();
    if (process.env.NODE_ENV !== 'production') {
      // Console access for debugging: __studio.store.getState().addChannel(...)
      (window as unknown as { __studio: unknown }).__studio = { store: useStudio, engine, windows: useWindows, exportWav, aiUi: useAiUi };
    }
    const { ensure } = useWindows.getState();
    for (const p of PANELS) ensure(p.id, p.defaultRect);

    const mouse = { x: -1, y: -1 };
    const onMove = (e: PointerEvent) => { mouse.x = e.clientX; mouse.y = e.clientY; };

    // Bubble phase: editors handle their own shortcuts (e.g. Cmd+I at the selection) and call preventDefault.
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      const ai = useAiUi.getState();
      if (mod && !e.shiftKey && !e.altKey && k === 'k') {
        e.preventDefault();
        ai.closeInline();
        ai.setCommandOpen(!ai.commandOpen);
        return;
      }
      if (e.key === 'Escape') {
        if (ai.commandOpen) { ai.setCommandOpen(false); return; }
        if (ai.inline) { ai.closeInline(); return; }
      }
      if (isTyping(e.target)) return;
      if (mod && !e.shiftKey && !e.altKey && k === 'l') {
        e.preventDefault();
        focusComposer();
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && k === 'i') {
        e.preventDefault();
        const ctx = getAiContext();
        const inside = mouse.x >= 0 && mouse.x < window.innerWidth && mouse.y >= 0 && mouse.y < window.innerHeight;
        ai.openInline({
          scope: ctx.scope,
          label: ctx.label,
          x: inside ? mouse.x : window.innerWidth / 2 - 160,
          y: inside ? mouse.y : window.innerHeight / 3,
        });
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        ai.toggleSidebar();
        return;
      }
      if (e.code === 'Space' && !mod) {
        e.preventDefault();
        getEngine().transport.togglePlay();
        return;
      }
      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) useStudio.getState().redo();
        else useStudio.getState().undo();
        return;
      }
      if (mod && k === 'y') {
        e.preventDefault();
        useStudio.getState().redo();
        return;
      }
      if (mod || e.altKey) return;
      const tab = MAIN_KEYS[e.key];
      if (tab) {
        e.preventDefault();
        useWindows.getState().showMain(tab);
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        toggleMixerDock();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <div className="flex h-screen flex-col">
      <TransportBar />
      <div className="flex min-h-0 flex-1">
        <Rail />
        <Browser />
        <main className="relative flex min-w-0 flex-1 overflow-hidden bg-background">
          <Workspace />
          <StartScreen />
        </main>
        <AiSidebar />
      </div>
      <BeatDialog />
      <CommandPalette />
      <InlinePrompt />
    </div>
  );
}
