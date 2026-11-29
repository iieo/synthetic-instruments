import type { ComponentType } from 'react';
import { Drum, FileText, Grid3x3, ListMusic, Piano, SlidersVertical, type LucideIcon } from 'lucide-react';
import ChannelRack from '../channelrack/ChannelRack';
import LyricsPanel from '../lyrics/LyricsPanel';
import PianoRoll from '../pianoroll/PianoRoll';
import Playlist from '../playlist/Playlist';
import Mixer from '../mixer/Mixer';
import BeatGenerator from '../beatgen/BeatGenerator';

export interface PanelDef {
  id: string;
  title: string;
  /** Keyboard shortcut (KeyboardEvent.key), e.g. 'F6'. */
  shortcut?: string;
  /** Short label. */
  short: string;
  /** Two-letter label. */
  abbr: string;
  icon: LucideIcon;
  component: ComponentType;
  /** Rect of the floating window after "Abdocken". */
  defaultRect: { x: number; y: number; w: number; h: number; open?: boolean };
}

/**
 * Every editor of the work area. Playlist, Channel Rack and Piano Roll are main tabs, Mixer and
 * Piano Roll dock tabs (see windows.ts); 'beatgen' is the "Neuer Beat" dialog.
 * The AI assistant is not a panel: it lives in the docked sidebar (AiSidebar, F8).
 */
export const PANELS: PanelDef[] = [
  { id: 'playlist', title: 'Playlist', short: 'Playlist', abbr: 'PL', shortcut: 'F5', icon: ListMusic, component: Playlist, defaultRect: { x: 24, y: 24, w: 900, h: 420 } },
  { id: 'channelRack', title: 'Channel Rack', short: 'Channels', abbr: 'CR', shortcut: 'F6', icon: Grid3x3, component: ChannelRack, defaultRect: { x: 48, y: 48, w: 760, h: 380 } },
  { id: 'pianoRoll', title: 'Piano Roll', short: 'Piano Roll', abbr: 'PR', shortcut: 'F7', icon: Piano, component: PianoRoll, defaultRect: { x: 80, y: 80, w: 900, h: 480 } },
  { id: 'lyrics', title: 'Songtext', short: 'Songtext', abbr: 'TX', shortcut: 'F10', icon: FileText, component: LyricsPanel, defaultRect: { x: 100, y: 60, w: 720, h: 520 } },
  { id: 'mixer', title: 'Mixer', short: 'Mixer', abbr: 'MX', shortcut: 'F9', icon: SlidersVertical, component: Mixer, defaultRect: { x: 120, y: 120, w: 980, h: 420 } },
  { id: 'beatgen', title: 'Neuer Beat', short: 'Beat', abbr: 'BG', icon: Drum, component: BeatGenerator, defaultRect: { x: 160, y: 120, w: 820, h: 560 } },
];

export const panelById = (id: string) => PANELS.find((p) => p.id === id);
