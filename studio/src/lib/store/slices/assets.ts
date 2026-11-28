import { newId } from '../../model/defaults';
import type { AudioAsset, AutomationLane, Id } from '../../model/types';
import type { Commit } from '../history';

export interface AssetsSlice {
  /** Registers audio metadata (PCM lives in src/lib/audio/assets.ts). Returns the asset id. */
  addAudioAsset: (asset: Omit<AudioAsset, 'id'> & { id?: Id }) => Id;
  removeAudioAsset: (id: Id) => void;
  addAutomation: (lane: Omit<AutomationLane, 'id'>) => Id;
  updateAutomation: (id: Id, patch: Partial<Omit<AutomationLane, 'id'>>) => void;
  removeAutomation: (id: Id) => void;
}

export const assetsSlice = (commit: Commit): AssetsSlice => ({
  addAudioAsset: (asset) => {
    const id = asset.id ?? newId('aud');
    commit(`addAudioAsset:${id}`, (p) => { p.audioAssets[id] = { ...asset, id }; });
    return id;
  },
  removeAudioAsset: (id) => commit(`removeAudioAsset:${id}`, (p) => {
    delete p.audioAssets[id];
    p.playlist.clips = p.playlist.clips.filter((c) => !(c.kind === 'audio' && c.assetId === id));
  }),
  addAutomation: (lane) => {
    const id = newId('auto');
    commit(`addAutomation:${id}`, (p) => { p.automations.push({ ...lane, id }); });
    return id;
  },
  updateAutomation: (id, patch) => commit(`updateAutomation:${id}`, (p) => {
    const a = p.automations.find((x) => x.id === id);
    if (a) Object.assign(a, patch);
  }),
  removeAutomation: (id) => commit(`removeAutomation:${id}`, (p) => {
    p.automations = p.automations.filter((a) => a.id !== id);
    p.playlist.clips = p.playlist.clips.filter((c) => !(c.kind === 'automation' && c.automationId === id));
  }),
});
