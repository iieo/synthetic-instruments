// Karoryfer Lecolds (ui/libraries/karoryfer.mjs). Fields: see scripts/sample-defs/index.mjs.
import { notes } from './_util.mjs';

export default [
  { id: 'meatbass', lib: 'karoryfer-meatbass', mode: 'decay', step: 3, layers: ['2', '4'], range: [28, 67], release: 0.12, maxLen: () => 2.4,
    pick: (files) => notes(files, 'Samples/pizz/', /^(?<note>[a-g]b?\d)_vl(?<layer>\d)_rr1\.wav$/, 60) },
  { id: 'shiny-guitar', lib: 'karoryfer-shinyguitar', mode: 'decay', step: 3, layers: ['2', '4'], range: [40, 84], release: 0.15, maxLen: (m) => (m < 60 ? 3 : 2.4),
    pick: (files) => notes(files, 'Samples/acoustic/', /^(?<note>[a-g]b?\d)_vl(?<layer>\d)_rr1_1\.(?:wav|flac)$/, 60) },
  { id: 'green-guitar', lib: 'karoryfer-black-and-green', mode: 'decay', step: 3, layers: ['mf', 'f'], range: [40, 86], release: 0.15, maxLen: (m) => (m < 60 ? 3 : 2.4),
    pick: (files) => notes(files, 'Samples/green/ord/', /^twang_(?<note>[a-g]b?\d)_(?<layer>mf|f)_rr1\.(?:wav|flac)$/, 60) },
  { id: 'weresax', lib: 'karoryfer-weresax', mode: 'sustain', step: 4, layers: ['p', 'f'], range: [49, 81], release: 0.12, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Samples/alto/', /^(?<note>[a-g]b?\d)_(?<layer>[pf])_rr1_cnd\.(?:wav|flac)$/, 72) },
  { id: 'virtuosity-drums', lib: 'virtuosity-drums', mode: 'drums', stereo: true, pads: virtuosityPads(), preparePads: fixSnare },

  // Additional Karoryfer libraries. Several share players and instruments: the Rubner double bass is in
  // dsmolken.double-bass (arco taken here) and Sneakybass (quiet pizzicato).
  { id: 'osiris-piano', lib: 'osiris-piano', mode: 'decay', step: 4, layers: ['127'], range: [21, 105], release: 0.35,
    maxLen: (m) => (m < 48 ? 4 : m < 72 ? 3 : m < 88 ? 2.2 : 1.5),
    // B7 and C8 sound 40 to 50 cents sharp (stretched treble); G7 is the top zone.
    sfz: { file: 'Programs/01-natural.sfz', filter: (r) => r.keycenter < 105 } },
  { id: 'arco-bass', lib: 'dsmolken-double-bass', mode: 'sustain', step: 3, layers: ['59', '124'], range: [24, 62], release: 0.25, maxLen: () => 1.6,
    sfz: { file: 'd_smolken_rubner_bass_arco.sfz', filter: (r) => r.keycenter <= 60 && /^arco\/arco_/.test(r.sample) } },
  { id: 'sneakybass', lib: 'karoryfer-sneakybass', mode: 'decay', step: 3, layers: ['127'], range: [28, 72], release: 0.12, maxLen: () => 1.5,
    sfz: { file: 'Programs/02-sneakybass_pluck.sfz', filter: (r) => /Samples\/pluck\//.test(r.sample) } },
  { id: 'ergo-bass', lib: 'karoryfer-ergo', mode: 'decay', step: 3, layers: ['69', '127'], range: [23, 62], release: 0.12, maxLen: () => 1.2,
    sfz: { file: 'ergo_pizz.sfz', filter: (r) => r.keycenter <= 60 && /^ergo\/pizz\//.test(r.sample) } },
  { id: 'growlybass', lib: 'karoryfer-growlybass', mode: 'decay', step: 3, layers: ['95', '127'], range: [23, 72], release: 0.12, maxLen: (m) => (m < 45 ? 1.5 : 1.1),
    sfz: { file: 'growlybass_clean.sfz', filter: (r) => r.keycenter != null && r.keycenter < 80 && /^sustain\//.test(r.sample) } },
  { id: 'swagbass', lib: 'karoryfer-swagbass', mode: 'decay', step: 3, layers: ['50', '110'], range: [21, 72], release: 0.12, maxLen: (m) => (m < 40 ? 1.4 : 1.0),
    sfz: { file: 'swagbass_clean.sfz', filter: (r) => r.keycenter != null && r.keycenter < 72 && /^notes\//.test(r.sample) } },
  { id: 'babyblue-bass', lib: 'karoryfer-black-and-blue', mode: 'decay', step: 3, layers: ['63', '127'], range: [23, 72], release: 0.12, maxLen: (m) => (m < 40 ? 1.3 : 1.0),
    sfz: { file: 'Programs/03-babyblue_all.sfz', filter: (r) => /Samples\/babyblue\/reg\//.test(r.sample) } },
  { id: 'bigcat-cello', lib: 'karoryfer-bigcat-cello', mode: 'sustain', step: 3, layers: ['64', '127'], range: [36, 84], release: 0.2, maxLen: () => 1.1,
    sfz: { file: 'Programs/01- Bowed (velocity layer).sfz', filter: (r) => r.keycenter != null && r.keycenter < 80 && /Samples\/sus\//.test(r.sample) } },
  { id: 'emily-guitar', lib: 'karoryfer-emilyguitar', mode: 'decay', step: 3, layers: ['80', '127'], range: [37, 86], release: 0.15, maxLen: (m) => (m < 60 ? 1.3 : 1.0),
    sfz: { file: 'emily_clean.sfz', filter: (r) => r.keycenter != null && r.keycenter < 88 && /^notes\//.test(r.sample) } },
  { id: 'war-tuba', lib: 'karoryfer-war-tuba', mode: 'sustain', step: 3, layers: ['1'], range: [26, 60], release: 0.15, maxLen: () => 2.0,
    pick: (files) => notes(files, 'Samples/', /^(?<note>[a-g]b?\d)_sus_cnd\.wav$/, 60) },
  { id: 'bear-sax', lib: 'karoryfer-bear-sax', mode: 'sustain', step: 3, layers: ['p', 'f'], range: [36, 72], release: 0.12, maxLen: () => 1.5,
    pick: (files) => notes(files, 'Samples/', /^(?<note>[a-g]b?\d)_looped_(?<layer>[pf])\.wav$/, 60) },
  { id: 'squidpipes', lib: 'karoryfer-squidpipes', mode: 'sustain', step: 4, layers: ['1'], range: [55, 96], release: 0.1, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Samples/long_clean/', /^(?<note>[a-g]b?\d)_long_clean\.wav$/, 60) },
  { id: 'string-cyborg', lib: 'karoryfer-string-cyborgs', mode: 'sustain', step: 4, layers: ['1'], range: [28, 84], release: 0.2, maxLen: () => 2.0,
    pick: (files) => notes(files, 'Samples/zinc/full/', /^(?<note>[a-g]b?\d)\.wav$/, 60) },
  { id: 'caveman-organ', lib: 'karoryfer-caveman-cosmonaut', mode: 'sustain', step: 4, layers: ['1'], range: [36, 96], release: 0.08, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Samples/', /^flutes_(?<note>[a-g]b?\d)\.wav$/, 60) },
  { id: 'big-rusty-drums', lib: 'karoryfer-big-rusty-drums', mode: 'drums', stereo: true,
    sfz: { file: 'Programs/02-basic.sfz', pads: {
      kick: { key: 36, maxLen: 0.6 }, snare: { key: 38, maxLen: 0.7 }, rim: { key: 40, maxLen: 0.7, rr: 1 }, crossstick: { key: 37, maxLen: 0.4, rr: 1 },
      hihatClosed: { key: 42, maxLen: 0.35 }, hihatPedal: { key: 44, maxLen: 0.35, rr: 1 }, hihatOpen: { key: 46, maxLen: 1.2, rr: 1 },
      tomLow: { key: 43, maxLen: 0.9, rr: 1 }, tomMid: { key: 45, maxLen: 0.8, rr: 1 }, tomHigh: { key: 47, maxLen: 0.8, rr: 1 },
      crash: { key: 49, maxLen: 1.8, rr: 1 }, ride: { key: 51, maxLen: 1.5, rr: 1 }, rideBell: { key: 53, maxLen: 1.3, rr: 1 },
    } } },
  { id: 'swirly-drums', lib: 'karoryfer-swirly-drums', mode: 'drums', stereo: true,
    sfz: { file: 'Programs/Basic_kit.sfz', pads: {
      kick: { key: 36, maxLen: 0.7, filter: (r) => /\/marching_kick\//.test(r.sample) }, snare: { key: 38, maxLen: 0.7 },
      hihatClosed: { key: 42, maxLen: 0.35 }, hihatPedal: { key: 44, maxLen: 0.35, rr: 1 },
      tomLow: { key: 41, maxLen: 0.9, rr: 1 }, tomMid: { key: 45, maxLen: 0.8, rr: 1 }, tomHigh: { key: 47, maxLen: 0.8, rr: 1 },
      crash: { key: 49, maxLen: 1.8, rr: 1 }, ride: { key: 51, maxLen: 1.5, rr: 1 }, brushStir: { key: 60, maxLen: 1.6, layers: 1, rr: 2 },
    } },
    // The pedal controller (default closed) decides between closed and open on key 46: add half open and open by file name.
    preparePads: (pads, files) => [...pads, ...[['hihatHalf', 'hat_half', 'hh_half', [5, 9], 1.0], ['hihatOpen', 'hat_open', 'hh_open', [7, 14], 1.4]].map(([id, dir, name, vls, maxLen]) => ({
      id, maxLen, hits: vls.map((vl, layer) => {
        const f = [`Samples/${dir}/${name}_vl${vl}_rr1.wav`, `Samples/wet/${dir}/${name}_vl${vl}_rr1.wav`];
        for (const x of f) if (!files.includes(x)) throw new Error(`${x} fehlt`);
        return { files: f.map((x) => [x, 1]), layer, rr: 0 };
      }),
    }))] },
  { id: 'frankensnare', lib: 'karoryfer-frankensnare', mode: 'drums', stereo: true, pads: frankensnarePads() },
  { id: 'phat-hat', lib: 'karoryfer-hat-with-the-phat', mode: 'drums', stereo: true, pads: phatHatPads() },
  { id: 'unruly-drums', lib: 'karoryfer-unruly-drums', mode: 'drums', stereo: true,
    sfz: { file: 'Programs/01-kit-sticks.sfz', pads: {
      kick: { key: 36, maxLen: 0.7 }, snare: { key: 38, maxLen: 0.7 }, rim: { key: 40, maxLen: 0.7, rr: 1 }, crossstick: { key: 37, maxLen: 0.4, rr: 1 },
      hihatClosed: { key: 42, maxLen: 0.35 }, hihatPedal: { key: 44, maxLen: 0.35, rr: 1 }, hihatOpen: { key: 46, maxLen: 1.2, rr: 1 },
      tomLow: { key: 41, maxLen: 0.9, rr: 1, filter: (r) => /_tom_clean_vl/.test(r.sample) }, tomMid: { key: 45, maxLen: 0.8, rr: 1 }, tomHigh: { key: 47, maxLen: 0.8, rr: 1 },
      crash: { key: 49, maxLen: 1.8, rr: 1 }, ride: { key: 51, maxLen: 1.5, rr: 1 }, rideBell: { key: 53, maxLen: 1.3, rr: 1 },
    } } },
];

// Kit pieces only (no auxiliary percussion). Close mic plus overhead pair, as the kit sounds in the room.
function virtuosityPads() {
  const mics = (piece, art, close) => (vl, rr) => {
    const tail = `${piece}_${art}_vl${vl}${rr ? `_rr${rr}` : ''}.flac`;
    const oh = [`Samples/oh/${piece}/oh_${tail}`, 0.8];
    return close ? [[`Samples/${close}/${piece}/${close}_${tail}`, 1], oh] : [[`Samples/oh/${piece}/oh_${tail}`, 1]];
  };
  const p = (id, fn, layers, rrs, maxLen) => ({ id, maxLen, hits: layers.flatMap((vl, li) => rrs.map((rr, ri) => ({ files: fn(vl, rr), layer: li, rr: ri }))) });
  // Articulations without round robins have many fine velocity steps: neighbouring steps serve as round robins.
  const q = (id, fn, layers, maxLen) => ({ id, maxLen, hits: layers.flatMap((vls, li) => vls.map((vl, ri) => ({ files: fn(vl, null), layer: li, rr: ri }))) });
  return [
    p('kick', mics('kick', 'snoff', 'kickmic'), [2, 4], [1, 2], 1.0),
    { id: 'snare', maxLen: 1.0, hits: [] },
    q('rim', mics('snare', 'rimshot', 'snaremic'), [[6, 7], [11, 12]], 1.0),
    q('crossstick', mics('snare', 'crossstick', 'snaremic'), [[7, 8], [14, 15]], 0.6),
    p('hihatClosed', mics('hh', 'closed'), [2, 4], [1, 2], 0.6),
    p('hihatPedal', mics('hh', 'pedal'), [2, 3], [1, 2], 0.6),
    p('hihatHalf', mics('hh', 'half'), [2, 4], [1], 1.4),
    p('hihatOpen', mics('hh', 'open'), [2, 3], [1], 2.0),
    q('tomLow', mics('ltom', 'center'), [[8, 9], [14, 15]], 1.4),
    q('tomHigh', mics('htom', 'center'), [[8, 9], [14, 15]], 1.2),
    p('ride', mics('ride', 'ride'), [2, 3], [1], 2.8),
    p('rideBell', mics('ride', 'bell'), [2, 3], [1], 2.8),
    p('crash', mics('crash', 'crash'), [2, 3], [1], 3.2),
  ];
}

// The snare centre hits use 36 layers without round robins: take layers 16 and 32 of them.
function fixSnare(pads, files) {
  return pads.map((p) => {
    if (p.id !== 'snare') return p;
    const pick = (vl) => [[`Samples/snaremic/snare/snaremic_snare_center_vl${vl}.flac`, 1], [`Samples/oh/snare/oh_snare_center_vl${vl}.flac`, 0.8]];
    for (const vl of [14, 16, 30, 32]) if (!files.includes(`Samples/oh/snare/oh_snare_center_vl${vl}.flac`)) throw new Error(`snare vl${vl} fehlt`);
    return { ...p, hits: [{ files: pick(14), layer: 0, rr: 0 }, { files: pick(16), layer: 0, rr: 1 }, { files: pick(30), layer: 1, rr: 0 }, { files: pick(32), layer: 1, rr: 1 }] };
  });
}

// One pad per snare drum (top, bottom and overhead microphones mixed), middle and top velocity layer, two round robins.
function frankensnarePads() {
  const drums = [['snareAsh10', '10_basic', 6], ['snareSteel12', '12_basic', 7], ['snareBirch13', '13b_basic', 6], ['snareMaple14', '14d_basic', 7],
    ['snareMapleDeep14', '14p_basic', 11], ['snareAlu14', '14a_basic', 11], ['snareBirch14', '14s_basic', 9], ['snareSapele16', '16_basic', 11],
    ['snareAlder20', '20m_basic', 7], ['snareMahogany22', '22_basic', 8]];
  return drums.map(([id, dir, top]) => ({ id, maxLen: 0.6, hits: [Math.ceil(top / 2), top].flatMap((vl, layer) => [1, 2].map((rr, ri) => ({
    files: [[`Samples/${dir}/top/sn_vl${vl}_rr${rr}.flac`, 1], [`Samples/${dir}/btm/sn_vl${vl}_rr${rr}.flac`, 0.5], [`Samples/${dir}/oh/sn_vl${vl}_rr${rr}.flac`, 0.8]],
    layer, rr: ri,
  }))) }));
}

// The oversized hi-hat in its main positions, without the octave-down copies (_down).
function phatHatPads() {
  const p = (id, dir, name, vls, rrs, maxLen) => ({ id, maxLen, hits: vls.flatMap((vl, layer) => rrs.map((rr, ri) => ({
    files: [[`Samples/${dir}/hat_20_${name}_vl${vl}_rr${rr}.wav`, 1]], layer, rr: ri,
  }))) });
  return [
    p('hihatClosed', 'closed', 'closed_bow', [2, 4], [1, 2], 0.5),
    p('hihatTight', 'squash', 'squash_bow', [3, 5], [1, 2], 0.35),
    p('hihatPedal', 'chik', 'chik', [3, 5], [1, 2], 0.4),
    p('hihatHalf', 'loose', 'loose_bow', [3, 5], [1], 1.2),
    p('hihatSizzle', 'sizz', 'sizz_bow', [2, 4], [1], 1.6),
    p('hihatOpen', 'open', 'open_bow', [3, 5], [1], 2.2),
    p('hihatSplash', 'splash', 'splash', [1, 2], [1], 1.6),
    p('hihatBell', 'closed', 'closed_bell', [2, 4], [1], 0.6),
  ];
}
