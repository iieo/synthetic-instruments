// Versilian Community Sample Library (ui/libraries/vcsl.mjs). Fields: see scripts/sample-defs/index.mjs.
import { notes } from './_util.mjs';

export default [
  { id: 'renaissance-organ', lib: 'vcsl', mode: 'sustain', step: 4, layers: ['1'], range: [36, 84], release: 0.12, maxLen: () => 2.4,
    pick: (files) => notes(files, "Aerophones/Edge-blown Aerophones/Renaissance Organ/8'/", /^RenOrgan_8foot_Room_(?<note>[A-G]#?\d)_rr1\.wav$/, 60) },
  { id: 'vcsl-harp', lib: 'vcsl', mode: 'decay', step: 3, layers: ['mf', 'f'], range: [24, 103], release: 1.2, maxLen: (m) => (m < 55 ? 3 : m < 80 ? 2.2 : 1.4),
    pick: (files) => notes(files, 'Chordophones/Composite Chordophones/Concert Harp/', /^KSHarp_(?<note>[A-G]#?\d)_(?<layer>mf|f)1\.wav$/, 60) },
  { id: 'vcsl-marimba', lib: 'vcsl', mode: 'decay', step: 3, layers: ['med', 'loud'], range: [36, 96], release: 0.6, maxLen: (m) => (m < 60 ? 1.8 : 1.2),
    pick: (files) => notes(files, 'Idiophones/Struck Idiophones/Marimba/', /^Marimba_hit_Outrigger_(?<note>[A-G]#?\d)_(?<layer>med|loud)_01\.wav$/, 60) },
  { id: 'vcsl-vibraphone', lib: 'vcsl', mode: 'decay', step: 3, layers: ['2', '3'], range: [53, 89], release: 1.5, maxLen: () => 3,
    pick: (files) => notes(files, 'Idiophones/Struck Idiophones/Vibraphone/Hard Mallets/', /^Vibes_hard_(?<note>[A-G]#?\d)_v(?<layer>\d)_rr1_Main\.wav$/, 60) },
  { id: 'vcsl-glockenspiel', lib: 'vcsl', mode: 'decay', step: 3, layers: ['medium', 'loud'], range: [79, 108], release: 1.5, maxLen: () => 2,
    pick: (files) => notes(files, 'Idiophones/Struck Idiophones/Glockenspiel/', /^glock_(?<layer>medium|loud)_(?<note>[A-G]#?\d)_01\.wav$/, 60) },
  // The kettles are not named by pitch; each one's note comes from pitch detection.
  { id: 'vcsl-timpani', lib: 'vcsl', mode: 'decay', step: 1, layers: ['3', '4'], range: [38, 60], release: 1.2, maxLen: () => 3, detectCenter: [36, 62],
    pick: (files) => {
      const seen = new Set();
      return files.map((f) => /Timpani 1\/Hit\/Timpani(?<drum>\d)_Hit_v(?<layer>[34])_rr\d_Sum\.wav$/.exec(f)).filter(Boolean)
        .filter((m) => !seen.has(m.groups.drum + m.groups.layer) && seen.add(m.groups.drum + m.groups.layer))
        .map((m) => ({ path: m.input, midi: null, layer: m.groups.layer, rr: '1', drum: m.groups.drum }));
    } },
  { id: 'vcsl-percussion', lib: 'vcsl', mode: 'drums', pads: percussionPads() },

  // Keys.
  { id: 'vcsl-grand-piano', lib: 'vcsl', mode: 'decay', step: 4, layers: ['2', '4'], range: [21, 108], release: 0.35,
    maxLen: (m) => (m < 48 ? 2.2 : m < 72 ? 1.7 : m < 88 ? 1.2 : 0.9),
    pick: (files) => notes(files, 'Chordophones/Zithers/Grand Piano, Steinway B/NoSus/', /^JHPiano_NoSus_Close_(?<note>[A-G]#?\d)_vl(?<layer>\d)_rr1\.wav$/, 60) },
  { id: 'vcsl-kawai-piano', lib: 'vcsl', mode: 'decay', step: 4, layers: ['2', '4'], range: [21, 108], release: 0.35,
    maxLen: (m) => (m < 48 ? 2.2 : m < 72 ? 1.7 : m < 88 ? 1.2 : 0.9),
    pick: (files) => notes(files, 'Chordophones/Zithers/Grand Piano, Kawai/Sustains/', /^GPiano_sus_(?<note>[A-G]#?-?\d)_v(?<layer>\d)_rr1_Player\.wav$/, 72) },
  // The lowest string (C0 in the file names) is dominated by an upper partial and measures far off.
  { id: 'vcsl-upright-piano', lib: 'vcsl', mode: 'decay', step: 4, layers: ['1', '3'], range: [26, 103], release: 0.3,
    maxLen: (m) => (m < 48 ? 1.7 : m < 72 ? 1.3 : 0.9),
    pick: (files) => notes(files, 'Chordophones/Zithers/Upright Piano, Yamaha/Sustains/', /^Upright1_Sus_(?<note>[A-G]#?\d)_vl(?<layer>\d)_rr1\.wav$/, 72).filter((s) => !/_C0_/.test(s.path)) },
  { id: 'vcsl-harpsichord-flemish', lib: 'vcsl', mode: 'decay', step: 3, layers: ['1'], range: [24, 100], release: 0.15,
    maxLen: (m) => (m < 60 ? 2.2 : 1.6),
    pick: (files) => notes(files, 'Chordophones/Zithers/Harpsichord, Flemish/Sustains/Low/', /^HarpsiRH_Low_Far_(?<note>[A-G]#?\d)_rr1\.wav$/, 72) },
  { id: 'vcsl-harpsichord-italian', lib: 'vcsl', mode: 'decay', step: 3, layers: ['1'], range: [29, 100], release: 0.15,
    maxLen: (m) => (m < 60 ? 2.2 : 1.6),
    pick: (files) => notes(files, 'Chordophones/Zithers/Harpsichord, Italian/Sustains/stop1/', /^Harpsichord_stop1_(?<note>[A-G]#?\d)_1\.wav$/, 72) },
  // Manual 3 with the quiet registration; the loud one is the same organ as vsco-organ.
  { id: 'vcsl-pipe-organ', lib: 'vcsl', mode: 'sustain', step: 3, layers: ['1'], range: [36, 96], release: 0.25, maxLen: () => 1.6,
    pick: (files) => notes(files, 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet/', /^NT5_Man3Quiet_(?<note>[A-G]#?\d)_rr1\.wav$/, 72) },
  { id: 'vcsl-fm-piano', lib: 'vcsl', mode: 'decay', step: 4, layers: ['3'], range: [24, 108], release: 0.3,
    maxLen: (m) => (m < 60 ? 1.6 : 1.1),
    pick: (files) => notes(files, 'Electrophones/TX81Z/FM Piano/', /^FMPiano_(?<note>[A-G]#?[1-7])_vl(?<layer>\d)\.wav$/, 60) },
  { id: 'vcsl-clavisynth', lib: 'vcsl', mode: 'decay', step: 4, layers: ['3'], range: [24, 101], release: 0.08,
    maxLen: (m) => (m < 60 ? 1.2 : 0.9),
    pick: (files) => notes(files, 'Electrophones/TX81Z/Clavisynth/', /^Clavisynth_(?<note>[A-G]#?\d)_vl(?<layer>\d)\.wav$/, 72) },

  // Winds.
  ...['Soprano', 'Alto', 'Tenor', 'Bass'].map((size) => {
    const short = { Soprano: 'Sop', Alto: 'Alt', Tenor: 'Ten', Bass: 'Bass' }[size];
    const range = { Soprano: [70, 98], Alto: [63, 91], Tenor: [58, 86], Bass: [51, 79] }[size];
    return { id: `vcsl-recorder-${size.toLowerCase()}`, lib: 'vcsl', mode: 'sustain', step: 3, layers: ['1'], range, release: 0.1, maxLen: () => 2.4,
      pick: (files) => notes(files, `Aerophones/Edge-blown Aerophones/Baroque ${size} Recorder/Sustain/`, new RegExp(`^${short}Recorder_Sus_(?<note>[A-G]#?\\d)_rr1_Main\\.wav$`), 60) };
  }),
  { id: 'vcsl-ocarina', lib: 'vcsl', mode: 'sustain', step: 3, layers: ['1'], range: [64, 90], release: 0.12, maxLen: () => 2.4,
    pick: (files) => notes(files, 'Aerophones/Edge-blown Aerophones/Ocarina, Typical/Sustains/Sus/', /^StdOcarina_Sus_(?<note>[A-G]#?\d)\.wav$/, 60) },
  { id: 'vcsl-harmonica', lib: 'vcsl', mode: 'sustain', step: 3, layers: ['1'], range: [55, 96], release: 0.1, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains/Normal/', /^Hohner-Super64_Normal _(?<note>[A-G]#?\d)\.wav$/, 60) },
  { id: 'vcsl-saxello', lib: 'vcsl', mode: 'sustain', step: 3, layers: ['3'], range: [56, 91], release: 0.12, maxLen: () => 2.2,
    pick: (files) => notes(files, 'Aerophones/Reed Aerophones/Saxello/Non-Vibrato/', /^BrettSaxello_SusNV_MainSpirit_(?<note>[A-G]#?\d)_vl(?<layer>3)_rr1\.wav$/, 60) },
  { id: 'vcsl-tenor-sax', lib: 'vcsl', mode: 'sustain', step: 3, layers: ['3'], range: [44, 77], release: 0.12, maxLen: () => 2,
    pick: (files) => notes(files, 'Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato/', /^BrettTenor_NV_Main_(?<note>[A-G]#?\d)_vl(?<layer>\d)_rr1\.wav$/, 60) },

  // Strings.
  { id: 'vcsl-folk-harp', lib: 'vcsl', mode: 'decay', step: 4, layers: ['3'], range: [36, 96], release: 1, maxLen: (m) => (m < 60 ? 1.8 : m < 80 ? 1.4 : 1),
    pick: (files) => notes(files, 'Chordophones/Composite Chordophones/Folk Harp/', /^EWHarp_Normal_(?<note>[A-G]#?\d)_v(?<layer>\d)_RR1\.wav$/, 60) },
  { id: 'vcsl-dan-tranh', lib: 'vcsl', mode: 'decay', step: 2, layers: ['mf'], range: [24, 108], release: 0.8, maxLen: (m) => (m < 60 ? 1.8 : 1.3),
    pick: (files) => notes(files, 'Chordophones/Zithers/Dan Tranh/Normal/', /^(?<note>[A-Ga-g]#?\d)_(?<layer>mf|ff)_1\.wav$/, 60) },
  // The bowed notes do not loop cleanly (the bow changes the tone all the time), so the plucked ones are used.
  { id: 'vcsl-psaltery', lib: 'vcsl', mode: 'decay', step: 2, layers: ['1'], range: [24, 108], release: 0.6, maxLen: () => 1.8,
    pick: (files) => notes(files, 'Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/', /^BowedPsaltery_(?<note>[A-G]#?\d)_Main_Pluck_rr\d\.wav$/, 60) },
  { id: 'vcsl-strumstick', lib: 'vcsl', mode: 'decay', step: 2, layers: ['2'], range: [24, 108], release: 0.4, maxLen: (m) => (m < 60 ? 2 : 1.5),
    pick: (files) => notes(files, 'Chordophones/Composite Chordophones/Strumstick/Finger/', /^Strumstick_Finger_Str[23]_Main_(?<note>[A-G]#?\d)_vl(?<layer>\d)_rr1\.wav$/, 72) },

  // Bells and glasses.
  { id: 'vcsl-hand-chimes', lib: 'vcsl', mode: 'decay', step: 3, layers: ['1'], range: [55, 101], release: 1.5, maxLen: (m) => (m < 72 ? 2.6 : 2),
    pick: (files) => notes(files, 'Idiophones/Struck Idiophones/Hand Chimes/', /^sus_(?<note>[A-G]#?\d)_r01_main\.wav$/, 60) },
  { id: 'vcsl-wine-glasses', lib: 'vcsl', mode: 'sustain', step: 1, layers: ['1'], range: [58, 96], release: 0.6, maxLen: () => 3,
    pick: (files) => notes(files, 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/', /^glass\d_(?<note>[A-G]#?\d)_Slow_\d_Main\.wav$/, 60) },

  // Africa. The two highest keys of the Kenyan kalimba (k1, k15) do not sound the note of their name.
  { id: 'vcsl-kalimba', lib: 'vcsl', mode: 'decay', step: 2, layers: ['1'], range: [24, 108], release: 0.6, maxLen: (m) => (m < 60 ? 2 : 1.5),
    pick: (files) => notes(files, 'Idiophones/Plucked Idiophones/Kalimba, Kenya/', /^Mbira6_Normal_MainSpirit_(?<note>[A-G]#?\d)_k\d+_vl3_rr2\.wav$/, 60).filter((s) => !/_k(1|15)_/.test(s.path)) },
  // Left out: key 24 sounds two octaves away from its name, keys 14 and 23 measure a semitone off after transposing.
  { id: 'vcsl-mbira', lib: 'vcsl', mode: 'decay', step: 2, layers: ['1'], range: [24, 108], release: 0.6, maxLen: (m) => (m < 60 ? 2 : 1.5),
    pick: (files) => notes(files, 'Idiophones/Plucked Idiophones/Mbira dzaVadzimu Nyamaropa, Zimbabwe, Low B/', /^MBira4_pluck_Main_(?<note>[A-G]#?\d)_\d+_50_100_rr\d\.wav$/, 60).filter((s) => !/_(C#5_24|A#1_14|B4_23)_/.test(s.path)) },
  { id: 'vcsl-balafon', lib: 'vcsl', mode: 'decay', step: 1, layers: ['2', '3'], range: [24, 108], release: 0.4, maxLen: () => 1.2,
    pick: (files) => notes(files, 'Idiophones/Struck Idiophones/Balafon/Traditional Mallet/', /^EthnicXylo_tradM_(?<note>[A-G]#?\d)_vl(?<layer>\d)_rr1_Mid\.wav$/, 60) },

  // Pads.
  { id: 'vcsl-orchestral-percussion', lib: 'vcsl', mode: 'drums', pads: orchestralPads() },
  { id: 'vcsl-hand-percussion', lib: 'vcsl', mode: 'drums', pads: handPads() },
];

function percussionPads() {
  const D = 'Idiophones/Struck Idiophones/', M = 'Membranophones/Struck Membranophones/';
  const p = pad;
  return [
    p('tambourine', 1.0, [[`${D}Tambourine 1/Tamb1_Hit_v1_rr1_Mid.wav`], [`${D}Tambourine 1/Tamb1_Hit_v2_rr1_Mid.wav`]]),
    p('tambourineShake', 1.0, [[`${D}Tambourine 1/Tamb1_Shake_rr1_Mid.wav`, `${D}Tambourine 1/Tamb1_Shake_rr2_Mid.wav`]]),
    p('shaker', 0.5, [[`${D}Shaker, Small/Mid_ShakerDouble_Down_rr1.wav`, `${D}Shaker, Small/Mid_ShakerDouble_Down_rr2.wav`]]),
    p('cowbell', 0.8, [[`${D}Cowbells/Cowbell1_Hit_v2_rr1_Mid.wav`], [`${D}Cowbells/Cowbell1_Hit_v4_rr1_Mid.wav`]]),
    p('claves', 0.6, [[`${D}Claves/Claves1_Hit_v1_rr1_Mid.wav`], [`${D}Claves/Claves1_Hit_v3_rr1_Mid.wav`]]),
    p('woodblock', 0.6, [[`${D}Woodblock/wood_click_pp_rr1.wav`, `${D}Woodblock/wood_click_pp_rr2.wav`], [`${D}Woodblock/wood_click_f_rr1.wav`, `${D}Woodblock/wood_click_f_rr2.wav`]]),
    p('clap', 0.6, [[`${D}Claps/Clap_rr1.wav`, `${D}Claps/Clap_rr2.wav`, `${D}Claps/Clap_rr3.wav`]]),
    p('triangle', 2.5, [[`${D}Triangles/Triangle3_Hit_v1_rr1_Mid.wav`], [`${D}Triangles/Triangle3_Hit_v2_rr1_Mid.wav`]]),
    p('triangleMute', 0.5, [[`${D}Triangles/Triangle3_HitM_v1_rr1_Mid.wav`], [`${D}Triangles/Triangle3_HitM_v2_rr1_Mid.wav`]]),
    p('conga', 1.0, [[`${M}Conga/Conga_HitN_v2_rr1_Sum.wav`], [`${M}Conga/Conga_HitN_v3_rr1_Sum.wav`]]),
    p('congaLow', 1.0, [[`${M}Conga/Tumba_HitN_v2_rr1_Sum.wav`], [`${M}Conga/Tumba_HitN_v4_rr1_Sum.wav`]]),
    p('bongoHigh', 0.8, [[`${M}Bongos/BongoH_Hit1_v2_rr1_Mid.wav`], [`${M}Bongos/BongoH_Hit1_v3_rr1_Mid.wav`]]),
    p('bongoLow', 0.8, [[`${M}Bongos/BongoL_Hit1_v2_rr1_Mid.wav`], [`${M}Bongos/BongoL_Hit1_v3_rr1_Mid.wav`]]),
  ];
}

// One pad: `layers` lists the files per velocity layer, soft to loud; several files in a layer are round robins.
function pad(id, maxLen, layers) {
  return { id, maxLen, hits: layers.flatMap((paths, layer) => paths.map((f, rr) => ({ files: [[f, 1]], layer, rr }))) };
}

// Orchestral percussion: bass drum, cymbals, gongs, rope-tension snare and two concert toms.
function orchestralPads() {
  const D = 'Idiophones/Struck Idiophones/', M = 'Membranophones/Struck Membranophones/';
  return [
    pad('orchBassDrum', 2.5, [[`${M}Bass Drum 1/BDrumNew_hit_v3_rr1_Sum.wav`], [`${M}Bass Drum 1/BDrumNew_hit_v7_rr1_Sum.wav`, `${M}Bass Drum 1/BDrumNew_hit_v7_rr2_Sum.wav`]]),
    pad('orchBassDrumRoll', 2.5, [[`${M}Bass Drum 2/bassdrum_roll_mf.wav`]]),
    pad('orchCymbals', 3, [[`${D}Clash Cymbals 1/cymbal_crash1_mp1.wav`], [`${D}Clash Cymbals 1/cymbal_crash1_ff2.wav`]]),
    pad('orchCymbalsShort', 1, [[`${D}Clash Cymbals 1/cymbal_crash1_short1.wav`, `${D}Clash Cymbals 1/cymbal_crash1_short2.wav`]]),
    pad('orchSuspendedCymbal', 2.6, [[`${D}Suspended Cymbal 2/susCymb2_hit_mp1.wav`], [`${D}Suspended Cymbal 2/susCymb2_hit_fff1.wav`]]),
    pad('orchCymbalRoll', 3, [[`${D}Suspended Cymbal 2/susCymb2_cresc_2.5s2.wav`]]),
    pad('orchGong', 3.2, [[`${D}Gong 1/gong_mf.wav`], [`${D}Gong 1/gong_fff.wav`]]),
    pad('orchGong2', 3.2, [[`${D}Gong 2/hit_full1.mp3`]]),
    pad('orchSnare', 0.9, [[`${M}Snare Drum, Rope Tension/Hi/RopeSnare_hi_sn_Main_vl2_rr1.wav`, `${M}Snare Drum, Rope Tension/Hi/RopeSnare_hi_sn_Main_vl2_rr2.wav`],
      [`${M}Snare Drum, Rope Tension/Hi/RopeSnare_hi_sn_Main_vl4_rr1.wav`, `${M}Snare Drum, Rope Tension/Hi/RopeSnare_hi_sn_Main_vl4_rr2.wav`]]),
    pad('orchSnareLow', 0.9, [[`${M}Snare Drum, Rope Tension/Low/RopeSnare_low_sn_Main_vl3_rr1.wav`]]),
    pad('orchSnareRim', 0.5, [[`${M}Snare Drum, Rope Tension/RopeSnare_sidestick_Main_vl2_rr1.wav`, `${M}Snare Drum, Rope Tension/RopeSnare_sidestick_Main_vl2_rr2.wav`]]),
    pad('orchTomHigh', 1.2, [[`${M}Tom 1/Stick/TomH_HitS_v2_rr1_Mid.wav`], [`${M}Tom 1/Stick/TomH_HitS_v4_rr1_Mid.wav`]]),
    pad('orchTomLow', 1.4, [[`${M}Tom 2/Stick/TomL_HitS_v2_rr1_Mid.wav`], [`${M}Tom 2/Stick/TomL_HitS_v4_rr1_Mid.wav`]]),
  ];
}

// Hand percussion, second set: drums, wood, rattles and effects not in vcsl-percussion. Cajon hit2 is the
// bass tone and hit1 the slap, Darbuka 1 the doum and Darbuka 2 the tek (by their low-frequency share).
function handPads() {
  const D = 'Idiophones/Struck Idiophones/', M = 'Membranophones/Struck Membranophones/';
  return [
    pad('cajonBass', 0.8, [[`${D}Cajon/Cajon_hit2_mp_rr1.wav`, `${D}Cajon/Cajon_hit2_mp_rr2.wav`], [`${D}Cajon/Cajon_hit2_f_rr1.wav`, `${D}Cajon/Cajon_hit2_f_rr2.wav`]]),
    pad('cajonSlap', 0.6, [[`${D}Cajon/Cajon_hit1_mp_rr1.wav`, `${D}Cajon/Cajon_hit1_mp_rr2.wav`], [`${D}Cajon/Cajon_hit1_f_rr1.wav`, `${D}Cajon/Cajon_hit1_f_rr2.wav`]]),
    pad('darbukaDoum', 0.8, [[`${M}Darbuka/Darbuka_1_hit_vl1_rr1.wav`], [`${M}Darbuka/Darbuka_1_hit_vl2_rr1.wav`, `${M}Darbuka/Darbuka_1_hit_vl2_rr2.wav`]]),
    pad('darbukaTek', 0.5, [[`${M}Darbuka/Darbuka_2_hit_vl1_rr1.wav`], [`${M}Darbuka/Darbuka_2_hit_vl2_rr1.wav`, `${M}Darbuka/Darbuka_2_hit_vl2_rr2.wav`]]),
    pad('frameDrum', 1.2, [[`${M}Frame Drum/HDrumL_Hit_v2_rr1_Sum.wav`], [`${M}Frame Drum/HDrumL_Hit_v3_rr1_Sum.wav`, `${M}Frame Drum/HDrumL_Hit_v3_rr2_Sum.wav`]]),
    pad('frameDrumMuted', 0.5, [[`${M}Frame Drum/HDrumS_HitMuted_v2_rr1_Sum.wav`], [`${M}Frame Drum/HDrumS_HitMuted_v3_rr1_Sum.wav`]]),
    pad('slitDrumHigh', 0.8, [[`${D}Slit Drum/LogDrumHi_MedM_v1_rr1_Sum.wav`], [`${D}Slit Drum/LogDrumHi_MedM_v3_rr1_Sum.wav`]]),
    pad('slitDrumLow', 0.9, [[`${D}Slit Drum/LogDrumLo_MedM_v1_rr1_Sum.wav`], [`${D}Slit Drum/LogDrumLo_MedM_v3_rr1_Sum.wav`]]),
    pad('agogoHigh', 0.8, [[`${D}Agogo Bells/Agogo_High_v1_rr1_Mid.wav`], [`${D}Agogo Bells/Agogo_High_v3_rr1_Mid.wav`]]),
    pad('agogoLow', 0.8, [[`${D}Agogo Bells/Agogo_Low_v1_rr1_Mid.wav`], [`${D}Agogo Bells/Agogo_Low_v2_rr1_Mid.wav`]]),
    pad('guiro', 0.5, [[`${D}Guiro/Guiro_Hit_rr1_Mid.wav`, `${D}Guiro/Guiro_Hit_rr2_Mid.wav`]]),
    pad('guiroLong', 1.2, [[`${D}Guiro/Guiro_Med_rr1_Mid.wav`]]),
    pad('vibraslap', 1.2, [[`${D}Vibraslap/Legacy/vibraslap_rr1.wav`, `${D}Vibraslap/Legacy/vibraslap_rr2.wav`]]),
    pad('sleighBells', 0.8, [[`${D}Sleigh Bells/Sleighbells_Hit_rr1_Mid.wav`, `${D}Sleigh Bells/Sleighbells_Hit_rr2_Mid.wav`]]),
    pad('markTrees', 2.5, [[`${D}Mark Trees/Legacy/windchimes_desc1.wav`]]),
    pad('oceanDrum', 2.5, [[`Membranophones/Other Membranophones/Ocean Drum/OceanDrum_Sus_1_Mid.wav`]]),
    pad('ratchet', 1, [[`${D}Ratchet/Ratchet1_Fast_rr1_Mid.wav`]]),
    pad('slapstick', 0.5, [[`${D}Slapstick/slapstick_quiet_rr1.wav`, `${D}Slapstick/slapstick_quiet_rr2.wav`], [`${D}Slapstick/slapstick_rr1.wav`, `${D}Slapstick/slapstick_rr2.wav`]]),
  ];
}
