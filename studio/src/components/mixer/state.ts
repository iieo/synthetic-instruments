import { create } from 'zustand';
import { MASTER_ID, type Id } from '@/lib/model/types';

/** Mixer view state (not part of the project, not undoable). */
interface MixerUi {
  selectedTrackId: Id;
  /** Expanded FX slot in the right panel. */
  openSlotId: Id | null;
  select: (id: Id) => void;
  openSlot: (id: Id | null) => void;
}

export const useMixerUi = create<MixerUi>()((set) => ({
  selectedTrackId: MASTER_ID,
  openSlotId: null,
  select: (id) => set({ selectedTrackId: id }),
  openSlot: (id) => set({ openSlotId: id }),
}));
