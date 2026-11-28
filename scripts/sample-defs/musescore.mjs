// Instrument definitions for ui/libraries/musescore.mjs. Fields: see scripts/sample-defs/index.mjs.
// Every instrument is rendered from a preset of the SoundFont (_sf2.mjs), bank 0 unless noted.
import { sf2Drums, sf2Melodic } from './_sf2.mjs';

const file = 'MuseScore_General.sf2';
const lib = 'musescore-general';
const decay = (id, program, range, maxLen, o = {}) => sf2Melodic({ id, lib, file, program, mode: 'decay', step: 4, range, release: 0.15, maxLen: typeof maxLen === 'function' ? maxLen : () => maxLen, ...o });
const sustain = (id, program, range, o = {}) => sf2Melodic({ id, lib, file, program, mode: 'sustain', step: 5, range, release: 0.2, maxLen: () => 1.6, ...o });

export default [
  decay('gm-celesta', 8, [60, 108], 3, { step: 5 }),
  decay('gm-music-box', 10, [60, 103], 3),
  sustain('gm-rock-organ', 18, [36, 96], { step: 6 }),
  sustain('gm-bandoneon', 23, [48, 90]),
  decay('gm-e-clavichord', 7, [36, 96], 1.6, { step: 6 }),

  decay('gm-steel-guitar', 25, [40, 84], (m) => (m < 60 ? 2.7 : 2.2)),
  decay('gm-12-string', 25, [40, 84], (m) => (m < 60 ? 2.5 : 2), { bank: 8 }),
  decay('gm-mandolin', 25, [52, 88], 1.8, { bank: 16 }),
  decay('gm-muted-guitar', 28, [40, 76], 0.9, { step: 3 }),
  decay('gm-overdrive-guitar', 29, [40, 84], 2.5),
  decay('gm-fretless-bass', 35, [28, 67], 2.5, { step: 3 }),
  decay('gm-slap-bass', 36, [28, 60], 2, { step: 3 }),
  sustain('gm-strings', 48, [31, 96], { step: 7 }),
  sustain('gm-tremolo-strings', 44, [31, 96], { step: 7 }),
  decay('gm-banjo', 105, [48, 79], 2),
  decay('gm-dulcimer', 15, [48, 96], 3, { step: 5 }),

  sustain('gm-brass-section', 61, [41, 84], { step: 4 }),
  sustain('gm-muted-trumpet', 59, [54, 84]),
  sustain('gm-english-horn', 69, [52, 81], { step: 3 }),
  sustain('gm-pan-flute', 75, [60, 96]),

  sustain('gm-choir-aahs', 52, [39, 84]),
  sustain('gm-voice-oohs', 53, [48, 84]),

  decay('gm-sitar', 104, [50, 91], 3),
  decay('gm-shamisen', 106, [48, 90], 2, { step: 5 }),
  decay('gm-koto', 107, [55, 83], 2.5),
  decay('gm-steel-drums', 114, [60, 89], 2),

  sf2Drums({ id: 'gm-drums', lib, file, program: 0, release: 0, pads: {
    kick: { key: 36, maxLen: 0.9 }, snare: { key: 38, maxLen: 0.9 }, crossstick: { key: 37, maxLen: 0.4 }, clap: { key: 39, maxLen: 0.8 },
    hihatClosed: { key: 42, maxLen: 0.5 }, hihatPedal: { key: 44, maxLen: 0.5 }, hihatOpen: { key: 46, maxLen: 1.6 },
    tomLow: { key: 41, maxLen: 1.4 }, tomMid: { key: 45, maxLen: 1.2 }, tomHigh: { key: 48, maxLen: 1.1 },
    crash: { key: 49, maxLen: 2.8 }, ride: { key: 51, maxLen: 2.4 }, rideBell: { key: 53, maxLen: 2 }, splash: { key: 55, maxLen: 1.6 },
    china: { key: 52, maxLen: 2.2 }, tambourine: { key: 54, maxLen: 0.8 }, cowbell: { key: 56, maxLen: 0.6 },
  } }),
  sf2Drums({ id: 'gm-fx-perc', lib, file, bank: 0, release: 0, vels: [120], pads: {
    taiko: { program: 116, key: 48, maxLen: 1.6 }, tomLow: { program: 117, key: 45, maxLen: 1.2 }, tomHigh: { program: 117, key: 57, maxLen: 1 },
    synthDrum: { program: 118, key: 48, maxLen: 1.2 }, reverseCymbal: { program: 119, key: 60, maxLen: 2.5 }, orchestraHit: { program: 55, key: 60, maxLen: 1.2 },
  } }),
];
