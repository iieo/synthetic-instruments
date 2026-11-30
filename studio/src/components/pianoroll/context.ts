import { create } from 'zustand';
import type { Id } from '@/lib/model/types';

/** The playlist clip the Piano Roll was opened from; its neighbours in time become ghost notes. */
export const useRollContext = create<{ clipId: Id | null }>(() => ({ clipId: null }));
