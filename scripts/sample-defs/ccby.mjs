// Instrument definitions for ui/libraries/ccby.mjs. Fields: see scripts/sample-defs/index.mjs.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { notes } from './_util.mjs';

const MTG = 'MTG Solo Saxophones/MTG ';
const mtgSax = (id, name, prefix, layers, range) => ({
  id, lib: 'mtg-solo-sax', mode: 'sustain', step: 3, layers, range, release: 0.12, maxLen: () => 1.6,
  sfz: { file: `${MTG}${name} Sax.sfz`, filter: (r) => new RegExp(`/${prefix}_[pmf]_\\d+\\.flac$`).test(r.sample) },
});

// DRSKit: every hit is a set of mono microphone files (<n>-<piece>-<mic>.flac), numbered soft to loud.
// The build mixes files into the same channels only, so drsLoad pans the microphones itself (positions
// as seen by the drummer, close to the defaults of the library's stereo SFZ).
const DRS = 'DrumGizmo/DRSKit/Samples/';
const PAN = { Kdrum_front: 0, Kdrum_back: 0, Snare_top: 0, Snare_bottom: 0, Hihat: -0.4, Tom1: -0.2, Tom2: 0.2, Tom3: 0.6, Ride: 0.4, OHL: -0.8, OHR: 0.8, AmbL: -1, AmbR: 1 };
const ROOM = [['OHL', 0.7], ['OHR', 0.7], ['AmbL', 0.35], ['AmbR', 0.35]];
const MIX = {
  kick: [['Kdrum_front', 1], ['Kdrum_back', 0.6], ['OHL', 0.4], ['OHR', 0.4], ['AmbL', 0.25], ['AmbR', 0.25]],
  snare: [['Snare_top', 1], ['Snare_bottom', 0.4], ...ROOM],
  tom1: [['Tom1', 1], ...ROOM], tom2: [['Tom2', 1], ...ROOM], tom3: [['Tom3', 1], ...ROOM],
  hihat: [['Hihat', 0.4], ...ROOM],
  ride: [['Ride', 0.3], ...ROOM],
  cymbal: [['OHL', 1], ['OHR', 1], ['AmbL', 0.4], ['AmbR', 0.4]],
};

function drsPads() {
  // `layers`: hit numbers per velocity layer (soft to loud), each list gives the round robins.
  const pad = (id, piece, mix, layers, maxLen) => ({ id, maxLen,
    hits: layers.flatMap((nums, layer) => nums.map((n, rr) => ({ files: [`${DRS}${piece}/${n}-${piece}-{${MIX[mix].map((m) => m[0]).join(',')}}.flac`], layer, rr }))) });
  return [
    pad('kick', 'Kdrum_without_contact', 'kick', [[13, 14], [23, 24]], 0.7),
    pad('snare', 'Snare', 'snare', [[30, 31], [48, 49]], 0.8),
    pad('rim', 'Snare_rim', 'snare', [[5, 6], [9, 10]], 0.6),
    pad('hihatClosed', 'Hihat_closed', 'hihat', [[10, 11], [17, 18]], 0.4),
    pad('hihatPedal', 'Hihat_foot', 'hihat', [[4, 5], [7, 8]], 0.4),
    pad('hihatHalf', 'Hihat_semi_open', 'hihat', [[7, 8], [12, 13]], 0.9),
    pad('hihatOpen', 'Hihat_open', 'hihat', [[8, 9], [13, 14]], 1.2),
    pad('tomHigh', 'Tom1', 'tom1', [[13, 14], [23, 24]], 0.9),
    pad('tomMid', 'Tom2', 'tom2', [[10, 11], [17, 18]], 1.0),
    pad('tomLow', 'Tom3', 'tom3', [[10, 11], [17, 18]], 1.1),
    pad('ride', 'Ride_tip', 'ride', [[6], [11]], 1.8),
    pad('rideBell', 'Ride_tip_bell', 'ride', [[6], [10]], 1.6),
    pad('crash', 'Crash_left_tip', 'cymbal', [[5], [9]], 2.0),
    pad('crash2', 'Crash_right_tip', 'cymbal', [[5], [9]], 2.0),
  ];
}

// Resolves `<dir>/<n>-<piece>-{micA,micB}.flac`: each file is read from the partial clone (git fetches
// the blob on demand), decoded mono, gain from MIX and constant-power panned into two channels.
function drsLoad(path, ctx) {
  const m = /^(.*)\{([^}]+)\}\.flac$/.exec(path);
  if (!m) throw new Error(`drs-drums: unerwarteter Pfad ${path}`);
  const piece = path.split('/').slice(-2)[0];
  const mix = MIX[mixOf(piece)];
  const gainOf = new Map(mix);
  let out = null;
  for (const mic of m[2].split(',')) {
    const rel = `${m[1]}${mic}.flac`;
    const abs = join(ctx.cacheDir, rel);
    if (!existsSync(abs)) {
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, execFileSync('git', ['-C', ctx.dir, 'cat-file', 'blob', `HEAD:${rel}`], { maxBuffer: 1 << 28 }));
    }
    const [x] = ctx.decode(abs, 1);
    const a = ((PAN[mic] + 1) * Math.PI) / 4, g = gainOf.get(mic);
    const gl = Math.cos(a) * g * Math.SQRT2, gr = Math.sin(a) * g * Math.SQRT2;
    if (!out) out = [new Float32Array(x.length), new Float32Array(x.length)];
    if (x.length > out[0].length) out = out.map((c) => { const n = new Float32Array(x.length); n.set(c); return n; });
    for (let i = 0; i < x.length; i++) { out[0][i] += x[i] * gl; out[1][i] += x[i] * gr; }
  }
  return out;
}

function mixOf(piece) {
  if (piece.startsWith('Kdrum')) return 'kick';
  if (piece.startsWith('Snare')) return 'snare';
  if (piece.startsWith('Tom')) return piece.toLowerCase();
  if (piece.startsWith('Hihat')) return 'hihat';
  if (piece.startsWith('Ride')) return 'ride';
  return 'cymbal';
}

// The Wurlitzer layers were sampled at different keys. Keep the mp grid (without B4, so that C#5 with
// both layers survives the thinning) and ff only where mp exists, so every zone answers soft playing alike.
function wurliPick(list) {
  const mp = new Set(list.filter((s) => s.layer === 'mp' && !s.path.endsWith('/b4mp.flac')).map((s) => s.midi));
  return list.filter((s) => mp.has(s.midi) && (s.layer !== 'mp' || !s.path.endsWith('/b4mp.flac')));
}

export default [
  { id: 'jrhodes-epiano', lib: 'jrhodes3d', mode: 'decay', step: 3, layers: ['4', '2'], range: [28, 103], release: 0.3,
    maxLen: (m) => (m < 50 ? 2.6 : m < 70 ? 1.9 : 1.3),
    pick: (files) => notes(files, 'jRhodes3d-mono/', /^A_\d+__(?<note>[A-G]\d)_(?<layer>\d)\.flac$/, 60) },
  { id: 'cp80-epiano', lib: 'sullivan-epianos', mode: 'decay', step: 4, layers: ['MP', 'FF'], range: [28, 103], release: 0.25,
    maxLen: (m) => (m < 50 ? 2.0 : m < 72 ? 1.3 : 0.9),
    pick: (files) => notes(files, 'CP80/Samples/', /^\d{3}-(?<note>[A-G]#?\d)-(?<layer>PP|MP|F|FF)\.flac$/, 60) },
  { id: 'pianet-epiano', lib: 'sullivan-epianos', mode: 'decay', step: 4, layers: ['P', 'FF'], range: [29, 89], release: 0.12,
    maxLen: (m) => (m < 60 ? 1.5 : 1.0),
    pick: (files) => notes(files, 'Pianet T/Samples/', /^\d+_(?<note>[A-G]#?\d)_(?<layer>P|FF)\.flac$/, 60) },
  { id: 'wurli-epiano', lib: 'sullivan-epianos', mode: 'decay', step: 4, layers: ['mp', 'ff'], range: [33, 96], release: 0.2,
    maxLen: (m) => (m < 55 ? 2.2 : m < 72 ? 1.8 : 1.3),
    pick: (files) => wurliPick(notes(files, 'Wurlitzer EP200/Samples/', /^(?<note>[a-g]b?\d)(?<layer>pp|mp|f|ff)\.flac$/, 60)) },
  { id: 'salamander-piano', lib: 'salamander-grand', mode: 'decay', step: 3, layers: ['8', '14'], range: [21, 108], release: 0.35,
    maxLen: (m) => (m < 45 ? 2.0 : m < 65 ? 1.6 : m < 85 ? 1.2 : 0.9),
    pick: (files) => notes(files, 'Samples/', /^(?<note>[A-G]#?\d)v(?<layer>\d+)\.flac$/, 60) },
  mtgSax('mtg-soprano-sax', 'Soprano', 'sop', ['100', '127'], [56, 88]),
  mtgSax('mtg-tenor-sax', 'Tenor', 'ten', ['100', '127'], [44, 76]),
  mtgSax('mtg-baritone-sax', 'Baritone', 'bar', ['85', '127'], [36, 69]),
  { id: 'drs-drums', lib: 'drumgizmo-drskit', mode: 'drums', stereo: true, pads: drsPads(), load: drsLoad },
];
