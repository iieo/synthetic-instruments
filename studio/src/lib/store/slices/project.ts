import { KEY_SCALES, type ProjectKey } from '../../model/types';
import type { SongLyrics } from '../../music/lyrics';
import type { SongBrief } from '../../music/seed';
import type { Commit } from '../history';

export interface ProjectSlice {
  setBpm: (bpm: number) => void;
  setSwing: (swing: number) => void;
  setTimeSig: (num: number, den: number) => void;
  setProjectName: (name: string) => void;
  /** null clears the key. Invalid input is ignored. */
  setProjectKey: (key: ProjectKey | null) => void;
  setSongBrief: (brief: SongBrief | null) => void;
  setLyrics: (lyrics: SongLyrics | null) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const projectSlice = (commit: Commit): ProjectSlice => ({
  setBpm: (bpm) => commit('setBpm', (p) => { if (Number.isFinite(bpm)) p.bpm = clamp(Math.round(bpm * 100) / 100, 20, 400); }),
  setSwing: (swing) => commit('setSwing', (p) => { if (Number.isFinite(swing)) p.swing = clamp(swing, 0, 1); }),
  setTimeSig: (num, den) => commit('setTimeSig', (p) => {
    p.timeSig = { num: Number.isFinite(num) ? clamp(Math.round(num), 1, 16) : p.timeSig.num, den: [2, 4, 8, 16].includes(den) ? den : 4 };
  }),
  setProjectName: (name) => commit('setProjectName', (p) => { p.name = name.trim() || 'Unbenannt'; }),
  setProjectKey: (key) => commit('setProjectKey', (p) => {
    if (key === null) { p.key = null; return; }
    if (!Number.isFinite(key.root) || !(KEY_SCALES as readonly string[]).includes(key.scale)) return;
    p.key = { root: ((Math.round(key.root) % 12) + 12) % 12, scale: key.scale };
  }),
  setSongBrief: (brief) => commit('setSongBrief', (p) => { p.songBrief = brief ? structuredClone(brief) : null; }),
  setLyrics: (lyrics) => commit('setLyrics', (p) => { p.lyrics = lyrics ? structuredClone(lyrics) : null; }),
});
