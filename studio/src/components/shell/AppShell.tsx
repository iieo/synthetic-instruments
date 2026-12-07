'use client';

import { useEffect } from 'react';
import { getEngine } from '@/lib/audio/engine';
import { exportWav } from '@/lib/audio/export';
import * as recording from '@/lib/audio/recording';
import * as vocals from '@/lib/audio/vocals';
import { useAiUi } from '@/lib/ai/ui';
import { installCrashLogging } from '@/lib/crashlog';
import { isTauri } from '@/lib/platform';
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
import { buildCommands } from './commands';
import ConfirmDialog from './ConfirmDialog';
import { PANELS } from './panels';
import Rail from './Rail';
import { installRangeFill } from './rangeFill';
import LicensesDialog from './LicensesDialog';
import ShortcutsDialog from './ShortcutsDialog';
import { findShortcut, focusedEditor, isTextInput, matches, zoomEditor } from './shortcuts';
import { useWindows } from './windows';
import Workspace from './Workspace';

const isTyping = (t: EventTarget | null) => isTextInput(t) || (t instanceof HTMLElement && t.tagName === 'SELECT');

const TEXT_FIELDS = 'textarea, [contenteditable="true"], input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit])';

/** An open dialog or popover with a text field keeps Space for itself. */
const textDialogOpen = () =>
  [...document.querySelectorAll('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')].some((d) => d.querySelector(TEXT_FIELDS));

/** Single letters stay with open menus and lists (type-ahead) and dialogs. */
const inMenu = (t: EventTarget | null) =>
  t instanceof HTMLElement && !!t.closest('[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"]');

const ZOOM: Record<string, 1 | -1 | 0> = { 'view:zoomIn': 1, 'view:zoomOut': -1, 'view:zoomReset': 0 };

export default function AppShell() {
  useEffect(() => installCrashLogging(), []);
  useEffect(() => installRangeFill(), []);

  useEffect(() => {
    const engine = getEngine();
    if (process.env.NODE_ENV !== 'production') {
      // Console access for debugging: __studio.store.getState().addChannel(...)
      (window as unknown as { __studio: unknown }).__studio = { store: useStudio, engine, windows: useWindows, exportWav, aiUi: useAiUi, recording, vocals };
    }
    const { ensure } = useWindows.getState();
    for (const p of PANELS) ensure(p.id, p.defaultRect);

    const mouse = { x: -1, y: -1 };
    const onMove = (e: PointerEvent) => { mouse.x = e.clientX; mouse.y = e.clientY; };
    const commands = new Map(buildCommands().map((c) => [c.id, c]));

    // Capture phase: Space plays and stops everywhere except in text fields, before a focused button,
    // toggle, tab, slider or menu item can take it (buttons click on keyup, so that is caught too).
    const onSpace = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target) || textDialogOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keydown' && !e.repeat) getEngine().transport.togglePlay();
    };

    // Bubble phase: editors handle their own shortcuts (e.g. Cmd+I at the selection) and call preventDefault.
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const ai = useAiUi.getState();
      if (matches(e, 'ai:command')) {
        e.preventDefault();
        ai.closeInline();
        ai.setCommandOpen(!ai.commandOpen);
        return;
      }
      if (e.key === 'Escape') {
        if (ai.commandOpen) { ai.setCommandOpen(false); return; }
        if (ai.inline) { ai.closeInline(); return; }
      }
      const sc = findShortcut(e, 'global');
      if (!sc || sc.id === 'play') return;
      if (isTyping(e.target) && !sc.whileTyping) return;
      if (!e.metaKey && !e.ctrlKey && !/^F\d+$/.test(e.key) && inMenu(e.target)) return;
      if (sc.id in ZOOM) {
        e.preventDefault();
        zoomEditor(focusedEditor() ?? useWindows.getState().active, ZOOM[sc.id]);
        return;
      }
      if (sc.id === 'ai:inline') {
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
      if (sc.id === 'ai:focus') {
        e.preventDefault();
        focusComposer();
        return;
      }
      const cmd = commands.get(sc.id);
      if (!cmd) return;
      e.preventDefault();
      cmd.run();
    };
    window.addEventListener('keydown', onSpace, true);
    window.addEventListener('keyup', onSpace, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('keydown', onSpace, true);
      window.removeEventListener('keyup', onSpace, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  // Window title follows the project name.
  useEffect(() => {
    let last = '';
    const apply = (name: string) => {
      const title = `${name || 'Unbenannt'} · Synth Studio`;
      if (title === last) return;
      last = title;
      document.title = title;
      if (isTauri()) {
        void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().setTitle(title)).catch(() => {});
      }
    };
    apply(useStudio.getState().project.name);
    return useStudio.subscribe((s) => apply(s.project.name));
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
      <ShortcutsDialog />
      <LicensesDialog />
      <ConfirmDialog />
    </div>
  );
}
