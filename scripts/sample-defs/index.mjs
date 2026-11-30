// Instrument definitions for scripts/build-samples.mjs, one file per library group (the same
// groups as ui/libraries/). Every group file does `export default [ ...defs ]`.
//
// Common fields
//   id        instrument id (instruments/<id>.mjs, samples/<id>/, maps/<id>.mjs)
//   lib       library id from ui/libraries/<group>.mjs
//   mode      'decay' (rings out), 'sustain' (looped while held) or 'drums' (pads)
//   stereo    keep two channels (default mono)
//   release   release time in seconds written to the map
//   process   (chans, { SR, path }) => chans  applied to every decoded sample before trimming and
//             levelling (filters, e.g. the felt piano and the old-sampler treatment in pop.mjs)
//   gainDb    level offset in dB after the levelling, for textures that should sit below other
//             instruments at the same velocity (drum pads can add their own `gainDb`)
//
// Melodic (decay, sustain)
//   step      keep zone centres at least this many semitones apart
//   layers    velocity layer ids to keep, soft to loud; or a number N to take N evenly spaced
//             layers (only for numeric ids, e.g. SFZ hivel)
//   range     [lo, hi] playable MIDI range (clipped to 5 semitones around the outer zones)
//   maxLen    (midi) => seconds kept per sample
//   pick      (files, ctx) => [{ path, midi, layer, rr, files? }]   choose by file name (notes() in _util.mjs)
//   sfz       instead of pick: { file, filter?, layer? } reads zones from an SFZ file of the library.
//             Regions with trigger=attack whose CC and keyswitch conditions hold for the defaults
//             and that are the first round robin are used; `filter(region)` narrows further,
//             `layer(region)` gives the layer id (default String(hivel)). Regions that share key
//             and layer (several microphones) are mixed. See _sfz.mjs for the region fields.
//   detectCenter  [lo, hi]: centre from pitch detection, for samples not named by pitch
//   reach     semitones playable beyond the outer zones (default 5)
//   loop      { len, xf } loop length and crossfade in seconds for sustain mode (default 1.2 and 0.12);
//             noise textures want long loops with long crossfades
//   unpitched noise without pitch (textures): scripts/test-sampled.mjs skips the pitch check
//   chords    each zone is a whole chord named by its root (strummed guitars): the pitch check is
//             made on the root
//
// Drums
//   pads      [{ id, maxLen, hits: [{ files: [[path, gain], ...], layer, rr }] }]
//   preparePads   (pads, files) => pads, to fill pads from the file list
//   sfz       instead of pads: { file, filter?, pads: { [padId]: { key, maxLen?, layers?, rr?, filter? } } }
//             picks `layers` (default 2) evenly spaced velocity layers and `rr` (default 2) round
//             robins of the regions that cover `key` (MIDI number or SFZ note name)
//
// Other sources
//   load      (path, ctx) => Float32Array[]  replaces the ffmpeg decode for this instrument (for
//             paths that are not plain audio files, e.g. SF2 presets). Synchronous, ctx.channels
//             channels at 44.1 kHz. ctx: { channels, dir, files, decode(absPath, channels), cacheDir, SR }.
//             pick() gets the same ctx as second argument.
import freepats from './freepats.mjs';
import vcsl from './vcsl.mjs';
import vsco2 from './vsco2.mjs';
import karoryfer from './karoryfer.mjs';
import sfzMisc from './sfz-misc.mjs';
import ccby from './ccby.mjs';
import musescore from './musescore.mjs';
import techno from './techno.mjs';
import pop from './pop.mjs';

export default [...freepats, ...vcsl, ...vsco2, ...karoryfer, ...sfzMisc, ...ccby, ...musescore, ...techno, ...pop];
