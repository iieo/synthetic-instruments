// Instrument definitions for ui/libraries/sfz-misc.mjs. Fields: see scripts/sample-defs/index.mjs.
import { notes } from './_util.mjs';

export default [
  { id: 'ganjo', lib: 'ganjo', mode: 'decay', step: 3, layers: ['127'], range: [39, 76], release: 0.2, maxLen: (m) => (m < 55 ? 1.8 : 1.4),
    sfz: { file: 'ganjo.sfz' } },
  { id: 'rec-erhu', lib: 'aliexpress-erhu', mode: 'sustain', step: 3, layers: ['1'], range: [62, 93], release: 0.15, maxLen: () => 1.8,
    pick: (files) => notes(files, 'Samples/sus/', /^erhu_(?<note>[a-g]b?\d)_sus_rr1\.wav$/, 60) },
  { id: 'hungarian-zither', lib: 'hungarian-zither', mode: 'decay', step: 3, layers: ['1'], range: [55, 96], release: 0.6, maxLen: (m) => (m < 60 ? 2.4 : 2),
    pick: (files) => notes(files, 'Samples/mel/', /^prime_zither_(?<note>[a-g]b?\d)_mel_rr1\.flac$/, 60) },
  // Ten strings: E F# G# B C# D# E F# G# B, each one is a zone.
  { id: 'cithara', lib: 'cithara-barbarica', mode: 'decay', step: 1, layers: ['1'], range: [59, 88], release: 0.5, maxLen: () => 2.2,
    // The B5 sample sounds about a whole tone flat (near A5): left out, G#5 is the top zone.
    pick: (files) => notes(files, 'Samples/finger/', /^cithara_(?<note>[a-g]b?\d)_finger_rr1\.wav$/, 60).filter((s) => s.midi !== 83) },
  { id: 'steel-drum', lib: 'jlearman-steeldrum', mode: 'decay', step: 3, layers: ['64', '112'], range: [55, 88], release: 0.4, maxLen: () => 1.8,
    sfz: { file: 'jSteelDrum-noxfade.sfz' } },
  { id: 'body-percussion', lib: 'body-percussion', mode: 'drums', stereo: true,
    sfz: { file: 'Programs/body.sfz', pads: {
      bodyStomp: { key: 40, maxLen: 0.6 }, bodyHeel: { key: 36, maxLen: 0.5 }, bodyBelly: { key: 42, maxLen: 0.5 }, bodyChest: { key: 46, maxLen: 0.5 },
      bodyHead: { key: 51, maxLen: 0.5 }, bodyCheek: { key: 52, maxLen: 0.5, layers: 1 }, bodySnap: { key: 56, maxLen: 0.4, layers: 1 },
      bodyPinky: { key: 58, maxLen: 0.4, layers: 1 }, bodyFingerClap: { key: 60, maxLen: 0.5 }, bodyClap: { key: 61, maxLen: 0.6 },
    } } },
];
