import { defaultMidi, getInstrument, isPadInstrument, optionApplies, optionValues, rangeFor, resolveOptions, type InstrumentInfo } from '../../engine/manifest';
import { ticksPerBar } from '../../model/time';
import { MAX_PATTERN_STEPS, TICKS_PER_STEP, type Channel, type Pattern, type Project, type Step } from '../../model/types';
import { getProject, useStudio } from '../../store';
import type { NoteInput } from '../../store/slices/patterns';
import { useSession } from '../../store/session';
import { ensureInserts } from './inserts';
import {
  channelName, findChannel, findMixerTrack, findPattern, firstQuoted, formatPos, MAX_CHANNEL_NOTES, MAX_NOTE_BARS, MAX_NOTES_PER_CALL,
  mixerLabel, noteName, parseLength, parseNoteName, parsePosition, parseSteps, patternName, round,
} from '../notation';
import { arr, bool, int, nullable, num, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

type OptionPair = { key: string; value: string };

const optionPairs = () => nullable(arr(obj({ key: str('Options-Key aus dem Katalog'), value: str('Wert-ID') }), 'Instrument-Optionen als Key/Wert-ID-Paare'));
const listPairs = (o: OptionPair[] | null) => (o?.length ? o.map((x) => `${x.key}=${x.value}`).join(', ') : '');

function requireInstrument(id: string): InstrumentInfo {
  const inst = getInstrument(id);
  if (!inst || !inst.available) throw new Error(`Instrument "${id}" gibt es nicht. Mit list_instruments suchen.`);
  return inst;
}

function checkPad(inst: InstrumentInfo, pad: string | null | undefined): string | undefined {
  if (!isPadInstrument(inst)) {
    if (pad) throw new Error(`${inst.id} hat keine Pads`);
    return undefined;
  }
  if (!pad) return inst.pads![0].id;
  if (!inst.pads!.some((p) => p.id === pad)) throw new Error(`Pad "${pad}" gibt es bei ${inst.id} nicht. Pads: ${inst.pads!.map((p) => p.id).join(', ')}`);
  return pad;
}

/** Checks every given option against the manifest, then fills defaults with resolveOptions. */
function checkOptions(inst: InstrumentInfo, pad: string | undefined, given: Record<string, string>): Record<string, string> {
  const preset = given.preset;
  for (const [key, value] of Object.entries(given)) {
    const o = inst.options?.find((x) => x.key === key);
    if (!o) throw new Error(`${inst.id} hat keine Option "${key}". Optionen: ${(inst.options ?? []).map((x) => x.key).join(', ') || 'keine'}`);
    if (!optionApplies(o, pad, preset)) throw new Error(`Option "${key}" gilt bei ${inst.id} nicht für dieses Pad oder Preset`);
    const values = optionValues(o, preset);
    if (!values.some((v) => v.id === value)) throw new Error(`Wert "${value}" für ${key} gibt es nicht. Werte: ${values.map((v) => v.id).join(', ')}`);
  }
  return resolveOptions(inst, pad, given);
}

const toRecord = (pairs: OptionPair[] | null) => Object.fromEntries((pairs ?? []).map((p) => [p.key, p.value]));

function checkVolume(v: number | null) {
  if (v !== null && (v < 0 || v > 1.25)) throw new Error('Volume liegt zwischen 0 und 1.25 (0.8 ist Standard)');
}
function checkPan(v: number | null) {
  if (v !== null && (v < -1 || v > 1)) throw new Error('Pan liegt zwischen -1 und 1');
}
function checkCutGroup(v: number | null) {
  if (v !== null && (!Number.isInteger(v) || v < 0 || v > 64)) throw new Error('cut_group ist eine ganze Zahl von 0 (keine) bis 64');
}
const CUT_GROUP_HINT = 'Cut-Gruppe: 0 keine, 1 bis 8 wie im Channel Rack. Eine Note der Gruppe schneidet alle klingenden Noten derselben Gruppe ab, z. B. offene und geschlossene Hi-Hat in Gruppe 1 (Choke)';

function pitchIn(inst: InstrumentInfo, options: Record<string, string>, s: string): number {
  const midi = parseNoteName(s);
  if (midi === null) throw new Error(`Note "${s}" nicht lesbar, z. B. C4, F#3, Bb2`);
  const [lo, hi] = rangeFor(inst, options);
  if (midi < lo || midi > hi) throw new Error(`${noteName(midi)} liegt außerhalb des Tonumfangs von ${inst.id} (${noteName(lo)} bis ${noteName(hi)})`);
  return midi;
}

const channelLine = (p: Project, c: Channel) =>
  `${c.id} "${c.name}" (${c.instrumentId}${c.pad ? ` pad=${c.pad}` : ''}${Object.keys(c.options).length ? ` ${JSON.stringify(c.options)}` : ''}), vol ${round(c.volume)}, pan ${round(c.pan)}${c.cutGroup ? `, Cut-Gruppe ${c.cutGroup}` : ''}, → ${mixerLabel(p, c.mixerTrack)}`;

// ---------- project ----------

type TempoIn = { bpm: number | null; swing: number | null; time_signature: { beats: number; note_value: number } | null };

const setTempoSwing = defineTool<TempoIn>({
  name: 'set_tempo_swing',
  description: 'Setzt Tempo (BPM 20 bis 400), Swing (0 bis 1, verschiebt jede zweite Sechzehntel um bis zu einen halben Step) und/oder Taktart. Felder mit null bleiben unverändert.',
  mutating: true,
  schema: obj({
    bpm: nullable(num('Tempo in BPM')),
    swing: nullable(num('Swing 0 bis 1')),
    time_signature: nullable(obj({ beats: int('Schläge pro Takt, 1 bis 16'), note_value: int('Notenwert eines Schlags: 2, 4, 8 oder 16') })),
  }),
  describe: (i) => [
    i.bpm !== null && `Tempo: ${i.bpm} BPM`,
    i.swing !== null && `Swing: ${Math.round(i.swing * 100)} %`,
    i.time_signature && `Taktart: ${i.time_signature.beats}/${i.time_signature.note_value}`,
  ].filter((x): x is string => !!x),
  run: ({ bpm, swing, time_signature }) => {
    if (bpm !== null && (bpm < 20 || bpm > 400)) throw new Error('BPM liegt zwischen 20 und 400');
    if (swing !== null && (swing < 0 || swing > 1)) throw new Error('Swing liegt zwischen 0 und 1');
    if (time_signature && ![2, 4, 8, 16].includes(time_signature.note_value)) throw new Error('Notenwert muss 2, 4, 8 oder 16 sein');
    const a = useStudio.getState();
    if (bpm !== null) a.setBpm(bpm);
    if (swing !== null) a.setSwing(swing);
    if (time_signature) a.setTimeSig(time_signature.beats, time_signature.note_value);
    const p = getProject();
    return `Jetzt ${p.bpm} BPM, Swing ${round(p.swing)}, Taktart ${p.timeSig.num}/${p.timeSig.den}.`;
  },
  summary: (i) => {
    const p = getProject();
    return `${[
      i.bpm !== null && `Tempo ${p.bpm} BPM`, i.swing !== null && `Swing ${Math.round(p.swing * 100)} %`, i.time_signature && `Taktart ${p.timeSig.num}/${p.timeSig.den}`,
    ].filter(Boolean).join(', ')} gesetzt`;
  },
});

// ---------- channels ----------

type AddIn = {
  instrument_id: string; pad: string | null; name: string | null; options: OptionPair[] | null;
  root_note: string | null; mixer_track: string | null; volume: number | null; pan: number | null; cut_group: number | null;
};

const addChannel = defineTool<AddIn>({
  name: 'add_channel',
  description: 'Fügt im Channel Rack einen Channel für ein Instrument hinzu. Bei Drum-Instrumenten ist ein Channel ein Pad (für Kick, Snare, Hi-Hat also je einen Channel anlegen). Optionen als Wert-IDs aus dem Katalog, fehlende bekommen Standardwerte. Liefert die neue Channel-ID.',
  mutating: true,
  schema: obj({
    instrument_id: str('Instrument-ID aus dem Katalog'),
    pad: nullable(str('Pad-ID bei Drum-Instrumenten')),
    name: nullable(str('Anzeigename, null: Pad- oder Instrumentname')),
    options: optionPairs(),
    root_note: nullable(str('Grundton für Steps bei tonalen Instrumenten, z. B. C3')),
    mixer_track: nullable(str('Mixer-Spur: master oder Insert-Nummer wie "2"')),
    volume: nullable(num('0 bis 1.25, Standard 0.8')),
    pan: nullable(num('-1 links bis 1 rechts')),
    cut_group: nullable(int(CUT_GROUP_HINT)),
  }),
  describe: (i) => [
    `Neuer Channel: ${i.name ?? i.instrument_id}`,
    `Instrument ${i.instrument_id}${i.pad ? `, Pad ${i.pad}` : ''}`,
    listPairs(i.options) && `Optionen: ${listPairs(i.options)}`,
    i.root_note && `Grundton ${i.root_note}`,
    i.mixer_track && `Mixer: ${i.mixer_track}`,
    i.volume !== null && `Volume ${i.volume}`,
    i.pan !== null && `Pan ${i.pan}`,
    !!i.cut_group && `Cut-Gruppe ${i.cut_group}`,
  ].filter((x): x is string => !!x),
  // Synchronous on purpose: batch() only bundles synchronous tools. The manifest is loaded before the agent runs.
  run: (i) => {
    const inst = requireInstrument(i.instrument_id);
    const pad = checkPad(inst, i.pad);
    const options = checkOptions(inst, pad, toRecord(i.options));
    checkVolume(i.volume);
    checkPan(i.pan);
    checkCutGroup(i.cut_group);
    ensureInserts([i.mixer_track]);
    const p0 = getProject();
    const track = i.mixer_track ? findMixerTrack(p0, i.mixer_track) : null;
    const rootMidi = i.root_note ? pitchIn(inst, options, i.root_note) : null;
    const padLabel = pad ? inst.pads?.find((x) => x.id === pad)?.label : undefined;
    const id = useStudio.getState().addChannel({
      instrumentId: inst.id, pad, options, rootMidi: defaultMidi(inst, options), name: i.name ?? padLabel ?? inst.name,
    });
    const patch: Partial<Channel> = {};
    if (track) patch.mixerTrack = track.id;
    if (i.volume !== null) patch.volume = i.volume;
    if (i.pan !== null) patch.pan = i.pan;
    if (rootMidi !== null) patch.rootMidi = rootMidi;
    if (i.cut_group) patch.cutGroup = i.cut_group;
    if (Object.keys(patch).length) useStudio.getState().updateChannel(id, patch);
    const p = getProject();
    return `Channel angelegt: ${channelLine(p, p.channels.find((c) => c.id === id)!)}`;
  },
  summary: (i, r) => `Channel „${firstQuoted(r) ?? i.name ?? i.instrument_id}“ angelegt`,
});

type UpdateIn = {
  channel: string; name: string | null; instrument_id: string | null; pad: string | null; options: OptionPair[] | null;
  root_note: string | null; volume: number | null; pan: number | null; mute: boolean | null; solo: boolean | null; mixer_track: string | null;
  cut_group: number | null;
};

const updateChannel = defineTool<UpdateIn>({
  name: 'update_channel',
  description: 'Ändert einen Channel: Name, Instrument, Pad, Optionen (werden mit den bisherigen zusammengeführt), Grundton, Volume, Pan, Mute, Solo, Mixer-Spur, Cut-Gruppe. Felder mit null bleiben unverändert.',
  mutating: true,
  schema: obj({
    channel: str('Channel-ID oder Name'),
    name: nullable(str()),
    instrument_id: nullable(str('Neues Instrument, null behält es')),
    pad: nullable(str('Pad-ID')),
    options: optionPairs(),
    root_note: nullable(str('z. B. C3')),
    volume: nullable(num('0 bis 1.25')),
    pan: nullable(num('-1 bis 1')),
    mute: nullable(bool()),
    solo: nullable(bool()),
    mixer_track: nullable(str('master oder Insert-Nummer')),
    cut_group: nullable(int(CUT_GROUP_HINT)),
  }),
  describe: (i) => [
    `Channel ${i.channel} ändern`,
    i.name && `Name: ${i.name}`,
    i.instrument_id && `Instrument: ${i.instrument_id}`,
    i.pad && `Pad: ${i.pad}`,
    listPairs(i.options) && `Optionen: ${listPairs(i.options)}`,
    i.root_note && `Grundton: ${i.root_note}`,
    i.volume !== null && `Volume: ${i.volume}`,
    i.pan !== null && `Pan: ${i.pan}`,
    i.mute !== null && (i.mute ? 'stumm' : 'nicht stumm'),
    i.solo !== null && (i.solo ? 'Solo an' : 'Solo aus'),
    i.mixer_track && `Mixer: ${i.mixer_track}`,
    i.cut_group !== null && (i.cut_group ? `Cut-Gruppe ${i.cut_group}` : 'keine Cut-Gruppe'),
  ].filter((x): x is string => !!x),
  run: (i) => {
    const p = getProject();
    const ch = findChannel(p, i.channel);
    checkVolume(i.volume);
    checkPan(i.pan);
    checkCutGroup(i.cut_group);
    const patch: Partial<Channel> = {};
    const instChanged = i.instrument_id !== null && i.instrument_id !== ch.instrumentId;
    const inst = requireInstrument(i.instrument_id ?? ch.instrumentId);
    if (instChanged || i.pad !== null || i.options !== null) {
      const pad = checkPad(inst, i.pad ?? (instChanged ? null : ch.pad));
      const base = instChanged ? {} : ch.options;
      const given = toRecord(i.options);
      const nextPreset = given.preset ?? base.preset;
      const keptBase: Record<string, string> = {};
      for (const [k, v] of Object.entries(base)) {
        const o = inst.options?.find((x) => x.key === k);
        if (o && optionApplies(o, pad, nextPreset) && optionValues(o, nextPreset).some((x) => x.id === v)) {
          keptBase[k] = v;
        }
      }
      const options = checkOptions(inst, pad, { ...keptBase, ...given });
      Object.assign(patch, { instrumentId: inst.id, pad, options });
      if (instChanged && inst.pitched) patch.rootMidi = defaultMidi(inst, options);
    }
    if (i.root_note !== null) patch.rootMidi = pitchIn(inst, patch.options ?? ch.options, i.root_note);
    if (i.name !== null) patch.name = i.name;
    if (i.volume !== null) patch.volume = i.volume;
    if (i.pan !== null) patch.pan = i.pan;
    if (i.mute !== null) patch.mute = i.mute;
    if (i.solo !== null) patch.solo = i.solo;
    if (i.mixer_track !== null) { ensureInserts([i.mixer_track]); patch.mixerTrack = findMixerTrack(getProject(), i.mixer_track).id; }
    if (i.cut_group !== null) patch.cutGroup = i.cut_group || undefined;
    useStudio.getState().updateChannel(ch.id, patch);
    const np = getProject();
    return `Channel geändert: ${channelLine(np, np.channels.find((c) => c.id === ch.id)!)}`;
  },
  summary: (i, r) => `Channel „${firstQuoted(r) ?? i.channel}“ geändert`,
});

const removeChannel = defineTool<{ channel: string }>({
  name: 'remove_channel',
  description: 'Entfernt einen Channel samt seinen Steps und Noten in allen Patterns.',
  mutating: true,
  schema: obj({ channel: str('Channel-ID oder Name') }),
  describe: (i) => [`Channel ${i.channel} entfernen`],
  run: ({ channel }) => {
    const ch = findChannel(getProject(), channel);
    useStudio.getState().removeChannel(ch.id);
    return `Channel ${ch.id} "${ch.name}" entfernt.`;
  },
  summary: (i, r) => `Channel „${firstQuoted(r) ?? i.channel}“ entfernt`,
});

// ---------- patterns ----------

type NewPatternIn = { name: string | null; step_count: number | null; clone_from: string | null };
type CreatePatternIn = { patterns: NewPatternIn[]; make_current: boolean };

/** The empty "Pattern 1" of a fresh project: the first new pattern takes its place instead of leaving it behind. */
function reusableDefault(p: Project): Pattern | null {
  if (p.patterns.length !== 1) return null;
  const pat = p.patterns[0];
  const empty = Object.values(pat.data).every((d) => !d.notes.length && !d.steps.some((x) => x.on));
  const placed = p.playlist.clips.some((c) => c.kind === 'pattern' && c.patternId === pat.id);
  return /^Pattern \d+$/.test(pat.name) && empty && !placed ? pat : null;
}

const createPattern = defineTool<CreatePatternIn>({
  name: 'create_pattern',
  description: `Legt ein oder mehrere Patterns an, leer oder als Kopie eines bestehenden, z. B. alle Teile eines Songs in einem Aufruf (Intro, Verse, Chorus …). step_count je Pattern: 16 Steps sind ein 4/4-Takt, bis ${MAX_PATTERN_STEPS} (16 Takte). Schreib einen Teil am besten so lang, wie er im Song steht: ein 16-Takt-Chorus mit 256 Steps statt 8 Takten, die sich wiederholen, damit Crash und Fill nur einmal kommen. Ein leeres, nicht gesetztes "Pattern 1" eines frischen Projekts wird dabei für das erste neue Pattern übernommen. Liefert die Pattern-IDs. make_current macht das erste neue Pattern zum aktuellen im Channel Rack.`,
  mutating: true,
  schema: obj({
    patterns: arr(obj({
      name: nullable(str('Name, eindeutig')),
      step_count: nullable(int(`Steps im Channel Rack, 16 = ein 4/4-Takt, bis ${MAX_PATTERN_STEPS}; null: 16 bzw. wie die Vorlage`)),
      clone_from: nullable(str('Pattern-ID oder Name zum Kopieren, null: leer')),
    }), 'Die neuen Patterns, mindestens eins'),
    make_current: bool('Das erste neue Pattern als aktuelles auswählen'),
  }),
  describe: (i) => [
    ...i.patterns.map((x) => `Neues Pattern${x.name ? ` "${x.name}"` : ''}${x.clone_from ? ` als Kopie von ${x.clone_from}` : ''}${x.step_count !== null ? `, ${x.step_count} Steps` : ''}`),
    ...(i.make_current ? ['wird aktuelles Pattern'] : []),
  ],
  run: (i) => {
    if (!i.patterns.length) throw new Error('patterns braucht mindestens ein Pattern');
    if (i.patterns.length > 32) throw new Error('Höchstens 32 Patterns pro Aufruf');
    const names = new Set<string>();
    for (const x of i.patterns) {
      if (x.step_count !== null && (x.step_count < 1 || x.step_count > MAX_PATTERN_STEPS)) throw new Error(`step_count liegt zwischen 1 und ${MAX_PATTERN_STEPS} (${x.name ?? 'neues Pattern'})`);
      const n = x.name?.trim().toLowerCase();
      if (!n) continue;
      if (names.has(n)) throw new Error(`Der Name "${x.name}" steht doppelt in der Liste`);
      names.add(n);
      const taken = getProject().patterns.find((pt) => pt.name.trim().toLowerCase() === n);
      if (taken) throw new Error(`Pattern "${x.name}" gibt es schon (${taken.id}). Nimm einen anderen Namen oder bearbeite das bestehende`);
    }
    const a = useStudio.getState();
    const lines: string[] = [];
    let first: string | null = null;
    for (const x of i.patterns) {
      const reuse = !x.clone_from ? reusableDefault(getProject()) : null;
      let id: string;
      if (reuse) {
        id = reuse.id;
        a.renamePattern(id, x.name ?? reuse.name);
        a.setPatternStepCount(id, x.step_count ?? 16);
      } else {
        id = x.clone_from ? a.clonePattern(findPattern(getProject(), x.clone_from).id)! : a.addPattern(x.name ?? undefined);
        if (x.clone_from && x.name) a.renamePattern(id, x.name);
        if (x.step_count !== null) a.setPatternStepCount(id, x.step_count);
      }
      first ??= id;
      const pat = getProject().patterns.find((pt) => pt.id === id)!;
      lines.push(`Pattern ${id} "${pat.name}" angelegt, ${pat.stepCount} Steps${x.clone_from ? `, Kopie von ${x.clone_from}` : ''}${reuse ? ' (das leere Startpattern übernommen)' : ''}`);
    }
    if (i.make_current && first) {
      useSession.getState().setCurrentPattern(first);
      lines.push(`Aktuell: ${first}`);
    }
    return lines.join('\n');
  },
  summary: (i, r) => (i.patterns.length === 1
    ? `Pattern „${firstQuoted(r) ?? i.patterns[0].name ?? 'neu'}“ angelegt${i.patterns[0].clone_from ? ' (Kopie)' : ''}`
    : `${i.patterns.length} Patterns angelegt`),
});

/** One step row; | splits bars, and each bar is checked so an error names channel and bar. */
function parseStepRow(chName: string, text: string, barSteps: number): { steps: Partial<Step>[]; note: string | null } {
  const segs = text.split('|');
  while (segs.length > 1 && !segs[segs.length - 1].trim()) segs.pop();
  while (segs.length > 1 && !segs[0].trim()) segs.shift();
  const parsed = segs.map((seg, k) => {
    try { return parseSteps(seg); } catch (e) { throw new Error(`${chName}${segs.length > 1 ? `, Takt ${k + 1}` : ''}: ${(e as Error).message}`); }
  });
  if (segs.length > 1) {
    const bars = parsed[0].length === barSteps;
    parsed.forEach((seg, k) => {
      if (seg.length > barSteps) throw new Error(`${chName}, Takt ${k + 1}: ${seg.length} Steps, ein Takt hat ${barSteps}. Zwischen zwei | steht genau ein Takt`);
      if (bars && k < parsed.length - 1 && seg.length !== barSteps) throw new Error(`${chName}, Takt ${k + 1}: ${seg.length} Steps statt ${barSteps}. Zwischen zwei | steht genau ein Takt`);
    });
  }
  const steps = parsed.flat();
  if (!steps.length) throw new Error(`Leeres Muster für ${chName}`);
  if (steps.length > MAX_PATTERN_STEPS) {
    throw new Error(`${chName}: ${steps.length} Steps, höchstens ${MAX_PATTERN_STEPS} (${MAX_PATTERN_STEPS / barSteps} Takte). Trenn die Takte mit |, dann nennt der Fehler den Takt`);
  }
  const note = segs.length === 1 && steps.length > barSteps && steps.length % barSteps
    ? `${chName}: ${steps.length} Steps sind keine ganzen Takte (${barSteps} pro Takt), bitte nachzählen` : null;
  return { steps, note };
}

type StepsIn = { pattern: string | null; rows: { channel: string; steps: string; pitch: string | null }[] };

const setSteps = defineTool<StepsIn>({
  name: 'set_steps',
  description: `Schreibt Step-Muster (Sechzehntel) für einen oder mehrere Channels in ein Pattern und ersetzt deren bisherige Steps. Zeichen: X laut, x normal, o Ghost-Note, . aus; Leerzeichen dienen der Lesbarkeit, | trennt Takte (zwischen zwei | steht genau ein Takt, sonst nennt der Fehler Channel und Takt). Ein Muster länger als das Pattern verlängert es (bis ${MAX_PATTERN_STEPS} Steps), ein kürzeres lässt den Rest aus. Piano-Roll-Noten bleiben unberührt.`,
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    rows: arr(obj({
      channel: str('Channel-ID oder Name'),
      steps: str('z. B. "x...x...x...x..." oder "X..o x.x. X..o x..x | X..o x.x. X..o xxxx"'),
      pitch: nullable(str('Tonhöhe aller Steps bei tonalen Channels, z. B. C2; null: Grundton des Channels')),
    })),
  }),
  describe: (i) => [`Pattern: ${i.pattern ?? 'aktuelles'}`, ...i.rows.map((r) => `${r.channel}: ${r.steps}${r.pitch ? ` (${r.pitch})` : ''}`)],
  run: ({ pattern, rows }) => {
    const p = getProject();
    const pat = findPattern(p, pattern);
    const barSteps = ticksPerBar(p.timeSig) / TICKS_PER_STEP;
    const notes: string[] = [];
    const parsed = rows.map((r) => {
      const ch = findChannel(p, r.channel);
      const { steps, note } = parseStepRow(ch.name, r.steps, barSteps);
      if (note) notes.push(note);
      let midi: number | undefined;
      if (r.pitch) {
        const inst = getInstrument(ch.instrumentId);
        if (!inst?.pitched) throw new Error(`${ch.name} ist nicht tonal, pitch muss null sein`);
        midi = pitchIn(inst, ch.options, r.pitch);
      }
      return { ch, steps: midi === undefined ? steps : steps.map((s) => (s.on ? { ...s, midi } : s)) };
    });
    const a = useStudio.getState();
    const longest = Math.max(...parsed.map((r) => r.steps.length));
    if (longest > pat.stepCount) a.setPatternStepCount(pat.id, longest);
    for (const r of parsed) a.setSteps(pat.id, r.ch.id, r.steps);
    const count = getProject().patterns.find((x) => x.id === pat.id)!.stepCount;
    const short = parsed.filter((r) => r.steps.length < count).map((r) => `${r.ch.name} (${r.steps.length})`);
    if (short.length) notes.push(`Kürzer als das Pattern, der Rest ist aus: ${short.join(', ')}`);
    return [`Pattern ${pat.id} "${pat.name}" (${count} Steps): ${parsed.map((r) => `${r.ch.name} ${r.steps.filter((s) => s.on).length} Steps an`).join(', ')}.`, ...notes].join('\n');
  },
  summary: (i) => `Steps für ${i.rows.map((r) => channelName(r.channel)).join(', ')} in „${patternName(i.pattern)}“ gesetzt`,
});

type NoteIn = { pitch: string | null; pad: string | null; start: string; length: string; velocity: number | null; slide: boolean | null };
type NotesIn = { pattern: string | null; channel: string; mode: 'replace' | 'append'; notes: NoteIn[] };

const writeNotes = defineTool<NotesIn>({
  name: 'write_notes',
  description: 'Schreibt Piano-Roll-Noten für einen Channel. Position "Takt.Beat.Step" 1-basiert (1.1.1 ist der Anfang, 2.3.1 Takt 2 Schlag 3) oder Ticks als Zahl (PPQ 96, Step = 24). Länge: "4" Steps, "2b" Beats, "1bar" Takte oder "36t" Ticks. Tonhöhe als Notenname wie A3, C#4, Bb2 (C4 = MIDI 60). Bei Drum-Instrumenten statt pitch das Pad angeben. mode replace ersetzt alle Noten des Channels im Pattern, append fügt hinzu. Steps bleiben unberührt. slide true macht eine Note zur Slide-Note wie in FL: sie klingt nicht selbst, sondern lässt die Note desselben Channels, die an ihrem Start noch klingt, über ihre Länge auf ihre Tonhöhe gleiten. Für Acid- und 303-Linien und 808-Glides: die gehaltene Note lang genug schreiben und die Slide-Note (1 bis 2 Steps) dorthin setzen, wo der Ton hingleiten soll. Höchstens 2000 Noten pro Aufruf, alle Noten enden in den ersten 64 Takten.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    channel: str('Channel-ID oder Name'),
    mode: oneOf(['replace', 'append']),
    notes: arr(obj({
      pitch: nullable(str('Notenname, null bei Pads')),
      pad: nullable(str('Pad-ID bei Drum-Instrumenten, null sonst')),
      start: str('Takt.Beat.Step wie 1.1.1, optional .Ticks dahinter, oder Ticks'),
      length: str('z. B. 2, 1b, 1bar, 12t'),
      velocity: nullable(num('0 bis 1, Standard 0.8')),
      slide: nullable(bool('true: Slide-Note (Glide der klingenden Note auf diese Tonhöhe, klingt nicht selbst); null: normale Note')),
    })),
  }),
  describe: (i) => {
    const head = [`${i.mode === 'replace' ? 'Noten ersetzen' : 'Noten hinzufügen'}: ${i.channel} in ${i.pattern ?? 'aktuellem Pattern'}, ${i.notes.length} Noten`];
    const shown = i.notes.slice(0, 12).map((n) => `${n.start} ${n.pitch ?? n.pad ?? '?'} ${n.length}${n.velocity !== null ? ` v${n.velocity}` : ''}${n.slide ? ' slide' : ''}`);
    return [...head, ...shown, ...(i.notes.length > 12 ? [`und ${i.notes.length - 12} weitere`] : [])];
  },
  run: ({ pattern, channel, mode, notes }) => {
    if (notes.length > MAX_NOTES_PER_CALL) throw new Error(`Höchstens ${MAX_NOTES_PER_CALL} Noten pro Aufruf, bitte auf mehrere Aufrufe verteilen`);
    const p = getProject();
    const pat = findPattern(p, pattern);
    const ch = findChannel(p, channel);
    const inst = requireInstrument(ch.instrumentId);
    const pads = isPadInstrument(inst);
    const maxEnd = MAX_NOTE_BARS * ticksPerBar(p.timeSig);
    const input: NoteInput[] = notes.map((n, i) => {
      const start = parsePosition(n.start, p.timeSig);
      const length = parseLength(n.length, p.timeSig);
      if (start + length > maxEnd) throw new Error(`Note ${i + 1}: endet nach Takt ${MAX_NOTE_BARS}. Noten müssen in den ersten ${MAX_NOTE_BARS} Takten des Patterns liegen`);
      if (n.velocity !== null && (n.velocity < 0 || n.velocity > 1)) throw new Error(`Note ${i + 1}: Velocity liegt zwischen 0 und 1`);
      const velocity = n.velocity ?? 0.8;
      if (pads) {
        if (n.slide) throw new Error(`Note ${i + 1}: slide gibt es nur bei tonalen Instrumenten`);
        const pad = checkPad(inst, n.pad ?? ch.pad);
        return { start, length, midi: ch.rootMidi, pad, velocity };
      }
      if (!n.pitch) throw new Error(`Note ${i + 1}: pitch fehlt`);
      return { start, length, midi: pitchIn(inst, ch.options, n.pitch), velocity, ...(n.slide ? { slide: true } : null) };
    });
    const existing = mode === 'append' ? (pat.data[ch.id]?.notes.length ?? 0) : 0;
    if (existing + input.length > MAX_CHANNEL_NOTES) {
      throw new Error(`Höchstens ${MAX_CHANNEL_NOTES} Noten pro Channel und Pattern (vorhanden ${existing}, neu ${input.length})`);
    }
    const a = useStudio.getState();
    if (mode === 'replace') a.setNotes(pat.id, ch.id, input);
    else a.addNotes(pat.id, ch.id, input);
    const total = getProject().patterns.find((x) => x.id === pat.id)!.data[ch.id]?.notes.length ?? 0;
    const end = input.reduce((m, n) => Math.max(m, n.start + n.length), 0);
    const bars = Math.ceil(end / ticksPerBar(p.timeSig));
    const slides = input.filter((n) => n.slide).length;
    return `${input.length} Noten ${mode === 'replace' ? 'gesetzt' : 'hinzugefügt'} in ${pat.id} "${pat.name}" für ${ch.name}, jetzt ${total} Noten${slides ? ` (${slides} Slide-Noten)` : ''}. Die neuen enden bei ${formatPos(end, p.timeSig)} (${bars} Takt(e)).`;
  },
  summary: (i) => `${i.notes.length} ${i.notes.length === 1 ? 'Note' : 'Noten'} in ${channelName(i.channel)} ${i.mode === 'replace' ? 'geschrieben' : 'ergänzt'}`,
});

export const EDIT_TOOLS = [setTempoSwing, addChannel, updateChannel, removeChannel, createPattern, setSteps, writeNotes];
