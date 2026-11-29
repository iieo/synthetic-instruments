import { getInstrument, isPadInstrument, rangeFor, resolveOptions } from '@/lib/engine/manifest';
import type { Channel } from '@/lib/model/types';
import { useStudio } from '@/lib/store';

export interface PitchInfo {
  /** False for drum pads and missing instruments: their steps have no pitch. */
  pitched: boolean;
  lo: number;
  hi: number;
}

export function pitchInfo(ch: Channel): PitchInfo {
  const inst = getInstrument(ch.instrumentId);
  if (!inst || isPadInstrument(inst)) return { pitched: false, lo: 0, hi: 127 };
  const [lo, hi] = rangeFor(inst, resolveOptions(inst, ch.pad, ch.options));
  return { pitched: true, lo, hi };
}

export function stepMidi(patternId: string, ch: Channel, index: number): number {
  const s = useStudio.getState().project.patterns.find((p) => p.id === patternId)?.data[ch.id]?.steps[index];
  return s?.midi ?? ch.rootMidi;
}

/** Sets a step's pitch inside the instrument range; the root note is stored as "no override". Returns the new pitch. */
export function setStepMidi(patternId: string, ch: Channel, index: number, midi: number): number {
  const { lo, hi } = pitchInfo(ch);
  const v = Math.max(lo, Math.min(hi, Math.round(midi)));
  useStudio.getState().setStep(patternId, ch.id, index, { midi: v === ch.rootMidi ? undefined : v });
  return v;
}

export const shiftStepMidi = (patternId: string, ch: Channel, index: number, by: number) =>
  setStepMidi(patternId, ch, index, stepMidi(patternId, ch, index) + by);
