/** PCM WAV encoder for export. 16 or 24 bit, interleaved. */
export function encodeWav(channels: Float32Array[], sampleRate: number, bitDepth: 16 | 24 = 24): Uint8Array<ArrayBuffer> {
  const nCh = channels.length, n = channels[0]?.length ?? 0, bps = bitDepth / 8;
  const buf = new ArrayBuffer(44 + n * nCh * bps);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * nCh * bps, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nCh, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nCh * bps, true);
  v.setUint16(32, nCh * bps, true); v.setUint16(34, bitDepth, true);
  str(36, 'data'); v.setUint32(40, n * nCh * bps, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      if (bitDepth === 16) { v.setInt16(o, Math.round(s * 32767), true); o += 2; }
      else {
        const x = Math.round(s * 8388607);
        v.setUint8(o, x & 0xff); v.setUint8(o + 1, (x >> 8) & 0xff); v.setUint8(o + 2, (x >> 16) & 0xff);
        o += 3;
      }
    }
  }
  return new Uint8Array(buf);
}

export const audioBufferChannels = (b: AudioBuffer): Float32Array[] =>
  Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));

export function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
