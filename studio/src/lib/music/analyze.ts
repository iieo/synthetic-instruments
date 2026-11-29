// Song analysis against the anti-generic checklist. Pure: a flattened song in, measurements and hints out.
import { TICKS_PER_STEP, type Project } from '../model/types';
import { identifyChord } from './harmony';
import { pitchClass } from './theory';

export type TrackRole = 'drums' | 'bass' | 'chords' | 'lead' | 'other';

export interface SongEvent { t: number; len: number; midi: number; vel: number }
export interface SongChannel { id: string; name: string; role: TrackRole; events: SongEvent[] }
export interface SongSection { name: string; startBar: number; bars: number; signature: string }

export interface FlatSong {
  barTicks: number;
  bars: number;
  channels: SongChannel[];
  sections: SongSection[];
  /** Automation clips as [start, end) in ticks. */
  automation: [number, number][];
  /** True when there is no arrangement and the current pattern was looped once instead. */
  patternOnly: boolean;
}

export interface ChannelInfo { id: string; name: string; pad: boolean; drum: boolean }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const std = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Assigns roles: pad/drum channels are drums; pitched ones by register and polyphony. */
export function classifyChannels(infos: ChannelInfo[], events: Record<string, SongEvent[]>): Record<string, TrackRole> {
  const roles: Record<string, TrackRole> = {};
  const pitched: { id: string; avg: number; poly: number }[] = [];
  for (const c of infos) {
    const ev = events[c.id] ?? [];
    if (!ev.length) continue;
    if (c.pad || c.drum) { roles[c.id] = 'drums'; continue; }
    const starts = new Map<number, number>();
    for (const e of ev) starts.set(e.t, (starts.get(e.t) ?? 0) + 1);
    pitched.push({ id: c.id, avg: mean(ev.map((e) => e.midi)), poly: ev.length / starts.size });
  }
  if (!pitched.length) return roles;
  const chords = pitched.filter((p) => p.poly >= 2.3).sort((a, b) => b.poly - a.poly);
  for (const c of chords) roles[c.id] = 'chords';
  const mono = pitched.filter((p) => !roles[p.id]);
  const low = [...mono].sort((a, b) => a.avg - b.avg)[0];
  if (low && low.avg < 52) roles[low.id] = 'bass';
  const high = mono.filter((p) => !roles[p.id]).sort((a, b) => b.avg - a.avg)[0];
  if (high) roles[high.id] = 'lead';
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
  const roles = classifyChannels(infos, events);
  const automation = p.playlist.clips.filter((c) => c.kind === 'automation' && !c.mute).map((c) => [c.start, c.start + c.length] as [number, number]);
  return {
    barTicks, bars, sections, automation, patternOnly,
    channels: infos.filter((c) => events[c.id]?.length).map((c) => ({ id: c.id, name: c.name, role: roles[c.id] ?? 'other', events: events[c.id].sort((a, b) => a.t - b.t || a.midi - b.midi) })),
  };
}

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

  const lead = song.channels.find((c) => c.role === 'lead');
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
      const beat = barTicks / 4;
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
  for (const c of song.channels) {
    if (c.events.length < 8) continue;
    const onsets = [...new Set(c.events.map((e) => e.t))];
    syncopation[c.name] = onsets.filter((t) => t % (barTicks / 4) !== 0).length / onsets.length;
    velocityStd[c.name] = Math.round(std(c.events.map((e) => e.vel)) * 1000) / 1000;
  }

  // Low-register chord mud (close intervals < 7 semitones below C3) & harmonic variety
  let lowChordMud = 0;
  const chordNames = new Set<string>();
  for (const c of song.channels.filter((x) => x.role === 'chords')) {
    const byOnset = new Map<number, number[]>();
    for (const e of c.events) {
      const arr = byOnset.get(e.t) ?? [];
      arr.push(e.midi);
      byOnset.set(e.t, arr);
    }
    for (const midis of byOnset.values()) {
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
  return { bars, sections, change8, longestStatic: longest, melody, chordToneShare, lowChordMud, uniqueChords, syncopation, velocityStd, missingTransitions };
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
  const mel = m.melody;
  if (mel) {
    if (mel.range < 5) out.push(`Die Melodie in ${mel.channel} bewegt sich nur über ${mel.range} Halbtöne. Für eine Hook eine Spanne von etwa einer Oktave anpeilen, mit einem klaren Gipfelton.`);
    if (mel.range > 19) out.push(`Die Melodie in ${mel.channel} spannt ${mel.range} Halbtöne, das ist schwer singbar. Sprünge enger fassen oder Oktavlage wechseln.`);
    if (mel.repeats > 0.5) out.push(`${pct(mel.repeats)} der Melodieschritte wiederholen denselben Ton. Mehr Kontur: Schritte und ein, zwei Sprünge, Richtung wechseln.`);
    if (mel.leaps > 0.45) out.push(`${pct(mel.leaps)} der Intervalle sind Sprünge über eine große Terz. Nach Sprüngen schrittweise in Gegenrichtung zurückführen.`);
    if (mel.leaps === 0 && mel.range >= 3) out.push('Die Melodie hat keinen einzigen Sprung. Ein Quart- oder Sextsprung auf dem Gipfelton macht die Hook merkbarer.');
    if (mel.restShare < 0.08) out.push(`Die Melodie in ${mel.channel} hat kaum Pausen (${pct(mel.restShare)} Atemraum). Kurze Phrasen-Pausen (mind. ein Vierteltakt) lassen die Hook atmen.`);
  }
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
    'Hinweise:',
    ...songHints(m, song).map((h) => `- ${h}`),
  ];
  return lines.filter(Boolean).join('\n');
}
