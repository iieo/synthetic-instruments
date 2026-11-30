// Instrument definitions for ui/libraries/pop.mjs. Fields: see scripts/sample-defs/index.mjs.
import { join } from 'node:path';
import { noteToMidi } from './_util.mjs';

// ---------- filters (process hooks) ----------
// One-pole low-pass, run twice for a gentle 12 dB per octave.
function lowpass(chans, hz, SR, passes = 2) {
  const a = Math.exp((-2 * Math.PI * hz) / SR);
  for (const c of chans) for (let p = 0; p < passes; p++) { let y = 0; for (let i = 0; i < c.length; i++) { y = (1 - a) * c[i] + a * y; c[i] = y; } }
  return chans;
}

// Felt piano: the cutoff follows the note (about the eighth harmonic, 700 Hz to 3.2 kHz), so the hammer
// noise and the bright upper partials go while every note keeps its body.
const feltProcess = (chans, { SR, path }) => {
  const midi = Number(/ (\d+)\.flac/.exec(path)[1]);
  const f0 = 440 * 2 ** ((midi - 69) / 12);
  return lowpass(chans, Math.min(3200, Math.max(700, 8 * f0)), SR);
};

// Old-sampler treatment for the boom-bap kit: low-pass at 9 kHz, sample and hold at 26 kHz without
// anti-aliasing, 12-bit steps and a soft tanh saturation (the level is set again afterwards).
const dustProcess = (chans, { SR }) => {
  lowpass(chans, 9000, SR);
  const hold = SR / 26040, q = 2048, drive = 1.6;
  for (const c of chans) {
    let pk = 0;
    for (const v of c) pk = Math.max(pk, Math.abs(v));
    const g = pk > 0 ? 0.9 / pk : 1;
    let held = 0, next = 0;
    for (let i = 0; i < c.length; i++) {
      if (i >= next) { held = Math.round(c[i] * g * q) / q; next += hold; }
      c[i] = Math.tanh(drive * held) / Math.tanh(drive);
    }
  }
  return lowpass(chans, 11000, SR, 1);
};

// ---------- Headroom Piano ----------
// Samples/HEADROOM PIANO LEVEL<1-5> <CLOSE|DECCA> <midi>.flac, every third key from 21 to 108.
const HR = 'Samples/HEADROOM PIANO ';
// Zones more than three keys below `range` or above it are left out; the top three (F#7 to C8) measure an
// octave low and stay untuned, so the plain piano stops at C#7.
const headroomPick = (levels, decca, [lo, hi]) => (files) => files.flatMap((f) => {
  const m = /^Samples\/HEADROOM PIANO LEVEL(\d) CLOSE (\d+)\.flac$/.exec(f);
  if (!m || !levels.includes(m[1]) || Number(m[2]) < lo - 3 || Number(m[2]) > hi) return [];
  const close = [f, 1];
  const room = `${HR}LEVEL${m[1]} DECCA ${m[2]}.flac`;
  return [{ path: f, midi: Number(m[2]), layer: m[1], rr: '1', files: decca ? [close, [room, decca]] : [close] }];
});

// ---------- jon_s strummed guitar ----------
// Chords without third on D (50), A (45) and F (41), as the pack's SFZ maps them. Velocity picks the stroke.
const JON_ROOT = { D: 50, A: 45, F: 41 };
const strumPick = (files) => files.flatMap((f) => {
  const m = /^([DAF])chrd-no3(-soft)?(-up)?\.mp3$/.exec(f);
  if (!m) return [];
  return [{ path: f, midi: JON_ROOT[m[1]], layer: m[3] ? 'up' : m[2] ? 'soft' : 'hard', rr: '1' }];
});

// ---------- Renoise instruments ----------
// SampleData/SampleNN (F2 maj slow).flac; the minor hits are named without octave ("G min hit-fall"),
// they take the octave of the other takes of the same chord.
const stratPick = (quality) => (files) => {
  const found = [];
  for (const f of files) {
    const m = new RegExp(`^SampleData/Sample\\d+ \\(([A-G]#?) ?(\\d)? ${quality} (slow|med|fast|hit(?:-fall)?)\\)\\.flac$`).exec(f);
    if (m) found.push({ f, note: m[1], oct: m[2], layer: m[3].startsWith('hit') ? 'hit' : m[3] });
  }
  const octOf = new Map(found.filter((s) => s.oct).map((s) => [s.note, s.oct]));
  return found.map((s) => ({ path: s.f, midi: noteToMidi(`${s.note}${s.oct ?? octOf.get(s.note)}`, 60), layer: s.layer, rr: '1' }));
};

// Each power chord is played twice, meant to be panned hard left and right. Keys 52-63 ring out,
// 40-51 are palm muted; both sets have the same chords from E2 (40) to D#3 (51).
const POWER = ['E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#'];
const powerPick = (files) => files.flatMap((f) => {
  const m = /^SampleData\/Sample(\d+) \(([A-G]#?) L\)\.flac$/.exec(f);
  if (!m) return [];
  const n = Number(m[1]);
  const right = files.find((g) => g.startsWith(`SampleData/Sample${String(n + 1).padStart(2, '0')} (${m[2]} R)`));
  if (!right) throw new Error(`power-chords-di: rechte Spur zu ${f} fehlt`);
  return [{ path: `${f}|${right}`, midi: 40 + POWER.indexOf(m[2]), layer: n < 24 ? 'open' : 'mute', rr: '1' }];
});
// `left|right`: two mono files become one stereo sample.
const stereoPair = (path, ctx) => {
  const [l, r] = path.split('|').map((p) => ctx.decode(join(ctx.dir, p), 1)[0]);
  const n = Math.max(l.length, r.length);
  const pad = (x) => { const y = new Float32Array(n); y.set(x); return y; };
  return [pad(l), pad(r)];
};

const tapePick = (files) => files.filter((f) => f.endsWith('.flac')).map((f) => ({ path: f, midi: 60, layer: '1', rr: '1' }));

// ---------- Freesound (one file per pad, or a melodic zone) ----------
const one = (id, maxLen, file, extra = {}) => ({ id, maxLen, ...extra, hits: [{ files: [[`${file}.mp3`, 1]], layer: 0, rr: 0 }] });
const sonic = (name) => [`etc/samples/${name}.flac`, 1];
const layered = (id, maxLen, soft, loud) => ({ id, maxLen, hits: [{ files: [sonic(soft)], layer: 0, rr: 0 }, { files: [sonic(loud)], layer: 1, rr: 0 }] });
const single = (id, maxLen, name) => ({ id, maxLen, hits: [{ files: [sonic(name)], layer: 0, rr: 0 }] });

export default [
  { id: 'headroom-piano', lib: 'headroom-piano', mode: 'decay', step: 3, layers: ['2', '4'], range: [21, 101], release: 0.4,
    maxLen: (m) => (m < 45 ? 2.2 : m < 65 ? 1.8 : m < 85 ? 1.3 : 0.9), pick: headroomPick(['2', '4'], 0.4, [21, 101]) },
  { id: 'felt-piano', lib: 'headroom-piano', mode: 'decay', step: 3, layers: ['1', '2'], range: [28, 96], release: 0.5,
    maxLen: (m) => (m < 50 ? 2.0 : m < 72 ? 1.7 : 1.3), pick: headroomPick(['1', '2'], 0, [28, 96]), process: feltProcess },
  { id: 'strum-guitar', lib: 'jon-s-acoustic-guitar', mode: 'decay', step: 1, layers: ['up', 'soft', 'hard'], range: [36, 57], release: 0.15,
    maxLen: () => 3.5, pick: strumPick, reach: 7, chords: true },
  { id: 'strat-chords-major', lib: 'robohymn-strat-major', mode: 'decay', step: 2, layers: ['med', 'fast', 'hit'], range: [38, 56], release: 0.12,
    maxLen: () => 2.8, pick: stratPick('maj'), chords: true },
  { id: 'strat-chords-minor', lib: 'robohymn-strat-minor', mode: 'decay', step: 2, layers: ['med', 'fast', 'hit'], range: [38, 56], release: 0.12,
    maxLen: () => 2.8, pick: stratPick('min'), chords: true },
  { id: 'power-chords-di', lib: 'carbonthief-power-chords', mode: 'decay', stereo: true, step: 2, layers: ['mute', 'open'], range: [36, 56], release: 0.1,
    maxLen: () => 2.6, pick: powerPick, load: stereoPair, chords: true },
  { id: 'crowd-choir-ah', lib: 'freesound-cc0-pop', mode: 'sustain', step: 1, layers: ['2', '1'], range: [46, 60], release: 0.5, reach: 7,
    maxLen: () => 5, loop: { len: 2.5, xf: 0.4 },
    pick: () => [1, 2].map((n) => ({ path: `choir-ah-${n}.mp3`, midi: 53, layer: String(n), rr: '1' })) },
  { id: 'crowd-choir-oh', lib: 'freesound-cc0-pop', mode: 'sustain', step: 1, layers: ['2', '1'], range: [46, 60], release: 0.5, reach: 7,
    maxLen: () => 5, loop: { len: 2.5, xf: 0.4 },
    pick: () => [1, 2].map((n) => ({ path: `choir-o-${n}.mp3`, midi: 53, layer: String(n), rr: '1' })) },
  { id: 'vocal-chops', lib: 'freesound-cc0-pop', mode: 'drums', pads: [
    one('hey', 0.9, 'vox-hey'),
    one('yeah', 1.2, 'vox-yeah'),
    one('yeahLong', 2.0, 'vox-yeah-long'),
    one('oh', 1.0, 'vox-oh'),
    one('ohFemale', 0.6, 'vox-oh-female'),
    one('woo', 1.4, 'vox-woo'),
    one('wooHoo', 1.3, 'vox-woohoo'),
    one('wooMale', 1.4, 'vox-woo-male'),
    one('ha', 0.8, 'vox-ha'),
  ] },
  { id: 'crowd-shouts', lib: 'freesound-cc0-pop', mode: 'drums', pads: [
    one('heyGroup', 0.7, 'crowd-hey'),
    one('heyGroup2', 0.9, 'crowd-hey-2'),
    one('bigHey', 1.2, 'crowd-big-hey'),
    one('cheerShort', 3.0, 'crowd-cheer-short'),
    one('surprise', 2.8, 'crowd-surprise'),
    one('cheer', 5.0, 'crowd-cheer'),
    one('applause', 5.0, 'crowd-applause'),
    one('snaps', 3.0, 'crowd-snaps'),
    one('airhorn', 1.7, 'airhorn'),
    one('airhornLong', 3.2, 'airhorn-long'),
  ] },
  { id: 'foley-kit', lib: 'freesound-cc0-pop', mode: 'drums', pads: [
    one('liftDing', 1.5, 'fx-lift-ding'),
    one('serviceBell', 2.5, 'fx-bell'),
    one('heartbeat', 0.9, 'fx-heartbeat'),
    one('keys', 2.2, 'fx-keys'),
    one('keyDrop', 0.5, 'fx-key-drop'),
    one('paper', 2.2, 'fx-paper'),
    one('page', 0.5, 'fx-page'),
    one('cork', 0.6, 'fx-cork'),
    one('bottlePop', 0.2, 'fx-bottle-pop'),
    one('clink', 0.8, 'fx-clink'),
    one('bottleTable', 0.9, 'fx-bottle-table'),
    one('door', 2.0, 'fx-door'),
    one('register', 1.5, 'fx-register'),
    one('snap', 0.4, 'fx-snap'),
    one('thud', 1.0, 'fx-impact'),
  ] },
  { id: 'vinyl-crackle', lib: 'freesound-cc0-pop', mode: 'sustain', step: 1, layers: ['dust', 'crackle'], range: [48, 72], release: 0.4, reach: 12,
    maxLen: () => 8, loop: { len: 6, xf: 1 }, unpitched: true, gainDb: -10,
    pick: () => [{ path: 'vinyl-dust.mp3', midi: 60, layer: 'dust', rr: '1' }, { path: 'vinyl-crackle.mp3', midi: 60, layer: 'crackle', rr: '1' }] },
  { id: 'tape-hiss', lib: 'remsky-tape-noise', mode: 'sustain', stereo: true, step: 1, layers: ['1'], range: [48, 72], release: 0.4, reach: 12,
    maxLen: () => 8, loop: { len: 6, xf: 1 }, unpitched: true, gainDb: -14, pick: tapePick },
  // Sonic Pi etc/samples: the drum_* recordings (menegass) are an acoustic kit in soft and hard takes.
  { id: 'boom-bap-kit', lib: 'sonic-pi-samples', mode: 'drums', process: dustProcess, pads: [
    layered('kick', 0.6, 'drum_bass_soft', 'drum_bass_hard'),
    single('kickHeavy', 0.4, 'drum_heavy_kick'),
    layered('snare', 0.5, 'drum_snare_soft', 'drum_snare_hard'),
    single('snare2', 0.5, 'sn_dolf'),
    single('hihatClosed', 0.25, 'drum_cymbal_closed'),
    single('hihatPedal', 0.3, 'drum_cymbal_pedal'),
    single('hihatOpen', 1.2, 'drum_cymbal_open'),
    single('snap', 0.3, 'perc_snap2'),
  ] },
];
