import { createMixerTrack, newId } from '../../model/defaults';
import { MASTER_ID, type FxSlot, type Id, type MixerTrack } from '../../model/types';
import { getFx } from '../../audio/fx/registry';
import type { Commit, GetFn } from '../history';
import type { StudioState } from '../index';

export interface MixerSlice {
  addMixerTrack: (name?: string) => Id;
  removeMixerTrack: (id: Id) => void;
  /** volume, pan, mute, solo, name, color, output, armed. */
  updateMixerTrack: (id: Id, patch: Partial<Omit<MixerTrack, 'id' | 'fx' | 'sends'>>) => void;
  /** amount <= 0 removes the send unless `keepLink` (then it stays as a level-0 sidechain link). Cycles (A -> B -> A) are rejected. */
  setSend: (fromId: Id, toId: Id, amount: number, keepLink?: boolean) => void;
  /**
   * Sidechain link as in FL: a send with level 0 that is not audible but feeds the sidechain input of
   * effects on `toId`. `on: false` removes the send (also one with a level above 0).
   */
  setSidechain: (fromId: Id, toId: Id, on: boolean) => void;
  /** Adds an effect of a registered type with its default params. Returns the slot id, or null for an unknown type. */
  addFx: (trackId: Id, type: string, params?: Record<string, number>, index?: number) => Id | null;
  updateFx: (trackId: Id, slotId: Id, patch: Partial<Pick<FxSlot, 'enabled' | 'mix'>>) => void;
  setFxParam: (trackId: Id, slotId: Id, paramId: string, value: number) => void;
  /** Sets several params in one undo step (presets, EQ point drags). `label` groups repeated calls (e.g. a drag). */
  setFxParams: (trackId: Id, slotId: Id, params: Record<string, number>, label?: string) => void;
  removeFx: (trackId: Id, slotId: Id) => void;
  moveFx: (trackId: Id, slotId: Id, toIndex: number) => void;
}

// Would routing from -> to create a loop through outputs and sends?
function reaches(tracks: readonly MixerTrack[], from: Id, target: Id, seen = new Set<Id>()): boolean {
  if (from === target) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  const t = tracks.find((x) => x.id === from);
  if (!t || t.id === MASTER_ID) return false;
  return [t.output, ...t.sends.map((s) => s.targetId)].some((n) => reaches(tracks, n, target, seen));
}

export const mixerSlice = (commit: Commit, get: GetFn<StudioState>): MixerSlice => ({
  addMixerTrack: (name) => {
    const t = createMixerTrack({}, get().project.mixer.tracks.length);
    if (name) t.name = name;
    commit(`addMixerTrack:${t.id}`, (p) => { p.mixer.tracks.push(t); });
    return t.id;
  },
  removeMixerTrack: (id) => commit(`removeMixerTrack:${id}`, (p) => {
    if (id === MASTER_ID) return;
    p.mixer.tracks = p.mixer.tracks.filter((t) => t.id !== id);
    for (const t of p.mixer.tracks) {
      t.sends = t.sends.filter((s) => s.targetId !== id);
      if (t.output === id) t.output = MASTER_ID;
    }
    for (const c of p.channels) if (c.mixerTrack === id) c.mixerTrack = MASTER_ID;
    for (const c of p.playlist.clips) if (c.kind === 'audio' && c.mixerTrack === id) c.mixerTrack = MASTER_ID;
    const prefix = `mixer/${id}/`;
    const deadAuto = new Set(p.automations.filter((a) => a.target.startsWith(prefix)).map((a) => a.id));
    if (deadAuto.size) {
      p.automations = p.automations.filter((a) => !deadAuto.has(a.id));
      p.playlist.clips = p.playlist.clips.filter((c) => !(c.kind === 'automation' && deadAuto.has(c.automationId)));
    }
  }),
  updateMixerTrack: (id, patch) => commit(`updateMixerTrack:${id}:${Object.keys(patch).sort().join(',')}`, (p) => {
    const t = p.mixer.tracks.find((x) => x.id === id);
    if (!t) return;
    if (patch.output !== undefined && (id === MASTER_ID || !p.mixer.tracks.some((x) => x.id === patch.output) || reaches(p.mixer.tracks, patch.output, id))) {
      const { output: _ignored, ...rest } = patch;
      Object.assign(t, rest);
      return;
    }
    Object.assign(t, patch);
  }),
  setSend: (fromId, toId, amount, keepLink) => commit(`setSend:${fromId}:${toId}`, (p) => {
    const t = p.mixer.tracks.find((x) => x.id === fromId);
    if (!t || fromId === MASTER_ID || !p.mixer.tracks.some((x) => x.id === toId)) return;
    const existing = t.sends.find((s) => s.targetId === toId);
    if (existing && (amount > 0 || keepLink)) { existing.amount = Math.max(0, Math.min(1, amount)); return; }
    t.sends = t.sends.filter((s) => s.targetId !== toId);
    if ((amount > 0 || keepLink) && !reaches(p.mixer.tracks, toId, fromId)) t.sends.push({ targetId: toId, amount: Math.max(0, Math.min(1, amount)) });
  }),
  setSidechain: (fromId, toId, on) => commit(`setSend:${fromId}:${toId}`, (p) => {
    const t = p.mixer.tracks.find((x) => x.id === fromId);
    if (!t || fromId === MASTER_ID || fromId === toId || !p.mixer.tracks.some((x) => x.id === toId)) return;
    const has = t.sends.some((s) => s.targetId === toId);
    if (!on) t.sends = t.sends.filter((s) => s.targetId !== toId);
    else if (!has && !reaches(p.mixer.tracks, toId, fromId)) t.sends.push({ targetId: toId, amount: 0 });
  }),
  addFx: (trackId, type, params, index) => {
    const def = getFx(type);
    if (!def) return null;
    const slot: FxSlot = {
      id: newId('fx'), type, enabled: true, mix: 1,
      params: { ...Object.fromEntries(def.params.map((ps) => [ps.id, ps.default])), ...params },
    };
    commit(`addFx:${slot.id}`, (p) => {
      const t = p.mixer.tracks.find((x) => x.id === trackId);
      if (t) t.fx.splice(index ?? t.fx.length, 0, slot);
    });
    return slot.id;
  },
  updateFx: (trackId, slotId, patch) => commit(`updateFx:${slotId}:${Object.keys(patch).sort().join(',')}`, (p) => {
    const s = p.mixer.tracks.find((x) => x.id === trackId)?.fx.find((f) => f.id === slotId);
    if (s) Object.assign(s, patch);
  }),
  setFxParam: (trackId, slotId, paramId, value) => commit(`setFxParam:${slotId}:${paramId}`, (p) => {
    const s = p.mixer.tracks.find((x) => x.id === trackId)?.fx.find((f) => f.id === slotId);
    if (s && Number.isFinite(value)) s.params[paramId] = value;
  }),
  setFxParams: (trackId, slotId, params, label) => commit(`setFxParams:${slotId}:${label ?? Object.keys(params).sort().join(',')}`, (p) => {
    const s = p.mixer.tracks.find((x) => x.id === trackId)?.fx.find((f) => f.id === slotId);
    if (!s) return;
    for (const [k, v] of Object.entries(params)) if (Number.isFinite(v)) s.params[k] = v;
  }),
  removeFx: (trackId, slotId) => commit(`removeFx:${slotId}`, (p) => {
    const t = p.mixer.tracks.find((x) => x.id === trackId);
    if (t) t.fx = t.fx.filter((f) => f.id !== slotId);
    const prefix = `mixer/${trackId}/fx/${slotId}/`;
    const deadAuto = new Set(p.automations.filter((a) => a.target.startsWith(prefix)).map((a) => a.id));
    if (deadAuto.size) {
      p.automations = p.automations.filter((a) => !deadAuto.has(a.id));
      p.playlist.clips = p.playlist.clips.filter((c) => !(c.kind === 'automation' && deadAuto.has(c.automationId)));
    }
  }),
  moveFx: (trackId, slotId, toIndex) => commit(`moveFx:${slotId}`, (p) => {
    const t = p.mixer.tracks.find((x) => x.id === trackId);
    const i = t ? t.fx.findIndex((f) => f.id === slotId) : -1;
    if (!t || i < 0) return;
    const [s] = t.fx.splice(i, 1);
    t.fx.splice(Math.max(0, Math.min(t.fx.length, toIndex)), 0, s);
  }),
});
