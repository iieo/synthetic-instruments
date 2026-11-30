import { createChannel, newId } from '../../model/defaults';
import type { Channel, Id } from '../../model/types';
import type { Commit, GetFn } from '../history';
import type { StudioState } from '../index';

export interface AddChannelInput {
  instrumentId: string;
  name?: string;
  pad?: string;
  options?: Record<string, string>;
  rootMidi?: number;
  mixerTrack?: Id;
  color?: string;
  /** Insert position; default end of the rack. */
  index?: number;
}

export type ChannelPatch = Partial<Omit<Channel, 'id'>>;

export interface ChannelsSlice {
  /** Returns the new channel id. */
  addChannel: (input: AddChannelInput) => Id;
  removeChannel: (id: Id) => void;
  updateChannel: (id: Id, patch: ChannelPatch) => void;
  /** Replaces the option set (option key -> value id). */
  setChannelOptions: (id: Id, options: Record<string, string>) => void;
  moveChannel: (id: Id, toIndex: number) => void;
  /** Copies channel settings and its pattern data. Returns the new id. */
  cloneChannel: (id: Id) => Id | null;
}

export const channelsSlice = (commit: Commit, get: GetFn<StudioState>): ChannelsSlice => ({
  addChannel: (input) => {
    const { index, ...rest } = input;
    const ch = createChannel({ ...rest, name: rest.name ?? rest.instrumentId }, get().project.channels.length);
    if (input.color) ch.color = input.color;
    commit(`addChannel:${ch.id}`, (p) => {
      const i = index === undefined ? p.channels.length : Math.max(0, Math.min(p.channels.length, index));
      p.channels.splice(i, 0, ch);
    });
    return ch.id;
  },
  removeChannel: (id) => commit(`removeChannel:${id}`, (p) => {
    p.channels = p.channels.filter((c) => c.id !== id);
    for (const pat of p.patterns) delete pat.data[id];
    const prefix = `channel/${id}/`;
    const deadAuto = new Set(p.automations.filter((a) => a.target.startsWith(prefix)).map((a) => a.id));
    if (deadAuto.size) {
      p.automations = p.automations.filter((a) => !deadAuto.has(a.id));
      p.playlist.clips = p.playlist.clips.filter((c) => !(c.kind === 'automation' && deadAuto.has(c.automationId)));
    }
    const deadPats = new Set(p.patterns.filter((pat) => pat.splitOf?.channel === id).map((pat) => pat.id));
    if (deadPats.size && p.patterns.length - deadPats.size >= 1) {
      p.patterns = p.patterns.filter((pat) => !deadPats.has(pat.id));
      p.playlist.clips = p.playlist.clips.filter((c) => !(c.kind === 'pattern' && deadPats.has(c.patternId)));
    } else if (deadPats.size) {
      for (const pat of p.patterns) if (pat.splitOf?.channel === id) delete pat.splitOf;
    }
  }),
  updateChannel: (id, patch) => commit(`updateChannel:${id}:${Object.keys(patch).sort().join(',')}`, (p) => {
    const c = p.channels.find((x) => x.id === id);
    if (c) Object.assign(c, patch);
  }),
  setChannelOptions: (id, options) => commit(`setChannelOptions:${id}`, (p) => {
    const c = p.channels.find((x) => x.id === id);
    if (c) c.options = { ...options };
  }),
  moveChannel: (id, toIndex) => commit(`moveChannel:${id}`, (p) => {
    const i = p.channels.findIndex((c) => c.id === id);
    if (i < 0) return;
    const [c] = p.channels.splice(i, 1);
    p.channels.splice(Math.max(0, Math.min(p.channels.length, toIndex)), 0, c);
  }),
  cloneChannel: (id) => {
    const src = get().project.channels.find((c) => c.id === id);
    if (!src) return null;
    const nid = newId('ch');
    commit(`cloneChannel:${nid}`, (p) => {
      const i = p.channels.findIndex((c) => c.id === id);
      p.channels.splice(i + 1, 0, { ...structuredClone(src), id: nid, name: `${src.name} 2` });
      for (const pat of p.patterns) {
        if (pat.splitOf) continue;
        const d = pat.data[id];
        if (d) pat.data[nid] = { steps: d.steps.map((s) => ({ ...s })), notes: d.notes.map((n) => ({ ...n, id: newId('n') })) };
      }
    });
    return nid;
  },
});
