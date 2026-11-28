import type { Id } from '../model/types';
import { useStudio } from '../store';
import { defaultMidi, getInstrument, loadManifest, resolveOptions } from './manifest';

export interface InstrumentChannelInput {
  instrumentId: string;
  pad?: string;
  options?: Record<string, string>;
  name?: string;
  index?: number;
}

/**
 * Adds a Channel Rack channel for an instrument with sensible defaults: valid options,
 * a pad for percussion, a root note inside the range. Returns the channel id.
 */
export async function addInstrumentChannel(input: InstrumentChannelInput): Promise<Id> {
  await loadManifest();
  const inst = getInstrument(input.instrumentId);
  if (!inst || !inst.available) throw new Error(`Instrument ${input.instrumentId} ist nicht verfügbar`);
  const pads = inst.pads ?? [];
  const pad = pads.length ? (pads.find((p) => p.id === input.pad) ?? pads[0]).id : undefined;
  const options = resolveOptions(inst, pad, input.options ?? {});
  const padLabel = pad ? pads.find((p) => p.id === pad)?.label : undefined;
  return useStudio.getState().addChannel({
    instrumentId: inst.id,
    pad,
    options,
    rootMidi: defaultMidi(inst, options),
    name: input.name ?? (padLabel ? `${padLabel}` : inst.name),
    index: input.index,
  });
}

/** MIME type for dragging an instrument from the browser: JSON { instrumentId, pad? }. */
export const INSTRUMENT_DRAG_TYPE = 'application/x-synth-instrument';
