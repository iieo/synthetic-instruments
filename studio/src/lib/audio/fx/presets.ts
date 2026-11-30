import { MASTER_ID, type Id } from '../../model/types';
import { useStudio } from '../../store';
import { getFx } from './registry';

export type MasteringStyle = 'clean' | 'loud' | 'warm' | 'bright' | 'dynamic';

export const MASTERING_STYLES: { id: MasteringStyle; name: string }[] = [
  { id: 'clean', name: 'Sauber' },
  { id: 'loud', name: 'Laut' },
  { id: 'warm', name: 'Warm' },
  { id: 'bright', name: 'Brillant' },
  { id: 'dynamic', name: 'Dynamisch' },
];

/**
 * Slots created by applyMasteringChain carry this extra param id. resolveFxParams ignores ids an
 * effect doesn't define, so it costs nothing at runtime, survives save/load, and lets a second run
 * replace exactly its own slots while user effects (even another limiter) stay.
 */
export const MASTERING_MARK = 'masteringChain';

// Parallel saturation uses the distortion's own `mix` (latency-matched), not the slot mix.
interface ChainStep { type: string; params: Record<string, number> }

const LOW_CUT = { b1On: 1, b1Type: 0, b1Freq: 25, b1Slope: 24 };

const CHAINS: Record<MasteringStyle, ChainStep[]> = {
  clean: [
    { type: 'eq', params: { ...LOW_CUT, b2Gain: 0.5, b2Freq: 90, b3Gain: -0.5, b3Freq: 300, b6Gain: 0.5, b6Freq: 10000 } },
    { type: 'compressor', params: { threshold: -14, ratio: 2, attack: 30, release: 150, knee: 6, makeup: 1, scHpf: 90 } },
    { type: 'distortion', params: { mode: 0, drive: 3, tone: 20000, mix: 15 } },
    { type: 'limiter', params: { gain: 2, ceiling: -1, release: 120, lookahead: 5 } },
  ],
  loud: [
    { type: 'eq', params: { ...LOW_CUT, b2Gain: 1.5, b2Freq: 80, b3Gain: -1, b3Freq: 300, b5Gain: 0.5, b5Freq: 3000, b6Gain: 1.5, b6Freq: 10000 } },
    { type: 'compressor', params: { threshold: -18, ratio: 2, attack: 30, release: 150, knee: 6, makeup: 2, scHpf: 90 } },
    { type: 'distortion', params: { mode: 0, drive: 5, tone: 20000, mix: 15 } },
    { type: 'limiter', params: { gain: 6, ceiling: -1, release: 60, lookahead: 5 } },
  ],
  warm: [
    { type: 'eq', params: { ...LOW_CUT, b2Gain: 1.5, b2Freq: 120, b5Gain: -1, b5Freq: 3500, b6Gain: -1, b6Freq: 9000 } },
    { type: 'compressor', params: { threshold: -16, ratio: 2, attack: 30, release: 150, knee: 8, makeup: 1.5, scHpf: 90 } },
    // Gentle tape-like color; loud stays the style with the most saturation.
    { type: 'distortion', params: { mode: 2, drive: 3, tone: 14000, mix: 12 } },
    { type: 'limiter', params: { gain: 3, ceiling: -1, release: 120, lookahead: 5 } },
  ],
  bright: [
    { type: 'eq', params: { ...LOW_CUT, b2Gain: 0.5, b2Freq: 90, b3Gain: -1.5, b3Freq: 300, b5Gain: 1, b5Freq: 3500, b6Gain: 2.5, b6Freq: 9000 } },
    { type: 'compressor', params: { threshold: -15, ratio: 2, attack: 30, release: 150, knee: 6, makeup: 1, scHpf: 90 } },
    { type: 'distortion', params: { mode: 0, drive: 2, tone: 20000, mix: 8 } },
    { type: 'limiter', params: { gain: 2.5, ceiling: -1, release: 100, lookahead: 5 } },
  ],
  // Ballads, acoustic and dynamic songs: no saturation, gentle glue, the limiter only catches peaks.
  dynamic: [
    { type: 'eq', params: { ...LOW_CUT, b1Freq: 20, b2Gain: 0.5, b2Freq: 100, b6Gain: 0.5, b6Freq: 11000 } },
    { type: 'compressor', params: { threshold: -12, ratio: 1.5, attack: 40, release: 250, knee: 10, makeup: 0.5, scHpf: 90 } },
    { type: 'limiter', params: { gain: 0.5, ceiling: -1, release: 200, lookahead: 5 } },
  ],
};

/**
 * Puts a mastering chain (EQ, glue compressor, light saturation except in `dynamic`, limiter at -1 dB) at the end of
 * the track's effects, as one undo step. Slots from an earlier run (marked with MASTERING_MARK)
 * are removed first. Returns the new slot ids; types that aren't registered are skipped.
 */
export function applyMasteringChain(style: MasteringStyle = 'clean', trackId: Id = MASTER_ID): Id[] {
  const store = useStudio.getState();
  return store.batch(`mastering:${trackId}`, () => {
    const track = useStudio.getState().project.mixer.tracks.find((t) => t.id === trackId);
    if (!track) return [];
    for (const slot of track.fx) if (slot.params[MASTERING_MARK] === 1) store.removeFx(trackId, slot.id);
    const ids: Id[] = [];
    for (const step of CHAINS[style] ?? CHAINS.clean) {
      if (!getFx(step.type)) continue;
      const id = store.addFx(trackId, step.type, { ...step.params, [MASTERING_MARK]: 1 });
      if (!id) continue;
      ids.push(id);
    }
    return ids;
  });
}

/**
 * Sets every param of a slot to the named preset of its effect: preset values where given, the
 * defaults for the rest. One undo step. Returns false for an unknown slot or preset.
 */
export function applyFxPreset(trackId: Id, slotId: Id, presetName: string): boolean {
  const store = useStudio.getState();
  const slot = store.project.mixer.tracks.find((t) => t.id === trackId)?.fx.find((f) => f.id === slotId);
  const def = slot ? getFx(slot.type) : undefined;
  const preset = def?.presets?.find((p) => p.name === presetName);
  if (!slot || !def || !preset) return false;
  store.batch(`preset:${slotId}`, () => {
    for (const p of def.params) {
      const value = preset.params[p.id] ?? p.default;
      if (slot.params[p.id] !== value) store.setFxParam(trackId, slotId, p.id, value);
    }
  });
  return true;
}
