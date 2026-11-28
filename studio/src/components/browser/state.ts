'use client';

import { create } from 'zustand';
import type { OriginKind } from '@/lib/engine/manifest';

const KEY = 'synth-studio:browser-collapsed';
const ORIGIN_KEY = 'synth-studio:browser-origin';

export type OriginFilter = 'all' | OriginKind;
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

function loadOrigin(): OriginFilter {
  if (typeof window === 'undefined') return 'all';
  try {
    const v = localStorage.getItem(ORIGIN_KEY);
    if (v === 'ai-generated' || v === 'open-source') return v;
  } catch { /* storage blocked */ }
  return 'all';
}

interface BrowserUi {
  collapsed: boolean;
  setCollapsed: (c: boolean) => void;
  toggle: () => void;
  /** Which instruments the browser lists: all, only synthesized or only recorded ones. */
  origin: OriginFilter;
  setOrigin: (o: OriginFilter) => void;
}

export const useBrowserUi = create<BrowserUi>()((set, get) => ({
  collapsed: load(),
  setCollapsed: (collapsed) => {
    set({ collapsed });
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch { /* storage blocked */ }
  },
  toggle: () => get().setCollapsed(!get().collapsed),
  origin: loadOrigin(),
  setOrigin: (origin) => {
    set({ origin });
    try { localStorage.setItem(ORIGIN_KEY, origin); } catch { /* storage blocked */ }
  },
}));
