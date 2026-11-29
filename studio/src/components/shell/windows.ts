import { create } from 'zustand';

export interface WindowRect { x: number; y: number; w: number; h: number }

/** Where an editor is shown right now. */
export type Place = 'main' | 'dock' | 'float' | 'dialog';

export interface WindowState extends WindowRect {
  /** Visible to the user: active main tab, shown dock tab, floating window or open dialog. */
  open: boolean;
  maximized: boolean;
  /** Raised on every activation or focus; the visible view with the highest z is the one the user works in. */
  z: number;
  /** Rect the user chose (or the default). The shown rect is this one fitted into the workspace, so windows grow back when space returns. */
  pref?: WindowRect;
  /** Where the editor is visible; null while hidden. */
  place: Place | null;
}

export interface Bounds { w: number; h: number }

export type MainTab = 'playlist' | 'channelRack' | 'pianoRoll' | 'lyrics';
export type DockTab = 'mixer' | 'pianoRoll';
export const MAIN_TABS: MainTab[] = ['playlist', 'channelRack', 'pianoRoll', 'lyrics'];
export const DOCK_TABS: DockTab[] = ['mixer', 'pianoRoll'];
const isMain = (id: string): id is MainTab => (MAIN_TABS as string[]).includes(id);
const isDock = (id: string): id is DockTab => (DOCK_TABS as string[]).includes(id);

export const MIN_W = 260, MIN_H = 160;

/**
 * Fits a rect into the workspace. A window wider or taller than the workspace shrinks, but keeps
 * part of its offset (up to a quarter of the workspace), so staggered windows stay staggered.
 */
export function fitRect(r: WindowRect, b: Bounds): WindowRect {
  const axis = (pos: number, size: number, space: number, min: number) => {
    const lo = Math.min(min, space);
    const off = Math.max(0, Math.min(pos, space - lo, space / 4));
    const s = Math.round(Math.max(lo, Math.min(size, space - off)));
    const p = Math.round(Math.max(0, Math.min(pos, space - s)));
    return [p, s] as const;
  };
  const [x, w] = axis(r.x, r.w, b.w, MIN_W);
  const [y, h] = axis(r.y, r.h, b.h, MIN_H);
  return { x, y, w, h };
}

const same = (a: WindowRect, b: WindowRect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

interface Layout {
  /** Active tab of the upper work area. */
  mainTab: MainTab;
  /** Tab of the lower dock (shown while dockOpen). Never the same editor as mainTab. */
  dockTab: DockTab;
  dockOpen: boolean;
  /** Dock height in percent of the work area. */
  dockSize: number;
  /** Editors shown as floating windows (undocked). */
  floating: string[];
  /** The "Neuer Beat" dialog (id 'beatgen'). */
  dialogOpen: boolean;
}

interface WindowsStore extends Layout {
  windows: Record<string, WindowState>;
  topZ: number;
  /** Visible view with the highest z (the one last activated or clicked), or null. */
  active: string | null;
  /** Size of the work area the floating windows live in; null until measured. */
  bounds: Bounds | null;
  /** Stores the work area size and fits every window into it. */
  setBounds: (b: Bounds) => void;
  /** Shows the editor in its slot: Playlist and Channel Rack as main tab, Mixer in the dock, Piano Roll in the dock unless it is the main tab, 'beatgen' as dialog. */
  open: (id: string) => void;
  /** Hides it: closes the dock, the dialog, or docks a floating window back. A main tab stays. */
  close: (id: string) => void;
  /** Visible (and in front, for floating windows) → close, otherwise open. */
  toggle: (id: string) => void;
  /** Marks the editor as the one the user works in (raises z). */
  focus: (id: string) => void;
  /** Activates a main tab (F5/F6/F7). */
  showMain: (tab: MainTab) => void;
  /** Opens the dock with this tab. */
  showDock: (tab: DockTab) => void;
  setDockOpen: (open: boolean) => void;
  setDockSize: (percent: number) => void;
  /** Shows the editor as floating window over the work area. */
  undock: (id: string) => void;
  /** Brings a floating editor back into its tab. */
  dock: (id: string) => void;
  setRect: (id: string, rect: Partial<WindowRect>) => void;
  toggleMaximized: (id: string) => void;
  /** Registers defaults for a panel; keeps a stored layout if there is one. */
  ensure: (id: string, defaults: WindowRect & { open?: boolean }) => void;
}

const STORE_KEY = 'synth-studio:windows:v1';
const LAYOUT_KEY = 'synth-studio:layout:v1';

const DEFAULT_LAYOUT: Layout = { mainTab: 'channelRack', dockTab: 'mixer', dockOpen: false, dockSize: 46, floating: [], dialogOpen: false };

function loadStored(): Record<string, WindowState> {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch { return {}; }
}

function loadLayout(): Layout {
  if (typeof window === 'undefined') return DEFAULT_LAYOUT;
  try {
    const v = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}') as Partial<Layout>;
    const l: Layout = {
      mainTab: v.mainTab && isMain(v.mainTab) ? v.mainTab : DEFAULT_LAYOUT.mainTab,
      dockTab: v.dockTab && isDock(v.dockTab) ? v.dockTab : DEFAULT_LAYOUT.dockTab,
      dockOpen: typeof v.dockOpen === 'boolean' ? v.dockOpen : DEFAULT_LAYOUT.dockOpen,
      dockSize: typeof v.dockSize === 'number' && v.dockSize >= 10 && v.dockSize <= 90 ? v.dockSize : DEFAULT_LAYOUT.dockSize,
      floating: Array.isArray(v.floating) ? v.floating.filter((id) => isMain(id) || isDock(id)) : [],
      dialogOpen: false,
    };
    if (l.mainTab === 'pianoRoll' && l.dockTab === 'pianoRoll') l.dockTab = 'mixer';
    return l;
  } catch { return DEFAULT_LAYOUT; }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist(s: WindowsStore) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(s.windows));
      const { mainTab, dockTab, dockOpen, dockSize, floating } = s;
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({ mainTab, dockTab, dockOpen, dockSize, floating }));
    } catch { /* storage blocked */ }
  }, 300);
}

export function placeOf(id: string, l: Layout): Place | null {
  if (id === 'beatgen') return l.dialogOpen ? 'dialog' : null;
  if (l.floating.includes(id)) return 'float';
  if (l.mainTab === id) return 'main';
  if (l.dockOpen && l.dockTab === id) return 'dock';
  return null;
}

/**
 * Layout of the work area (main tabs, dock, floating windows, the "Neuer Beat" dialog) plus
 * position and stacking of floating windows. UI only, not part of the project.
 */
export const useWindows = create<WindowsStore>()((set, get) => {
  /** Applies a layout change, derives open/place of every editor and raises `raise`. */
  const apply = (p: Partial<WindowsStore>, raise?: string) => {
    const s = { ...get(), ...p };
    if (s.mainTab === 'pianoRoll' && s.dockTab === 'pianoRoll') s.dockTab = 'mixer';
    let topZ = s.topZ;
    const windows: Record<string, WindowState> = {};
    for (const [id, w] of Object.entries(s.windows)) {
      const place = placeOf(id, s);
      let next: WindowState = w.place === place && w.open === !!place ? w : { ...w, place, open: !!place };
      if (id === raise && next.open && next.z !== topZ) next = { ...next, z: ++topZ };
      windows[id] = next;
    }
    let active: string | null = null, z = -1;
    for (const [id, w] of Object.entries(windows)) if (w.open && w.z > z) { z = w.z; active = id; }
    set({ ...p, dockTab: s.dockTab, windows, topZ, active });
    persist(get());
  };
  const patch = (id: string, p: Partial<WindowState>) => {
    const w = get().windows[id];
    if (!w) return;
    set({ windows: { ...get().windows, [id]: { ...w, ...p } } });
    persist(get());
  };
  const fitted = (w: WindowState): WindowState => {
    const b = get().bounds;
    if (!b) return w;
    const r = fitRect(w.pref ?? w, b);
    return same(r, w) ? w : { ...w, ...r };
  };
  /** Next main tab that is not floating, so undocking never leaves an empty slot when avoidable. */
  const otherMain = (floating: string[], not: string): MainTab | null =>
    (['channelRack', 'playlist', 'pianoRoll', 'lyrics'] as MainTab[]).find((t) => t !== not && !floating.includes(t)) ?? null;

  return {
    ...loadLayout(),
    windows: {},
    topZ: 1,
    active: null,
    bounds: null,
    setBounds: (b) => {
      if (b.w <= 0 || b.h <= 0) return;
      const prev = get().bounds;
      if (prev && prev.w === b.w && prev.h === b.h) return;
      set({ bounds: b });
      let changed = false;
      const windows: Record<string, WindowState> = {};
      for (const [id, w] of Object.entries(get().windows)) {
        windows[id] = fitted(w);
        if (windows[id] !== w) changed = true;
      }
      if (changed) { set({ windows }); persist(get()); }
    },
    open: (id) => {
      const s = get();
      if (id === 'beatgen') return apply({ dialogOpen: true }, id);
      if (s.floating.includes(id)) return apply({}, id);
      if (id === 'playlist' || id === 'channelRack' || id === 'lyrics') return apply({ mainTab: id }, id);
      if (id === 'mixer') return apply({ dockOpen: true, dockTab: 'mixer' }, id);
      if (id === 'pianoRoll') {
        if (s.mainTab === 'pianoRoll') return apply({}, id);
        return apply({ dockOpen: true, dockTab: 'pianoRoll' }, id);
      }
    },
    close: (id) => {
      const s = get();
      if (id === 'beatgen') return apply({ dialogOpen: false });
      if (s.floating.includes(id)) {
        const floating = s.floating.filter((f) => f !== id);
        // A closed dock editor goes back into the dock without opening it.
        if (s.dockOpen && s.dockTab === id && !isMain(id)) return apply({ floating, dockOpen: false });
        return apply({ floating });
      }
      if (s.dockOpen && s.dockTab === id) return apply({ dockOpen: false });
    },
    toggle: (id) => {
      const s = get();
      const w = s.windows[id];
      const place = placeOf(id, s);
      if (place === 'dock' || place === 'dialog') return s.close(id);
      if (place === 'float' && w && w.z === s.topZ) return s.close(id);
      s.open(id);
    },
    focus: (id) => {
      const s = get();
      const w = s.windows[id];
      if (!w || !w.open || (w.z === s.topZ && s.active === id)) return;
      apply({}, id);
    },
    showMain: (tab) => apply({ mainTab: tab }, tab),
    showDock: (tab) => {
      if (tab === 'pianoRoll' && get().mainTab === 'pianoRoll') return apply({ mainTab: otherMain(get().floating, 'pianoRoll') ?? 'channelRack', dockOpen: true, dockTab: tab }, tab);
      apply({ dockOpen: true, dockTab: tab }, tab);
    },
    setDockOpen: (dockOpen) => {
      if (get().dockOpen === dockOpen) return;
      apply({ dockOpen }, dockOpen ? get().dockTab : get().mainTab);
    },
    setDockSize: (dockSize) => {
      if (!Number.isFinite(dockSize) || Math.abs(dockSize - get().dockSize) < 0.1) return;
      set({ dockSize });
      persist(get());
    },
    undock: (id) => {
      const s = get();
      const w = s.windows[id];
      if (!w || id === 'beatgen' || s.floating.includes(id)) return;
      const floating = [...s.floating, id];
      const p: Partial<WindowsStore> = { floating };
      if (s.mainTab === id) p.mainTab = otherMain(floating, id) ?? s.mainTab;
      if (s.dockTab === id) {
        const other = DOCK_TABS.find((t) => t !== id && !floating.includes(t) && t !== (p.mainTab ?? s.mainTab));
        if (other) p.dockTab = other; else p.dockOpen = false;
      }
      set({ windows: { ...s.windows, [id]: { ...fitted(w), maximized: false } } });
      apply(p, id);
    },
    dock: (id) => {
      const s = get();
      if (!s.floating.includes(id)) return;
      const floating = s.floating.filter((f) => f !== id);
      if (isMain(id)) return apply({ floating, mainTab: id }, id);
      if (isDock(id)) return apply({ floating, dockOpen: true, dockTab: id }, id);
      apply({ floating });
    },
    setRect: (id, rect) => {
      const w = get().windows[id];
      if (!w) return;
      const next = { x: w.x, y: w.y, w: w.w, h: w.h, ...rect };
      patch(id, { ...rect, pref: next });
    },
    toggleMaximized: (id) => { const w = get().windows[id]; if (w) patch(id, { maximized: !w.maximized }); },
    ensure: (id, d) => {
      if (get().windows[id]) return;
      const stored = loadStored()[id];
      const z = get().topZ + 1;
      const w: WindowState = stored
        ? { x: stored.x, y: stored.y, w: stored.w, h: stored.h, maximized: !!stored.maximized, open: false, place: null, z, pref: stored.pref ?? { x: stored.x, y: stored.y, w: stored.w, h: stored.h } }
        : { x: d.x, y: d.y, w: d.w, h: d.h, open: false, place: null, maximized: false, z, pref: { x: d.x, y: d.y, w: d.w, h: d.h } };
      set({ topZ: z, windows: { ...get().windows, [id]: fitted(w) } });
      apply({});
    },
  };
});
