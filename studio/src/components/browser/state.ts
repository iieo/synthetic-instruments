'use client';

import { create } from 'zustand';

const KEY = 'synth-studio:browser-collapsed';
/** Below this window width the browser starts collapsed on first launch, so the workspace keeps room. */
const NARROW = 1400;

function load(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const v = localStorage.getItem(KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch { /* storage blocked */ }
  return window.innerWidth < NARROW;
}

export const useBrowserUi = create<{ collapsed: boolean; setCollapsed: (c: boolean) => void; toggle: () => void }>()((set, get) => ({
  collapsed: load(),
  setCollapsed: (collapsed) => {
    set({ collapsed });
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch { /* storage blocked */ }
  },
  toggle: () => get().setCollapsed(!get().collapsed),
}));
