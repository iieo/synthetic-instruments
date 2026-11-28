// Instrument definitions for ui/libraries/techno.mjs. Fields: see scripts/sample-defs/index.mjs.
import { join } from 'node:path';

// One pad from one or more files in `dir`; extra files become round robins.
const pad = (dir) => (id, maxLen, ...files) => ({ id, maxLen, hits: files.map((f, rr) => ({ files: [[dir + f, 1]], layer: 0, rr })) });

const tr8 = pad('TR8/');
const rd6 = pad('RD6/');
const octal = pad('samples/');
const uzu = pad('');
const volca = pad('Korg Volca Beats/');
const sonic = (id, maxLen, name) => pad('etc/samples/')(id, maxLen, `${name}.flac`);
const omi = pad('');

// publicsamples: file names carry the MIDI note (`<Patch>-<note>-<velocity>[-<id>].aif`), Microbrute
// uses `<note><name>-<id>.aif`. `dir` is the patch folder inside the release zip.
// `lo`/`hi` limit the notes as the library names them; `t` moves them to the pitch they sound at
// (some Kraftzwerg patches sound a fourth or more below their key).
const byNote = (dir, re, { lo = 0, hi = 127, t = 0 } = {}) => (files) => files.filter((f) => f.startsWith(dir)).flatMap((f) => {
  const m = re.exec(f.slice(dir.length));
  if (!m || Number(m.groups.note) < lo || Number(m.groups.note) > hi) return [];
  return [{ path: f, midi: Number(m.groups.note) + t, layer: m.groups.layer ?? '1', rr: '1' }];
});
const patch = (dir, name, opts) => byNote(dir, new RegExp(`^(?:\\([^)]*\\)/)?${name}-(?<note>\\d+)-(?<layer>\\d+)(?:-[A-Z0-9]+)?\\.aif$`), opts);
const MB_NAME = /^(?<note>\d+)[A-G]#?-?\d-[A-Z0-9]+\.aif$/;

// Microbrute "Dynamic" patches keep several takes per note without a velocity in the name: rank the
// takes of each kept note by their level and use the softest and the loudest as two layers.
function dynamicPatch(dir, step, lo, hi) {
  return (files, ctx) => {
    const takes = byNote(dir, MB_NAME, { lo, hi })(files);
    const notes = [...new Set(takes.map((s) => s.midi))].sort((a, b) => a - b);
    const keep = [];
    for (const n of notes) if (!keep.length || n - keep[keep.length - 1] >= step) keep.push(n);
    return keep.flatMap((n) => {
      const ranked = takes.filter((s) => s.midi === n).map((s) => {
        const x = ctx.decode(join(ctx.dir, s.path), 1)[0];
        let sum = 0;
        for (let i = 0; i < Math.min(x.length, ctx.SR); i++) sum += x[i] * x[i];
        return { ...s, level: Math.sqrt(sum / Math.min(x.length, ctx.SR)) };
      }).sort((a, b) => a.level - b.level);
      if (ranked.length < 2) return ranked.map((s) => ({ ...s, layer: 'f' }));
      return [{ ...ranked[0], layer: 'p' }, { ...ranked[ranked.length - 1], layer: 'f' }];
    });
  };
}

export default [
  // ---------- MckSamplePacks: TR8 (808, 909, 707, 606, 727) and RD6 ----------
  { id: 'kit-909', lib: 'mck-sample-packs', mode: 'drums', pads: [
    tr8('kick', 0.9, 'BD/004_909_Bass_Drum_1.wav'),
    tr8('kickAttack', 0.9, 'BD/012_909_AttackBD_1.wav'),
    tr8('snare', 0.6, 'SD/005_909_Snare_Drum_1.wav'),
    tr8('snareAttack', 0.6, 'SD/011_909_AttackSD_1.wav'),
    tr8('clap', 0.8, 'PERC/019_909_Hand_Clap.wav'),
    tr8('rim', 0.3, 'PERC/009_909_Rim_Shot.wav'),
    tr8('hihatClosed', 0.4, 'HATS/008_909_Closed_HiHat.wav'),
    tr8('hihatOpen', 1.2, 'HATS/007_909_Open_HiHat.wav'),
    tr8('tomLow', 1.0, 'TOMS/010_909_Low_Tom.wav'),
    tr8('tomMid', 0.9, 'TOMS/011_909_Mid_Tom.wav'),
    tr8('tomHigh', 0.8, 'TOMS/012_909_High_Tom.wav'),
    tr8('crash', 2.2, 'HATS/020_909_Crash_Cymbal.wav'),
    tr8('ride', 2.2, 'HATS/026_909_Ride_Cymbal.wav'),
  ] },
  { id: 'kit-808', lib: 'mck-sample-packs', mode: 'drums', pads: [
    tr8('kick', 1.2, 'BD/001_808_Bass_Drum_1.wav'),
    tr8('kickLong', 2.4, 'BD/007_808_Bass_Drum_Long_1.wav'),
    tr8('snare', 0.5, 'SD/001_808_Snare_Drum_1.wav'),
    tr8('clap', 0.8, 'PERC/017_808_Hand_Clap.wav'),
    tr8('claves', 0.4, 'PERC/010_808_Claves_1.wav'),
    tr8('cowbell', 0.8, 'PERC/033_808_Cowbell.wav'),
    tr8('maracas', 0.4, 'PERC/027_808_Maracas_Long.wav'),
    tr8('hihatClosed', 0.4, 'HATS/002_808_Closed_HiHat.wav'),
    tr8('hihatOpen', 1.0, 'HATS/001_808_Open_HiHat.wav'),
    tr8('tomLow', 1.0, 'TOMS/001_808_Low_Tom.wav'),
    tr8('tomMid', 0.9, 'TOMS/002_808_Mid_Tom.wav'),
    tr8('tomHigh', 0.8, 'TOMS/003_808_High_Tom.wav'),
    tr8('congaLow', 0.7, 'TOMS/019_808_Low_Conga.wav'),
    tr8('congaHigh', 0.6, 'TOMS/021_808_High_Conga.wav'),
    tr8('crash', 2.4, 'HATS/017_808_Crash_Cymbal.wav'),
  ] },
  { id: 'kit-707', lib: 'mck-sample-packs', mode: 'drums', pads: [
    tr8('kick', 0.9, 'BD/009_707_Bass_Drum_1.wav'),
    tr8('snare', 0.6, 'SD/008_707_Snare_Dum_1.wav'),
    tr8('clap', 0.8, 'PERC/021_707_Hand_Clap.wav'),
    tr8('rim', 0.3, 'PERC/012_707_Rim_Shot.wav'),
    tr8('tambourine', 0.8, 'PERC/036_707_Tambourine.wav'),
    tr8('hihatClosed', 0.4, 'HATS/012_707_Closed_HiHat.wav'),
    tr8('hihatOpen', 1.2, 'HATS/011_707_Open_HiHat.wav'),
    tr8('tomLow', 0.9, 'TOMS/025_707_Low_Tom.wav'),
    tr8('tomMid', 0.8, 'TOMS/026_707_Mid_Tom.wav'),
    tr8('tomHigh', 0.7, 'TOMS/027_707_High_Tom.wav'),
    tr8('crash', 2.2, 'HATS/022_707_Crash_Cymbal.wav'),
    tr8('ride', 2.2, 'HATS/028_707_Ride_Cymbal.wav'),
  ] },
  { id: 'kit-606', lib: 'mck-sample-packs', mode: 'drums', pads: [
    tr8('kick', 0.8, 'BD/015_606_Bass_Drum_1.wav'),
    tr8('snare', 0.5, 'SD/013_606_Snare_Drum_1.wav'),
    tr8('hihatClosed', 0.3, 'HATS/014_606_Closed_HiHat.wav'),
    tr8('hihatOpen', 1.0, 'HATS/013_606_Open_HiHat.wav'),
    tr8('tomLow', 0.8, 'TOMS/034_606_Floor_Tom.wav'),
    tr8('tomMid', 0.7, 'TOMS/035_606_Low_Tom.wav'),
    tr8('tomHigh', 0.6, 'TOMS/036_606_High_Tom.wav'),
    tr8('crash', 2.0, 'HATS/024_606_Cymbal.wav'),
  ] },
  { id: 'kit-727', lib: 'mck-sample-packs', mode: 'drums', pads: [
    tr8('congaLow', 0.8, 'PERC/001_727_Low_Conga.wav'),
    tr8('congaHigh', 0.6, 'PERC/002_727_Open_High_Conga.wav'),
    tr8('congaMute', 0.3, 'PERC/003_727_Mute_High_Conga.wav'),
    tr8('bongoLow', 0.5, 'PERC/006_727_Low_Bongo.wav'),
    tr8('bongoHigh', 0.4, 'PERC/007_727_High_Bongo.wav'),
    tr8('timbaleLow', 0.8, 'PERC/004_727_Low_Timbale.wav'),
    tr8('timbaleHigh', 0.7, 'PERC/005_727_High_Timbale.wav'),
    tr8('agogoLow', 0.6, 'PERC/014_727_Agogo_Low.wav'),
    tr8('agogoHigh', 0.6, 'PERC/016_727_Agogo_High.wav'),
    tr8('cabasa', 0.4, 'PERC/028_727_Cabasa.wav'),
    tr8('quijada', 1.2, 'PERC/031_727_Quijada.wav'),
    tr8('whistle', 0.4, 'PERC/029_727_Short_Whistle.wav'),
    tr8('starChime', 1.5, 'PERC/035_727_Star_Chime.wav'),
  ] },
  // RD6 files are only numbered; picked by length and brightness (short and long kick, toms at about 140 and 210 Hz).
  { id: 'kit-analog', lib: 'mck-sample-packs', mode: 'drums', pads: [
    rd6('kick', 0.8, 'BD/002.wav'),
    rd6('kickLong', 1.6, 'BD/005.wav'),
    rd6('snare', 0.5, 'SD/001.wav'),
    rd6('clap', 0.6, 'CLAP/002.wav'),
    rd6('hihatClosed', 0.3, 'HATS/001.wav'),
    rd6('hihatOpen', 0.9, 'HATS/007.wav'),
    rd6('tomLow', 0.6, 'TOMS/002.wav'),
    rd6('tomHigh', 0.5, 'TOMS/007.wav'),
    rd6('crash', 2.2, 'HATS/013.wav'),
  ] },

  // ---------- octal-samples (synthesized by the Octal project) ----------
  { id: 'kit-octal', lib: 'octal-samples', mode: 'drums', pads: [
    octal('kick', 0.8, 'kicks/punch-01.wav'),
    octal('kickSub', 1.0, 'kicks/sub-01.wav'),
    octal('kickDeep', 0.9, 'kicks/deep-01.wav'),
    octal('kickTight', 0.6, 'kicks/tight-01.wav'),
    octal('snare', 0.5, 'snares/snap-01.wav'),
    octal('snareBody', 0.5, 'snares/body-01.wav'),
    octal('clap', 0.5, 'claps/classic-01.wav', 'claps/classic-02.wav'),
    octal('hihatClosed', 0.2, 'hats/closed-01.wav', 'hats/closed-02.wav'),
    octal('hihatOpen', 0.7, 'hats/open-01.wav'),
    octal('tomLow', 0.5, 'percs/tom-01.wav'),
    octal('tomMid', 0.5, 'percs/tom-02.wav'),
    octal('tomHigh', 0.5, 'percs/tom-03.wav'),
    octal('shaker', 0.2, 'percs/shaker-01.wav'),
    octal('blip', 0.3, 'percs/blip-01.wav'),
    octal('tick', 0.2, 'percs/tick-01.wav'),
    octal('riser', 3.0, 'fx/riser-01.wav'),
    octal('noise', 2.0, 'fx/noise-01.wav'),
  ] },

  // ---------- uzu-drumkit (without brk/) ----------
  { id: 'kit-uzu', lib: 'uzu-drumkit', mode: 'drums', pads: [
    uzu('kick', 0.9, 'bd/10_bd_switchangel.wav'),
    uzu('kickAlt', 0.9, 'bd/13_bd_mot4i.wav'),
    uzu('snare', 0.6, 'sd/11_sd_switchangel_3.wav'),
    uzu('snareAlt', 0.6, 'sd/13_sd_switchangel_2.wav'),
    uzu('clap', 0.6, 'cp/10_cp_switchangel.wav'),
    uzu('rim', 0.3, 'rim/10_rim_switchangel.wav'),
    uzu('hihatClosed', 0.3, 'hh/10_hh_switchangel.wav', 'hh/12_hh_switchangel.wav'),
    uzu('hihatOpen', 1.0, 'oh/11_oh_switchangel.wav'),
    uzu('tomLow', 1.2, 'lt/10_lt_mot4i.wav'),
    uzu('tomMid', 0.9, 'mt/10_mt_mot4i.wav'),
    uzu('tomHigh', 0.8, 'ht/10_ht_mot4i.wav'),
    uzu('ride', 1.0, 'rd/10_rd_switchangel.wav'),
    uzu('crash', 2.2, 'cr/11_cr_mot4i.wav'),
    uzu('cowbell', 0.5, 'cb/10_perc_switchangel.wav'),
    uzu('tambourine', 0.9, 'tb/10_tb.wav'),
    uzu('mod1', 0.4, 'misc/12_misc_switchangel_ludens.wav'),
    uzu('mod2', 0.4, 'misc/13_misc_switchangel_ludens.wav'),
  ] },

  // ---------- volca-beats ----------
  { id: 'analog-beats', lib: 'volca-beats', mode: 'drums', pads: [
    volca('kick', 0.8, 'KICK7D5P5C.wav'),
    volca('kickLong', 1.6, 'KICK9D5P5C.wav'),
    volca('snare', 0.5, 'SNARE9D5P5S.wav'),
    volca('clap', 0.6, 'CLAP4PCM.wav'),
    volca('claves', 0.2, 'CLAVES5PCM.wav'),
    volca('agogo', 0.6, 'AGOGO5PCM.wav'),
    volca('hihatClosed', 0.3, 'CLHAT7G2D.wav'),
    volca('hihatOpen', 1.2, 'OPHAT6G7D.wav'),
    volca('tomLow', 0.9, 'LOTOM7D5P.wav'),
    volca('tomHigh', 0.8, 'HITOM9D5P.wav'),
    volca('crash', 1.6, 'CRASH4PCM.wav'),
  ] },

  // ---------- Sonic Pi etc/samples ----------
  { id: 'techno-kicks-hats', lib: 'sonic-pi-samples', mode: 'drums', pads: [
    sonic('kick', 0.8, 'bd_tek'),
    sonic('kickHaus', 0.8, 'bd_haus'),
    sonic('kickKlub', 0.8, 'bd_klub'),
    sonic('kick808', 1.2, 'bd_808'),
    sonic('kickZum', 0.8, 'bd_zum'),
    sonic('kickFat', 0.5, 'bd_fat'),
    sonic('snare', 0.8, 'sn_zome'),
    sonic('snareDub', 0.8, 'sn_dub'),
    sonic('hihatClosed', 0.3, 'hat_tap'),
    sonic('hatRaw', 0.4, 'hat_raw'),
    sonic('hatNoise', 1.0, 'hat_noiz'),
    sonic('hatMetal', 1.0, 'hat_metal'),
  ] },
  { id: 'glitch-perc', lib: 'sonic-pi-samples', mode: 'drums', pads: [
    sonic('glitch1', 1.5, 'glitch_perc1'),
    sonic('glitch2', 1.0, 'glitch_perc2'),
    sonic('glitch3', 1.0, 'glitch_perc3'),
    sonic('glitch4', 1.0, 'glitch_perc4'),
    sonic('glitch5', 1.0, 'glitch_perc5'),
    sonic('blip', 0.4, 'elec_blip'),
    sonic('blip2', 0.4, 'elec_blip2'),
    sonic('ping', 0.5, 'elec_ping'),
    sonic('twip', 0.4, 'elec_twip'),
    sonic('pop', 0.4, 'elec_pop'),
    sonic('bong', 0.4, 'elec_bong'),
    sonic('beep', 0.4, 'elec_beep'),
    sonic('fuzzTom', 1.0, 'elec_fuzz_tom'),
    sonic('filterSnare', 1.2, 'elec_filt_snare'),
  ] },

  // ---------- OMI Sample Pack Vol. 1 ----------
  { id: 'techno-fx', lib: 'omi-sample-pack', mode: 'drums', pads: [
    omi('riser', 3.0, 'OMI_FX/OMI_fx_riser.wav'),
    omi('riser2', 6.0, 'OMI_FX/OMI_fx_riser_3.wav'),
    omi('downlifter', 5.5, 'OMI_FX/OMI_fx_downlifter_melodic.wav'),
    omi('atmos', 7.0, 'OMI_FX/OMI_fx_atmos_outer_rim_D.wav'),
    omi('timewarp', 3.0, 'OMI_FX/OMI_fx_timewarp.wav'),
    omi('swarm', 6.0, 'OMI_FX/OMI_fx_swarm.wav'),
    omi('laser', 0.7, 'OMI_FX/OMI_fx_laser.wav'),
    omi('laserBlast', 4.0, 'OMI_FX/OMI_fx_laser_blast.wav'),
  ] },

  // ---------- publicsamples (Juno-6, Microbrute, Kraftzwerg recordings) ----------
  // Most patches sound an octave below the note in the file name; build-samples corrects whole octaves.
  // "Saw Bass split": from file note 60 up a second sound a fourth lower, left out.
  { id: 'poly-saw-bass', lib: 'publicsamples-juno6', mode: 'decay', step: 4, layers: ['127'], range: [24, 52], release: 0.08, maxLen: () => 1.2,
    pick: patch('juno6/Audio/Saw Bass split/', 'Saw Bass split', { hi: 59 }) },
  { id: 'poly-pulse-bass', lib: 'publicsamples-juno6', mode: 'decay', step: 4, layers: ['64', '127'], range: [24, 64], release: 0.1, maxLen: () => 1.6,
    pick: patch('juno6/Audio/Pulse Bass/', 'Pulse Bass', { hi: 76 }) },
  { id: 'poly-pluck', lib: 'publicsamples-juno6', mode: 'decay', step: 4, layers: ['127'], range: [40, 90], release: 0.15, maxLen: () => 1.5,
    pick: patch('juno6/Audio/PW Pluck/', 'PW Pluck', { lo: 40, hi: 88 }) },
  { id: 'poly-pad', lib: 'publicsamples-juno6', mode: 'sustain', step: 5, layers: ['127'], range: [36, 88], release: 0.6, maxLen: () => 2.5,
    pick: patch('juno6/Audio/Open Pad/', 'Open Pad', { lo: 48 }) },
  { id: 'mono-sharp-bass', lib: 'publicsamples-microbrute', mode: 'decay', step: 4, layers: ['1'], range: [24, 64], release: 0.1, maxLen: () => 1.6,
    pick: byNote('Audio/Sharp Bass/', MB_NAME, { hi: 76 }) },
  { id: 'mono-saw-lead', lib: 'publicsamples-microbrute', mode: 'decay', step: 4, layers: ['p', 'f'], range: [36, 86], release: 0.12, maxLen: () => 1.4,
    pick: dynamicPatch('Audio/Dynamic Saw/', 4, 36, 86) },
  { id: 'mono-boo-bass', lib: 'publicsamples-kraftzwerg', mode: 'decay', step: 4, layers: ['127'], range: [24, 64], release: 0.1, maxLen: () => 1.8,
    pick: patch('Audio/BooBass/', 'Boo Bass', { lo: 41, hi: 81, t: -17 }) },
  { id: 'mono-organic-lead', lib: 'publicsamples-kraftzwerg', mode: 'sustain', step: 4, layers: ['127'], range: [43, 86], release: 0.15, maxLen: () => 2.5,
    pick: patch('Audio/OrganicLead/', 'Organic Lead', { lo: 48, hi: 89, t: -5 }) },
];
