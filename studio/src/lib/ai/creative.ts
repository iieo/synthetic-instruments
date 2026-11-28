import { create } from 'zustand';
import { briefLine, randomSeed, type SongBrief, type Surprise } from '../music/seed';

/** random: plan_song rolls a new seed per song. fixed: always the stored seed. off: no seed brief. */
export type SeedMode = 'random' | 'fixed' | 'off';
export const SEED_MODES: { id: SeedMode; label: string; hint: string }[] = [
  { id: 'random', label: 'Zufällig', hint: 'neuer Seed für jeden Song' },
  { id: 'fixed', label: 'Fester Seed', hint: 'gleicher Seed ergibt denselben Song-Brief' },
  { id: 'off', label: 'Aus', hint: 'kein Seed-Brief, die KI arbeitet nur nach deiner Anweisung' },
];
export const SURPRISES: { id: Surprise; label: string; hint: string }[] = [
  { id: 'low', label: 'Niedrig', hint: 'bewährte Genre-Standards' },
  { id: 'medium', label: 'Mittel', hint: 'Standard' },
  { id: 'high', label: 'Hoch', hint: 'ungewöhnlichere, aber passende Optionen' },
];

export const MAX_SEED = 0x7fffffff;
const MODE_KEY = 'synth-studio:ai-seed-mode';
const SEED_KEY = 'synth-studio:ai-seed';
const SURPRISE_KEY = 'synth-studio:ai-surprise';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

export const clampSeed = (n: number) => (Number.isFinite(n) ? Math.max(1, Math.min(MAX_SEED, Math.floor(Math.abs(n)))) : 1);

interface CreativeSettings {
  seedMode: SeedMode;
  fixedSeed: number;
  surprise: Surprise;
  setSeedMode: (m: SeedMode) => void;
  setFixedSeed: (n: number) => void;
  rollFixedSeed: () => number;
  setSurprise: (s: Surprise) => void;
}

const browser = typeof window !== 'undefined';

function loadMode(): SeedMode {
  const v = read(MODE_KEY);
  return v === 'fixed' || v === 'off' ? v : 'random';
}
function loadSeed(): number {
  const n = Number(read(SEED_KEY));
  return n > 0 ? clampSeed(n) : 1;
}
function loadSurprise(): Surprise {
  const v = read(SURPRISE_KEY);
  return v === 'low' || v === 'high' ? v : 'medium';
}

export const useCreativeSettings = create<CreativeSettings>()((set) => ({
  seedMode: browser ? loadMode() : 'random',
  fixedSeed: browser ? loadSeed() : 1,
  surprise: browser ? loadSurprise() : 'medium',
  setSeedMode: (seedMode) => { set({ seedMode }); write(MODE_KEY, seedMode); },
  setFixedSeed: (n) => { const fixedSeed = clampSeed(n); set({ fixedSeed }); write(SEED_KEY, String(fixedSeed)); },
  rollFixedSeed: () => { const fixedSeed = randomSeed(); set({ fixedSeed }); write(SEED_KEY, String(fixedSeed)); return fixedSeed; },
  setSurprise: (surprise) => { set({ surprise }); write(SURPRISE_KEY, surprise); },
}));

/** Studio-context line: the stored brief plus the seed setting. */
export function creativeLine(brief: SongBrief | null | undefined): string {
  const s = useCreativeSettings.getState();
  const mode = s.seedMode === 'off' ? 'aus' : s.seedMode === 'fixed' ? `fest ${s.fixedSeed}` : 'zufällig';
  return `${brief ? briefLine(brief) : 'Song-Brief: keiner'} (Kreativ-Seed ${mode}, Überraschung ${s.surprise})`;
}

/**
 * The seed plan_song uses. An explicit number wins; 'random' forces a new one; null follows the
 * settings. Returns null when the seed brief is off and the model did not ask for one explicitly.
 */
export function resolveSeed(requested: 'random' | number | null): number | null {
  if (typeof requested === 'number') return clampSeed(requested);
  if (requested === 'random') return randomSeed();
  const s = useCreativeSettings.getState();
  if (s.seedMode === 'off') return null;
  return s.seedMode === 'fixed' ? s.fixedSeed : randomSeed();
}
