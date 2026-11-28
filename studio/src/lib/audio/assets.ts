import type { AudioAsset, Id } from '../model/types';
import { base64ToBytes } from './wav';

/**
 * Decoded PCM of project audio assets (recordings, imports). The project only stores metadata
 * (and optionally base64 WAV); buffers live here, keyed by asset id.
 */
class AssetStore {
  private buffers = new Map<Id, AudioBuffer>();
  private decoding = new Map<Id, Promise<AudioBuffer | null>>();

  get(id: Id): AudioBuffer | undefined {
    return this.buffers.get(id);
  }

  set(id: Id, buffer: AudioBuffer) {
    this.buffers.set(id, buffer);
  }

  delete(id: Id) {
    this.buffers.delete(id);
  }

  /** Decodes embedded WAV data of assets that have no buffer yet. */
  async ensure(ctx: BaseAudioContext, assets: Record<Id, AudioAsset>): Promise<void> {
    await Promise.all(Object.values(assets).map((a) => {
      if (this.buffers.has(a.id) || !a.wavBase64) return null;
      let p = this.decoding.get(a.id);
      if (!p) {
        p = ctx.decodeAudioData(base64ToBytes(a.wavBase64).buffer)
          .then((b) => { this.buffers.set(a.id, b); return b; })
          .catch((e) => { console.warn(`Audio ${a.name} nicht lesbar`, e); return null; })
          .finally(() => this.decoding.delete(a.id));
        this.decoding.set(a.id, p);
      }
      return p;
    }));
  }
}

export const assetStore = new AssetStore();
