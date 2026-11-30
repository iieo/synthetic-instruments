// Song analysis against the anti-generic checklist. Pure: a flattened song in, measurements and hints out.
import { ticksPerBeat } from '../model/time';
import { TICKS_PER_STEP, type Project } from '../model/types';
import { identifyChord } from './harmony';
import { pitchClass } from './theory';
import { CHORD_SAMPLES } from '../ai/playHints';

export type TrackRole = 'drums' | 'bass' | 'chords' | 'lead' | 'other';

export interface SongEvent { t: number; len: number; midi: number; vel: number }
export interface SongChannel { id: string; name: string; role: TrackRole; events: SongEvent[]; instrument?: string }
export interface SongSection { name: string; startBar: number; bars: number; signature: string }
/** A section of the stored song brief, placed by its bar count. */
export interface BriefSection { name: string; startBar: number; bars: number; energy: number }

export interface FlatSong {
  barTicks: number;
  beatTicks: number;
  bars: number;
  channels: SongChannel[];
  sections: SongSection[];
  /** Automation clips as [start, end) in ticks. */
  automation: [number, number][];
  /** True when there is no arrangement and the current pattern was looped once instead. */
  patternOnly: boolean;
  /** Form of the song brief with energy values, when the project has one. */
  brief: BriefSection[];
}

export interface ChannelInfo { id: string; name: string; pad: boolean; drum: boolean; /** Instrument id; flattenSong fills it from the project. */ instrument?: string }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const std = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Onsets closer than this many ticks count as one strummed chord. */
const STRUM_TICKS = 15;
const CHORD_INSTRUMENTS = new Set([...Object.keys(CHORD_SAMPLES), 'chord-stab']);
const MELODY_NAME = /gesangsmelodie|vocal ?melod/i;
const LEAD_NAME = /gesang|vocal|melodie|melody|lead|hook|solo|riff|topline/i;
const BASS_NAME = /bass|808|\bsub\b/i;
const CHORD_NAME = /akkord|chord|\bpad|fläche|strum|rhythm|stab|keys|orgel|organ|comp\b/i;
/** Played electric basses: below A1 their fundamental turns to mud, unlike an 808 or a synth sub. */
const ELECTRIC_BASS = /^(bass|fp-electric-bass|swagbass|growlybass|babyblue-bass|ergo-bass|gm-fretless-bass|gm-slap-bass)$/;
const A1 = 33;
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Groups events whose onsets lie within STRUM_TICKS of the group's first onset. */
function onsetGroups(events: SongEvent[]): SongEvent[][] {
  const sorted = [...events].sort((a, b) => a.t - b.t);
  const out: SongEvent[][] = [];
  for (const e of sorted) {
    const g = out[out.length - 1];
    if (g && e.t - g[0].t <= STRUM_TICKS) g.push(e);
    else out.push([e]);
  }
  return out;
}

/**
 * Assigns roles: pad/drum channels are drums; chord-sample instruments are chords; the vocal melody
 * channel and channels named like a role take that role; the rest by register and polyphony.
 */
export function classifyChannels(infos: ChannelInfo[], events: Record<string, SongEvent[]>): Record<string, TrackRole> {
  const roles: Record<string, TrackRole> = {};
  const pitched: { id: string; avg: number; poly: number; pitches: number; n: number }[] = [];
  for (const c of infos) {
    const ev = events[c.id] ?? [];
    if (!ev.length) continue;
    if (c.pad || c.drum) { roles[c.id] = 'drums'; continue; }
    if (c.instrument && CHORD_INSTRUMENTS.has(c.instrument)) { roles[c.id] = 'chords'; continue; }
    if (MELODY_NAME.test(c.name) || LEAD_NAME.test(c.name)) { roles[c.id] = 'lead'; continue; }
    if (BASS_NAME.test(c.name)) { roles[c.id] = 'bass'; continue; }
    if (CHORD_NAME.test(c.name)) { roles[c.id] = 'chords'; continue; }
    pitched.push({ id: c.id, avg: mean(ev.map((e) => e.midi)), poly: ev.length / onsetGroups(ev).length, pitches: new Set(ev.map((e) => e.midi)).size, n: ev.length });
  }
  const has = (r: TrackRole) => Object.values(roles).includes(r);
  for (const c of pitched.filter((p) => p.poly >= 1.8)) roles[c.id] = 'chords';
  const mono = pitched.filter((p) => !roles[p.id]);
  const low = [...mono].sort((a, b) => a.avg - b.avg)[0];
  if (low && low.avg < 52 && !has('bass')) roles[low.id] = 'bass';
  // The lead is the highest line that actually moves (a siren or a drone on one pitch is not a melody).
  const rest = mono.filter((p) => !roles[p.id]).sort((a, b) => b.avg - a.avg);
  const high = rest.find((p) => p.n >= 8 && p.pitches >= 3) ?? rest[0];
  if (high && !has('lead')) roles[high.id] = 'lead';
  for (const p of pitched) roles[p.id] ??= 'other';
  return roles;
}

/**
 * Flattens the arrangement: every pattern clip's notes and steps in song time. Without clips the
 * pattern `fallbackPattern` counts as an 8 bar loop (two passes at least) so loop metrics still work.
 */
export function flattenSong(p: Project, infos: ChannelInfo[], patternTicks: (id: string) => number, barTicks: number, fallbackPattern: string | null): FlatSong {
  const events: Record<string, SongEvent[]> = {};
  const push = (ch: string, e: SongEvent) => (events[ch] ??= []).push(e);
  const mutedTracks = new Set(p.playlist.tracks.filter((t) => t.mute).map((t) => t.id));
  let clips = p.playlist.clips.filter((c) => c.kind === 'pattern' && !c.mute && !mutedTracks.has(c.trackId)) as Extract<Project['playlist']['clips'][number], { kind: 'pattern' }>[];
  const patternOnly = !clips.length;
  if (patternOnly && fallbackPattern) {
    const len = patternTicks(fallbackPattern);
    const passes = Math.max(2, Math.ceil((8 * barTicks) / len));
    clips = Array.from({ length: passes }, (_, i) => ({ id: `loop${i}`, kind: 'pattern' as const, trackId: '', start: i * len, length: len, offset: 0, patternId: fallbackPattern }));
  }
  const chan = new Map(p.channels.map((c) => [c.id, c]));
  for (const clip of clips) {
    const pat = p.patterns.find((x) => x.id === clip.patternId);
    if (!pat) continue;
    const len = patternTicks(pat.id);
    for (const [chId, d] of Object.entries(pat.data)) {
      const c = chan.get(chId);
      if (!c || c.mute) continue;
      for (let loop = clip.offset - (clip.offset % len); loop < clip.offset + clip.length; loop += len) {
        const place = (t: number, l: number, midi: number, vel: number) => {
          const at = loop + t;
          if (at < clip.offset || at >= clip.offset + clip.length) return;
          push(chId, { t: clip.start + at - clip.offset, len: l, midi, vel });
        };
        d.steps.forEach((s, i) => { if (s.on) place(i * TICKS_PER_STEP, TICKS_PER_STEP, s.midi ?? c.rootMidi, s.velocity); });
        for (const n of d.notes) if (!n.mute && !n.slide) place(n.start, n.length, n.midi, n.velocity);
      }
    }
  }
  const end = clips.reduce((m, c) => Math.max(m, c.start + c.length), 0);
  const bars = Math.max(1, Math.ceil(end / barTicks));
  // Sections: runs of bars with the same set of active patterns.
  const sigs: string[] = [];
  for (let b = 0; b < bars; b++) {
    const t0 = b * barTicks, t1 = t0 + barTicks;
    const ids = [...new Set(clips.filter((c) => c.start < t1 && c.start + c.length > t0).map((c) => c.patternId))].sort();
    sigs.push(ids.join('+'));
  }
  const name = (sig: string) => sig ? sig.split('+').map((id) => p.patterns.find((x) => x.id === id)?.name ?? id).join(' + ') : 'Stille';
  const sections: SongSection[] = [];
  sigs.forEach((s, b) => {
    const last = sections[sections.length - 1];
    if (last && last.signature === s && !patternOnly) last.bars++;
    else if (last && patternOnly) last.bars++;
    else sections.push({ name: name(s), startBar: b + 1, bars: 1, signature: s });
  });
  infos = infos.map((c) => (c.instrument ? c : { ...c, instrument: chan.get(c.id)?.instrumentId }));
  const roles = classifyChannels(infos, events);
  let at = 1;
  const brief: BriefSection[] = (p.songBrief?.form.sections ?? []).map((s) => { const x = { name: s.name, startBar: at, bars: s.bars, energy: s.energy }; at += s.bars; return x; });
  const automation = p.playlist.clips.filter((c) => c.kind === 'automation' && !c.mute).map((c) => [c.start, c.start + c.length] as [number, number]);
  return {
    barTicks, beatTicks: ticksPerBeat(p.timeSig), bars, sections, automation, patternOnly, brief,
    channels: infos.filter((c) => events[c.id]?.length).map((c) => ({ id: c.id, name: c.name, role: roles[c.id] ?? 'other', events: events[c.id].sort((a, b) => a.t - b.t || a.midi - b.midi), ...(c.instrument ? { instrument: c.instrument } : {}) })),
  };
}

export interface EnergyPoint { name: string; energy: number; density: number }

export interface SongMetrics {
  bars: number;
  sections: { name: string; startBar: number; bars: number; notesPerBar: number }[];
  /** Share of 8 bar blocks that differ from the block before. */
  change8: number;
  /** Longest stretch without any change in the bar content, in bars. */
  longestStatic: number;
  melody: { channel: string; range: number; leaps: number; repeats: number; directionChanges: number; climaxBar: number; restShare: number } | null;
  chordToneShare: number | null;
  /** Count of chord onsets with close intervals (< 7 semitones) below C3 (MIDI 48). */
  lowChordMud: number;
  /** Number of distinct chords identified across chord tracks. */
  uniqueChords: number;
  syncopation: Record<string, number>;
  velocityStd: Record<string, number>;
  missingTransitions: number[];
  /** Brief sections whose note density does not follow their energy (higher energy, not denser). */
  energyMismatches: { low: EnergyPoint; high: EnergyPoint[] }[];
  /** The song stops in the middle of its groove: no final hit, no thinning, no fade in the last bar. */
  noEnding: { section: string } | null;
  /** Electric bass channels whose median note lies below A1. */
  lowBass: { channel: string; median: number }[];
}

/** Content fingerprint of one bar over all channels (relative positions, pitches, rounded velocity). */
function barPrint(song: FlatSong, b: number): string {
  const t0 = b * song.barTicks, t1 = t0 + song.barTicks;
  return song.channels.map((c) => c.id + ':' + c.events.filter((e) => e.t >= t0 && e.t < t1).map((e) => `${e.t - t0}/${e.midi}`).join(',')).join('|');
}

export function measureSong(song: FlatSong): SongMetrics {
  const { barTicks, bars } = song;
  const prints = Array.from({ length: bars }, (_, b) => barPrint(song, b));
  let longest = 1, run = 1;
  // A repeating 1, 2 or 4 bar loop counts as static too: compare against the bar 4 back when possible.
  for (let b = 1; b < bars; b++) {
    const same = prints[b] === prints[b - 1] || (b >= 2 && prints[b] === prints[b - 2]) || (b >= 4 && prints[b] === prints[b - 4]);
    run = same ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const blocks: string[] = [];
  for (let b = 0; b < bars; b += 8) blocks.push(prints.slice(b, b + 8).join('#'));
  const change8 = blocks.length > 1 ? blocks.slice(1).filter((x, i) => x !== blocks[i]).length / (blocks.length - 1) : 1;

  const allEvents = song.channels.flatMap((c) => c.events);
  const sections = song.sections.map((s) => {
    const t0 = (s.startBar - 1) * barTicks, t1 = t0 + s.bars * barTicks;
    return { name: s.name, startBar: s.startBar, bars: s.bars, notesPerBar: Math.round((allEvents.filter((e) => e.t >= t0 && e.t < t1).length / s.bars) * 10) / 10 };
  });

  const lead = song.channels.find((c) => c.role === 'lead' && MELODY_NAME.test(c.name)) ?? song.channels.find((c) => c.role === 'lead');
  let melody: SongMetrics['melody'] = null;
  let chordToneShare: number | null = null;
  if (lead && lead.events.length >= 4) {
    const line = topLine(lead.events);
    const midis = line.map((e) => e.midi);
    const ints = midis.slice(1).map((m, i) => m - midis[i]);
    let dirChanges = 0, lastDir = 0;
    for (const d of ints) { const s = Math.sign(d); if (s && lastDir && s !== lastDir) dirChanges++; if (s) lastDir = s; }
    const top = Math.max(...midis);
    const activeSpan = Math.max(barTicks, (line[line.length - 1].t + line[line.length - 1].len) - line[0].t);
    let sounded = 0;
    let curEnd = line[0].t;
    for (const e of line) {
      const s = Math.max(e.t, curEnd);
      const en = e.t + e.len;
      if (en > s) { sounded += en - s; curEnd = en; }
    }
    const restShare = Math.max(0, Math.min(1, 1 - sounded / activeSpan));
    melody = {
      channel: lead.name,
      range: top - Math.min(...midis),
      leaps: ints.length ? ints.filter((d) => Math.abs(d) > 4).length / ints.length : 0,
      repeats: ints.length ? ints.filter((d) => d === 0).length / ints.length : 0,
      directionChanges: ints.length ? dirChanges / ints.length : 0,
      climaxBar: Math.floor(line[midis.indexOf(top)].t / barTicks) + 1,
      restShare,
    };
    const harm = song.channels.filter((c) => c.role === 'chords' || c.role === 'bass');
    if (harm.length) {
      const beat = song.beatTicks || barTicks / 4;
      let hit = 0, total = 0;
      for (const e of line) {
        if (e.t % beat !== 0) continue;
        const sounding = harm.flatMap((c) => c.events.filter((h) => h.t <= e.t && h.t + h.len > e.t)).map((h) => h.midi);
        if (sounding.length < 2) continue;
        const chord = identifyChord(sounding);
        const pcs = new Set(chord ? chord.intervals.map((i) => pitchClass(chord.root + i)) : sounding.map(pitchClass));
        total++;
        if (pcs.has(pitchClass(e.midi))) hit++;
      }
      chordToneShare = total >= 4 ? hit / total : null;
    }
  }

  const syncopation: Record<string, number> = {};
  const velocityStd: Record<string, number> = {};
  const beatGrid = song.beatTicks || barTicks / 4;
  for (const c of song.channels) {
    if (c.events.length < 8) continue;
    const onsets = [...new Set(c.events.map((e) => e.t))];
    syncopation[c.name] = onsets.filter((t) => t % beatGrid !== 0).length / onsets.length;
    velocityStd[c.name] = Math.round(std(c.events.map((e) => e.vel)) * 1000) / 1000;
  }

  // Low-register chord mud (close intervals < 7 semitones below C3) & harmonic variety
  let lowChordMud = 0;
  const chordNames = new Set<string>();
  for (const c of song.channels.filter((x) => x.role === 'chords')) {
    for (const midis of onsetGroups(c.events).map((g) => g.map((e) => e.midi))) {
      if (midis.length < 2) continue;
      const sorted = [...midis].sort((a, b) => a - b);
      if (sorted[0] < 48 && sorted[1] - sorted[0] < 7) lowChordMud++;
      const ch = identifyChord(sorted);
      if (ch) chordNames.add(ch.name);
    }
  }
  const uniqueChords = chordNames.size;

  const missingTransitions: number[] = [];
  if (!song.patternOnly) {
    for (const s of song.sections.slice(1)) {
      const b = s.startBar - 1; // 0-based first bar of the new section
      if (b < 2) continue;
      const t = b * barTicks;
      const auto = song.automation.some(([a, z]) => a < t + barTicks && z > t - 2 * barTicks);
      const lastBarDiffers = prints[b - 1] !== prints[b - 2];
      const silenceBefore = !allEvents.some((e) => e.t >= t - barTicks / 4 && e.t < t);
      if (!auto && !lastBarDiffers && !silenceBefore) missingTransitions.push(s.startBar);
    }
  }
  const density = (startBar: number, n: number) => {
    const t0 = (startBar - 1) * barTicks, t1 = t0 + n * barTicks;
    return Math.round((allEvents.filter((e) => e.t >= t0 && e.t < t1).length / Math.max(1, n)) * 10) / 10;
  };
  const energyMismatches: SongMetrics['energyMismatches'] = [];
  const briefBars = song.brief.reduce((n, s) => n + s.bars, 0);
  if (!song.patternOnly && song.brief.length >= 2 && bars >= briefBars * 0.75) {
    const secs: EnergyPoint[] = song.brief.filter((s) => s.startBar <= bars).map((s) => ({ name: s.name, energy: s.energy, density: density(s.startBar, Math.min(s.bars, bars - s.startBar + 1)) }));
    // A section planned at least 2 energy steps lower must be clearly sparser. Repeats of the same part are not compared.
    for (const lo of secs) {
      if (lo.density <= 0 || energyMismatches.some((m) => m.low.name === lo.name && m.low.energy === lo.energy)) continue;
      const high = secs.filter((hi) => hi.name !== lo.name && hi.energy - lo.energy >= 2 && hi.density < lo.density * 1.15)
        .filter((hi, i, xs) => xs.findIndex((x) => x.name === hi.name) === i);
      if (high.length) energyMismatches.push({ low: lo, high });
    }
    energyMismatches.sort((a, b) => b.high.length - a.high.length);
    energyMismatches.splice(3);
  }

  let noEnding: SongMetrics['noEnding'] = null;
  if (!song.patternOnly && bars >= 8) {
    const lastSec = song.brief.length && bars >= briefBars * 0.75 ? song.brief[song.brief.length - 1].name : song.sections[song.sections.length - 1]?.name ?? '';
    const t0 = (bars - 1) * barTicks;
    const last = allEvents.filter((e) => e.t >= t0);
    const lateHalf = last.filter((e) => e.t >= t0 + barTicks / 2).length;
    const before = density(Math.max(1, bars - 4), Math.min(4, bars - 1));
    const faded = song.automation.some(([a, z]) => z > t0 - barTicks && a < t0 + barTicks);
    if (lateHalf > 0 && last.length > before * 0.5 && !faded) noEnding = { section: lastSec };
  }
  const lowBass: SongMetrics['lowBass'] = [];
  for (const c of song.channels) {
    if (!c.instrument || !ELECTRIC_BASS.test(c.instrument) || c.events.length < 4) continue;
    const sorted = c.events.map((e) => e.midi).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    if (median < A1) lowBass.push({ channel: c.name, median });
  }
  return { bars, sections, change8, longestStatic: longest, melody, chordToneShare, lowChordMud, uniqueChords, syncopation, velocityStd, missingTransitions, energyMismatches, noEnding, lowBass };
}

/** Highest note per onset: the melody line of a channel that may play chords. */
function topLine(events: SongEvent[]): SongEvent[] {
  const by = new Map<number, SongEvent>();
  for (const e of events) { const x = by.get(e.t); if (!x || e.midi > x.midi) by.set(e.t, e); }
  return [...by.values()].sort((a, b) => a.t - b.t);
}

/** German hints in musician's language, worst first. Each names a concrete next step with our tools. */
export function songHints(m: SongMetrics, song: FlatSong): string[] {
  const out: string[] = [];
  if (!song.channels.length) return ['Keine Noten oder Steps gefunden.'];
  if (song.patternOnly) out.push('Noch kein Arrangement in der Playlist: gemessen wurde das aktuelle Pattern als Loop. Für Form und Übergänge erst Teile in die Playlist setzen (arrange).');
  if (!song.patternOnly && m.bars >= 16 && m.change8 < 0.75) out.push(`Nur ${pct(m.change8)} der 8-Takt-Blöcke unterscheiden sich vom vorigen. Alle 8 Takte sollte etwas kommen oder gehen: Layer an/aus, Fill, Variation (transform_motif, drum_fill).`);
  if (m.longestStatic >= 16) out.push(`${m.longestStatic} Takte am Stück ohne Veränderung. Spätestens nach 8 Takten eine Variation, einen Fill oder einen Wechsel der Instrumentierung einbauen.`);
  if (m.missingTransitions.length) out.push(`Übergang fehlt vor Takt ${m.missingTransitions.join(', ')}: kein Fill, keine Automation, keine Pause. drum_fill im letzten Takt oder build_up davor setzen.`);
  if (!song.patternOnly && m.sections.length >= 3) {
    const d = m.sections.map((s) => s.notesPerBar).filter((x) => x > 0);
    if (d.length >= 3 && Math.max(...d) / Math.max(0.1, Math.min(...d)) < 1.3) out.push('Alle Teile sind etwa gleich dicht. Die Strophe ausdünnen oder den Chorus/Drop dichter machen, damit eine Energiekurve entsteht.');
  }
  for (const x of m.energyMismatches) {
    const hi = x.high.map((h) => `${h.name} (Energie ${h.energy}, ${h.density})`).join(', ');
    out.push(`Die Dichte folgt nicht der Energie aus dem Brief: ${x.low.name} (Energie ${x.low.energy}) hat ${x.low.density} Noten pro Takt, nicht klar weniger als ${hi}. ${x.low.name} ausdünnen (Hats in Achteln, Gitarre gedämpft oder seltener, Bass länger, ein Instrument raus) oder ${x.high.map((h) => h.name).join(' und ')} dichter machen (16tel-Hats, offene Akkorde, zusätzliche Stimme, Crash).`);
  }
  if (m.noEnding) out.push(`Der Song hört mitten im Groove auf${m.noEnding.section ? ` (${m.noEnding.section})` : ''}: kein Schlussschlag, kein Ausdünnen, kein Fade. Im letzten Takt einen Schlussakkord mit Crash auf der Eins setzen und danach Stille, oder die letzten Takte ausdünnen bzw. per Automation ausblenden.`);
  const mel = m.melody;
  if (mel) {
    if (mel.range < 5) out.push(`Die Melodie in ${mel.channel} bewegt sich nur über ${mel.range} Halbtöne. Für eine Hook eine Spanne von etwa einer Oktave anpeilen, mit einem klaren Gipfelton.`);
    if (mel.range > 19) out.push(`Die Melodie in ${mel.channel} spannt ${mel.range} Halbtöne, das ist schwer singbar. Sprünge enger fassen oder Oktavlage wechseln.`);
    if (mel.repeats > 0.5) out.push(`${pct(mel.repeats)} der Melodieschritte wiederholen denselben Ton. Mehr Kontur: Schritte und ein, zwei Sprünge, Richtung wechseln.`);
    if (mel.leaps > 0.45) out.push(`${pct(mel.leaps)} der Intervalle sind Sprünge über eine große Terz. Nach Sprüngen schrittweise in Gegenrichtung zurückführen.`);
    if (mel.leaps === 0 && mel.range >= 3) out.push('Die Melodie hat keinen einzigen Sprung. Ein Quart- oder Sextsprung auf dem Gipfelton macht die Hook merkbarer.');
    if (mel.restShare < 0.08) out.push(`Die Melodie in ${mel.channel} hat kaum Pausen (${pct(mel.restShare)} Atemraum). Kurze Phrasen-Pausen (mind. ein Vierteltakt) lassen die Hook atmen.`);
  }
  for (const b of m.lowBass) out.push(`${b.channel} liegt sehr tief: die mittlere Note ist ${NOTE_NAMES[b.median % 12]}${Math.floor(b.median / 12) - 1}, unter A1. Ein gespielter E-Bass klingt dort matschig und geht auf kleinen Boxen verloren. Die Linie eine Oktave höher legen (apply_music_tool transpose, semitones 12) oder make_bassline mit register "mid" neu schreiben.`);
  if (m.lowChordMud > 0) out.push(`${m.lowChordMud} Akkord-Einsätze haben enge Intervalle (kleiner als eine Quinte) unter C3. Voicing höher legen (octave 4, voicing "open" oder "rootless"), damit der Bassbereich klar bleibt.`);
  if (m.chordToneShare !== null) {
    if (m.chordToneShare < 0.5) out.push(`Nur ${pct(m.chordToneShare)} der Melodietöne auf Zählzeiten sind Akkordtöne. Auf betonten Schlägen öfter Akkordtöne treffen, Spannungstöne auf leichte Zeiten legen.`);
    else if (m.chordToneShare > 0.95) out.push(`${pct(m.chordToneShare)} der betonten Melodietöne sind Akkordtöne. Ein paar Vorhalte (9, 4 oder 6 auf der Eins, dann auflösen) geben mehr Farbe.`);
  }
  for (const [name, s] of Object.entries(m.syncopation)) {
    const ch = song.channels.find((c) => c.name === name);
    if (!ch || ch.role === 'drums') continue;
    if (s < 0.1 && ch.events.length >= 8) out.push(`${name} spielt fast nur auf den Zählzeiten (${pct(s)} Offbeats). Ein paar Einsätze auf die "und" oder eine Sechzehntel vorziehen.`);
  }
  for (const [name, s] of Object.entries(m.velocityStd)) {
    if (s < 0.03) out.push(`${name} hat praktisch keine Velocity-Unterschiede (Streuung ${s}). Akzente und Ghost-Notes setzen oder humanize anwenden.`);
  }
  if (!out.length || (out.length === 1 && song.patternOnly)) out.push('Keine Auffälligkeiten gegen die Checkliste. Jetzt mit dem Ohr prüfen: play, dann analyze_mix.');
  return out;
}

export function formatSongAnalysis(m: SongMetrics, song: FlatSong): string {
  const r = (x: number) => Math.round(x * 100) / 100;
  const lines = [
    `${song.patternOnly ? 'Pattern-Loop' : 'Song'}: ${m.bars} Takte, ${m.sections.length} Teile. Rollen: ${song.channels.map((c) => `${c.name}=${c.role}`).join(', ')}`,
    `Teile: ${m.sections.map((s) => `T.${s.startBar} ${s.name} (${s.bars} T., ${s.notesPerBar} Noten/Takt)`).join('; ')}`,
    `Wechsel alle 8 Takte: ${pct(m.change8)}. Längste Strecke ohne Änderung: ${m.longestStatic} Takte.`,
    m.melody ? `Melodie (${m.melody.channel}): Umfang ${m.melody.range} HT, Sprünge ${pct(m.melody.leaps)}, Tonwiederholungen ${pct(m.melody.repeats)}, Richtungswechsel ${pct(m.melody.directionChanges)}, Pausen ${pct(m.melody.restShare)}, Gipfel in Takt ${m.melody.climaxBar}` : 'Melodie: keine Lead-Spur erkannt',
    m.uniqueChords > 0 ? `Harmonik: ${m.uniqueChords} verschiedene Akkorde${m.lowChordMud ? `, ${m.lowChordMud} enge tiefe Voicings (< C3)` : ''}` : '',
    m.chordToneShare !== null ? `Akkordtöne auf Zählzeiten: ${pct(m.chordToneShare)}` : '',
    Object.keys(m.syncopation).length ? `Synkopen (Anteil Einsätze neben den Vierteln): ${Object.entries(m.syncopation).map(([k, v]) => `${k} ${pct(v)}`).join(', ')}` : '',
    Object.keys(m.velocityStd).length ? `Velocity-Streuung: ${Object.entries(m.velocityStd).map(([k, v]) => `${k} ${r(v)}`).join(', ')}` : '',
    m.missingTransitions.length ? `Übergänge fehlen vor Takt ${m.missingTransitions.join(', ')}` : '',
    m.energyMismatches.length ? `Energiekurve laut Brief nicht getroffen: ${m.energyMismatches.map((x) => `${x.low.name} (E ${x.low.energy}, ${x.low.density}/Takt) nicht dünner als ${x.high.map((h) => `${h.name} (E ${h.energy}, ${h.density}/Takt)`).join(', ')}`).join('; ')}` : '',
    m.noEnding ? 'Schluss: kein Ende (der letzte Takt läuft einfach weiter)' : '',
    'Hinweise:',
    ...songHints(m, song).map((h) => `- ${h}`),
  ];
  return lines.filter(Boolean).join('\n');
}
