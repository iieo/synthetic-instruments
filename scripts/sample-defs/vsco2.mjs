// VS Chamber Orchestra 2 CE (ui/libraries/vsco2.mjs). Fields: see scripts/sample-defs/index.mjs.
import { notes } from './_util.mjs';

export default [
  { id: 'vsco-violins', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '2'], range: [55, 93], release: 0.3, maxLen: () => 2.4,
    pick: (files) => notes(files, 'Strings/Violin Section/susVib/', /^VlnEns_susVib_(?<note>[A-G]#?\d)_v(?<layer>\d)\.wav$/, 72) },
  { id: 'vsco-cellos', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '3'], range: [36, 77], release: 0.3, maxLen: () => 2.4,
    pick: (files) => notes(files, 'Strings/Cello Section/susvib/', /^susvib_(?<note>[A-G]#?\d)_v(?<layer>\d)_1\.wav$/, 72) },
  { id: 'vsco-flute', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1'], range: [60, 96], release: 0.15, maxLen: () => 2.4,
    pick: (files) => notes(files, 'Woodwinds/Flute/susvib/', /^LDFlute_susvib_(?<note>[A-G]#?\d)_v(?<layer>\d)_1\.wav$/, 72) },
  { id: 'vsco-clarinet', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '3'], range: [50, 91], release: 0.12, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Woodwinds/Clarinet/susLong/', /^DCClar_susLong_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1_sum\.wav$/, 72) },
  { id: 'vsco-horn', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '3'], range: [34, 77], release: 0.2, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Brass/F Horn/sus/', /^MOHorn_sus_(?<note>[A-G]#?\d)_v(?<layer>\d)_1\.wav$/, 72) },
  { id: 'vsco-trumpet', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['3', '1'], range: [52, 84], release: 0.15, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Brass/Trumpet/sus/', /^Sum_SHTrumpet_sus_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1\.wav$/, 72) },
  { id: 'vsco-trombone', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['2', '1'], range: [40, 74], release: 0.15, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Brass/Tenor Trombone/sus/', /^tenortbn_sus_(?<note>[A-G]#?\d)_v(?<layer>\d)_1\.wav$/, 72) },

  // Strings, sustained.
  { id: 'vsco-violas', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['2'], range: [48, 86], release: 0.3, maxLen: () => 2.6,
    pick: (files) => notes(files, 'Strings/Viola Section/susvib/', /^ViolaEns_susvib_(?<note>[A-G]#?\d)_v(?<layer>\d)_1\.wav$/, 72) },
  { id: 'vsco-solo-violin', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['f'], range: [55, 101], release: 0.25, maxLen: () => 2.8,
    pick: (files) => notes(files, 'Strings/Solo Violin/Arco Vib/', /^LLVln_ArcoVib_(?<note>[A-G]#?\d)_(?<layer>p|f)\.wav$/, 60) },
  { id: 'vsco-solo-contrabass', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '3'], range: [28, 64], release: 0.3, maxLen: () => 1.8,
    pick: (files) => notes(files, 'Strings/Solo Contrabass/SusVib/', /^BKCtbss_SusVib_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1\.wav$/, 72) },

  // Strings, short: pizzicato and spiccato ring out.
  { id: 'vsco-violins-pizz', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['1', '2'], range: [55, 91], release: 0.2, maxLen: () => 1.2,
    pick: (files) => notes(files, 'Strings/Violin Section/Pizz/', /^VlnEns_Pizz_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1\.wav$/, 72) },
  { id: 'vsco-violins-spic', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['1', '2'], range: [55, 91], release: 0.15, maxLen: () => 0.7,
    pick: (files) => notes(files, 'Strings/Violin Section/Spic/', /^VlnEns_Spic_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1\.wav$/, 72) },
  { id: 'vsco-violas-pizz', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['1', '2'], range: [48, 86], release: 0.2, maxLen: () => 1.2,
    pick: (files) => notes(files, 'Strings/Viola Section/pizz/', /^ViolaEns_pizz_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1\.wav$/, 72) },
  { id: 'vsco-violas-spic', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['1', '2'], range: [48, 86], release: 0.15, maxLen: () => 0.7,
    pick: (files) => notes(files, 'Strings/Viola Section/spic/', /^Violas_spic_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1\.wav$/, 72) },
  { id: 'vsco-cellos-pizz', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['1', '2'], range: [36, 77], release: 0.25, maxLen: (m) => (m < 48 ? 1.6 : 1.2),
    pick: (files) => notes(files, 'Strings/Cello Section/pizzT/', /^pizzT_(?<note>[A-G]#?\d)_v(?<layer>\d)_RR1\.wav$/, 72) },
  { id: 'vsco-cellos-spic', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['1', '2'], range: [36, 77], release: 0.15, maxLen: () => 0.8,
    pick: (files) => notes(files, 'Strings/Cello Section/spic/', /^spic_(?<note>[A-G]#?\d)_v(?<layer>\d)_RR1\.wav$/, 72) },

  // Woodwinds and brass.
  { id: 'vsco-oboe', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '3'], range: [58, 93], release: 0.12, maxLen: () => 1.8,
    pick: (files) => notes(files, 'Woodwinds/Oboe/Vib/', /^Oboe_Vib_(?<note>[A-G]#?\d)_v(?<layer>\d)_Main\.wav$/, 72) },
  { id: 'vsco-bassoon', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '2'], range: [34, 77], release: 0.12, maxLen: () => 1.6,
    pick: (files) => notes(files, 'Woodwinds/Bassoon/sus/', /^PSBassoon_(?<note>[A-G]#?\d)_v(?<layer>\d)_1\.wav$/, 72) },
  { id: 'vsco-piccolo', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1'], range: [74, 108], release: 0.12, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Woodwinds/Piccolo/Sus/', /^piccolo_(?<note>[A-G]#?\d)_sustain(?<layer>1)\.wav$/, 72) },
  { id: 'vsco-tuba', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1', '3'], range: [26, 65], release: 0.2, maxLen: () => 1.8,
    pick: (files) => notes(files, 'Brass/Tuba/sus/', /^Tuba3_sus_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1_Mid\.wav$/, 72) },

  // Keys and percussion.
  // Upright Piano/MappingChart.txt: file number n plays key 21 + 2n. The two top files (042 = A7,
  // 044 = C8) are 40 to 60 cents sharp and left out; F7 is stretched to the top of the range.
  { id: 'vsco-upright-piano', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['2'], range: [21, 105], release: 0.35,
    maxLen: (m) => (m < 48 ? 3 : m < 72 ? 2.4 : m < 88 ? 1.8 : 1.2),
    pick: (files) => files.map((f) => /^Keys\/Upright Piano\/Player_dyn(?<layer>\d)_rr1_(?<n>0[0-4][02468])\.wav$/.exec(f)).filter((m) => m && Number(m.groups.n) < 42)
      .map((m) => ({ path: m.input, midi: 21 + 2 * Number(m.groups.n), layer: m.groups.layer, rr: '1' })) },
  // Manual 3, quiet registration: file NNN is key NNN - 86 (122 = C2).
  { id: 'vsco-organ', lib: 'vsco2-ce', mode: 'sustain', step: 3, layers: ['1'], range: [36, 96], release: 0.25, maxLen: () => 1.5,
    pick: (files) => files.map((f) => /^Keys\/Organ\/Quiet\/NT5_Man3Quiet_(?<n>\d{3})_rr1\.wav$/.exec(f)).filter(Boolean)
      .map((m) => ({ path: m.input, midi: Number(m.groups.n) - 86, layer: '1', rr: '1' })) },
  { id: 'vsco-xylophone', lib: 'vsco2-ce', mode: 'decay', step: 3, layers: ['1'], range: [65, 108], release: 0.3, maxLen: () => 1,
    pick: (files) => notes(files, 'Percussion/Xylo/', /^Xylo_Medium_(?<note>[A-G]#?\d)_ff_01_far\.wav$/, 72) },
];
