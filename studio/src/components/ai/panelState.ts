'use client';

import { create } from 'zustand';
import type { CredentialKind } from '@/lib/ai/credentials';
import { useAiUi } from '@/lib/ai/ui';

const START_KEY = 'synth-studio:start-dismissed';

function loadDismissed(): string[] {
  try { const v = JSON.parse(localStorage.getItem(START_KEY) || '[]'); return Array.isArray(v) ? v.slice(-50) : []; } catch { return []; }
}

interface PanelState {
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  /** Login tab the settings dialog opens with; null = by the stored credential. */
  settingsKind: CredentialKind | null;
  /** Project ids whose start screen was closed with "Leer starten". */
  startDismissed: string[];
  dismissStart: (projectId: string) => void;
  /** Text the sidebar's message field takes over once (then cleared). */
  prefill: string | null;
  setPrefill: (text: string | null) => void;
}

export const usePanelState = create<PanelState>()((set, get) => ({
  settingsOpen: false,
  setSettingsOpen: (settingsOpen) => set(settingsOpen ? { settingsOpen } : { settingsOpen, settingsKind: null }),
  settingsKind: null,
  prefill: null,
  setPrefill: (prefill) => set({ prefill }),
  startDismissed: typeof window === 'undefined' ? [] : loadDismissed(),
  dismissStart: (id) => {
    const startDismissed = [...get().startDismissed.filter((x) => x !== id), id].slice(-50);
    set({ startDismissed });
    try { localStorage.setItem(START_KEY, JSON.stringify(startDismissed)); } catch { /* storage blocked */ }
  },
}));

export const composer: { current: HTMLTextAreaElement | null } = { current: null };

/** Opens the sidebar and puts the caret into its message field. */
export function focusComposer() {
  useAiUi.getState().setSidebarOpen(true);
  const tryFocus = (n: number) => {
    if (composer.current) { composer.current.focus(); return; }
    if (n > 0) requestAnimationFrame(() => tryFocus(n - 1));
  };
  requestAnimationFrame(() => tryFocus(10));
}

export function openAiSettings() {
  useAiUi.getState().setSidebarOpen(true);
  usePanelState.getState().setSettingsOpen(true);
}

/** Opens the settings on the given login tab, e.g. "API-Key eintragen" after a rejected setup token. */
export function openAiSettingsFor(kind: CredentialKind) {
  usePanelState.setState({ settingsKind: kind });
  openAiSettings();
}
