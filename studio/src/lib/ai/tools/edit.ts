import { defaultMidi, getInstrument, isPadInstrument, optionApplies, optionValues, rangeFor, resolveOptions, type InstrumentInfo } from '../../engine/manifest';
import { ticksPerBar } from '../../model/time';
import type { Channel, Project } from '../../model/types';
import { getProject, useStudio } from '../../store';
import type { NoteInput } from '../../store/slices/patterns';
import { useSession } from '../../store/session';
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

function pitchIn(inst: InstrumentInfo, options: Record<string, string>, s: string): number {
  const midi = parseNoteName(s);
  if (midi === null) throw new Error(`Note "${s}" nicht lesbar, z. B. C4, F#3, Bb2`);
  const [lo, hi] = rangeFor(inst, options);
  if (midi < lo || midi > hi) throw new Error(`${noteName(midi)} liegt außerhalb des Tonumfangs von ${inst.id} (${noteName(lo)} bis ${noteName(hi)})`);
  return midi;
}

const channelLine = (p: Project, c: Channel) =>
  `${c.id} "${c.name}" (${c.instrumentId}${c.pad ? ` pad=${c.pad}` : ''}${Object.keys(c.options).length ? ` ${JSON.stringify(c.options)}` : ''}), vol ${round(c.volume)}, pan ${round(c.pan)}, → ${mixerLabel(p, c.mixerTrack)}`;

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
  root_note: string | null; mixer_track: string | null; volume: number | null; pan: number | null;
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
  }),
  describe: (i) => [
    `Neuer Channel: ${i.name ?? i.instrument_id}`,
    `Instrument ${i.instrument_id}${i.pad ? `, Pad ${i.pad}` : ''}`,
    listPairs(i.options) && `Optionen: ${listPairs(i.options)}`,
    i.root_note && `Grundton ${i.root_note}`,
    i.mixer_track && `Mixer: ${i.mixer_track}`,
    i.volume !== null && `Volume ${i.volume}`,
    i.pan !== null && `Pan ${i.pan}`,
  ].filter((x): x is string => !!x),
  // Synchronous on purpose: batch() only bundles synchronous tools. The manifest is loaded before the agent runs.
  run: (i) => {
    const inst = requireInstrument(i.instrument_id);
    const pad = checkPad(inst, i.pad);
    const options = checkOptions(inst, pad, toRecord(i.options));
    checkVolume(i.volume);
    checkPan(i.pan);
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
    if (Object.keys(patch).length) useStudio.getState().updateChannel(id, patch);
    const p = getProject();
    return `Channel angelegt: ${channelLine(p, p.channels.find((c) => c.id === id)!)}`;
  },
  summary: (i, r) => `Channel „${firstQuoted(r) ?? i.name ?? i.instrument_id}“ angelegt`,
});

type UpdateIn = {
  channel: string; name: string | null; instrument_id: string | null; pad: string | null; options: OptionPair[] | null;
  root_note: string | null; volume: number | null; pan: number | null; mute: boolean | null; solo: boolean | null; mixer_track: string | null;
};

const updateChannel = defineTool<UpdateIn>({
  name: 'update_channel',
  description: 'Ändert einen Channel: Name, Instrument, Pad, Optionen (werden mit den bisherigen zusammengeführt), Grundton, Volume, Pan, Mute, Solo, Mixer-Spur. Felder mit null bleiben unverändert.',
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
  ].filter((x): x is string => !!x),
  run: (i) => {
    const p = getProject();
    const ch = findChannel(p, i.channel);
    checkVolume(i.volume);
    checkPan(i.pan);
    const patch: Partial<Channel> = {};
    const instChanged = i.instrument_id !== null && i.instrument_id !== ch.instrumentId;
    const inst = requireInstrument(i.instrument_id ?? ch.instrumentId);
    if (instChanged || i.pad !== null || i.options !== null) {
      const pad = checkPad(inst, i.pad ?? (instChanged ? null : ch.pad));
      const base = instChanged ? {} : ch.options;
      const given = toRecord(i.options);
      checkOptions(inst, pad, given);
      const options = resolveOptions(inst, pad, { ...base, ...given });
      Object.assign(patch, { instrumentId: inst.id, pad, options });
      if (instChanged && inst.pitched) patch.rootMidi = defaultMidi(inst, options);
    }
    if (i.root_note !== null) patch.rootMidi = pitchIn(inst, patch.options ?? ch.options, i.root_note);
    if (i.name !== null) patch.name = i.name;
    if (i.volume !== null) patch.volume = i.volume;
    if (i.pan !== null) patch.pan = i.pan;
    if (i.mute !== null) patch.mute = i.mute;
    if (i.solo !== null) patch.solo = i.solo;
    if (i.mixer_track !== null) patch.mixerTrack = findMixerTrack(p, i.mixer_track).id;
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

type CreatePatternIn = { name: string | null; step_count: number | null; clone_from: string | null; make_current: boolean };

const createPattern = defineTool<CreatePatternIn>({
  name: 'create_pattern',
  description: 'Legt ein neues Pattern an, leer oder als Kopie eines bestehenden. Liefert die Pattern-ID. make_current macht es zum aktuellen Pattern im Channel Rack.',
  mutating: true,
  schema: obj({
    name: nullable(str()),
    step_count: nullable(int('Steps im Channel Rack, 16 = ein 4/4-Takt, bis 128')),
    clone_from: nullable(str('Pattern-ID oder Name zum Kopieren')),
    make_current: bool('Als aktuelles Pattern auswählen'),
  }),
  describe: (i) => [
    `Neues Pattern${i.name ? ` "${i.name}"` : ''}${i.clone_from ? ` als Kopie von ${i.clone_from}` : ''}`,
    i.step_count !== null && `${i.step_count} Steps`,
    i.make_current && 'wird aktuelles Pattern',
  ].filter((x): x is string => !!x),
  run: (i) => {
    if (i.step_count !== null && (i.step_count < 1 || i.step_count > 128)) throw new Error('step_count liegt zwischen 1 und 128');
    const a = useStudio.getState();
    const id = i.clone_from ? a.clonePattern(findPattern(getProject(), i.clone_from).id)! : a.addPattern(i.name ?? undefined);
    if (i.clone_from && i.name) a.renamePattern(id, i.name);
    if (i.step_count !== null) a.setPatternStepCount(id, i.step_count);
    if (i.make_current) useSession.getState().setCurrentPattern(id);
    const pat = getProject().patterns.find((x) => x.id === id)!;
    return `Pattern ${id} "${pat.name}" angelegt, ${pat.stepCount} Steps${i.make_current ? ', jetzt aktuell' : ''}.`;
  },
  summary: (i, r) => `Pattern „${firstQuoted(r) ?? i.name ?? 'neu'}“ angelegt${i.clone_from ? ' (Kopie)' : ''}`,
});

type StepsIn = { pattern: string | null; rows: { channel: string; steps: string; pitch: string | null }[] };

const setSteps = defineTool<StepsIn>({
  name: 'set_steps',
  description: 'Schreibt Step-Muster (Sechzehntel) für einen oder mehrere Channels in ein Pattern und ersetzt deren bisherige Steps. Zeichen: X laut, x normal, o Ghost-Note, . aus; Leerzeichen und | dienen nur der Lesbarkeit. Ein Muster länger als das Pattern verlängert es. Piano-Roll-Noten bleiben unberührt.',
  mutating: true,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle')),
    rows: arr(obj({
      channel: str('Channel-ID oder Name'),
      steps: str('z. B. "x...x...x...x..." oder "X..o x.x. X..o x..x"'),
      pitch: nullable(str('Tonhöhe aller Steps bei tonalen Channels, z. B. C2; null: Grundton des Channels')),
    })),
  }),
  describe: (i) => [`Pattern: ${i.pattern ?? 'aktuelles'}`, ...i.rows.map((r) => `${r.channel}: ${r.steps}${r.pitch ? ` (${r.pitch})` : ''}`)],
  run: ({ pattern, rows }) => {
    const p = getProject();
    const pat = findPattern(p, pattern);
    const parsed = rows.map((r) => {
      const ch = findChannel(p, r.channel);
      const steps = parseSteps(r.steps);
      if (!steps.length) throw new Error(`Leeres Muster für ${ch.name}`);
      if (steps.length > 128) throw new Error('Höchstens 128 Steps');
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
    return `Pattern ${pat.id} "${pat.name}" (${count} Steps): ${parsed.map((r) => `${r.ch.name} ${r.steps.filter((s) => s.on).length} Steps an`).join(', ')}.`;
  },
  summary: (i) => `Steps für ${i.rows.map((r) => channelName(r.channel)).join(', ')} in „${patternName(i.pattern)}“ gesetzt`,
});

type NoteIn = { pitch: string | null; pad: string | null; start: string; length: string; velocity: number | null };
type NotesIn = { pattern: string | null; channel: string; mode: 'replace' | 'append'; notes: NoteIn[] };

const writeNotes = defineTool<NotesIn>({
  name: 'write_notes',
  description: 'Schreibt Piano-Roll-Noten für einen Channel. Position "Takt.Beat.Step" 1-basiert (1.1.1 ist der Anfang, 2.3.1 Takt 2 Schlag 3) oder Ticks als Zahl (PPQ 96, Step = 24). Länge: "4" Steps, "2b" Beats, "1bar" Takte oder "36t" Ticks. Tonhöhe als Notenname wie A3, C#4, Bb2 (C4 = MIDI 60). Bei Drum-Instrumenten statt pitch das Pad angeben. mode replace ersetzt alle Noten des Channels im Pattern, append fügt hinzu. Steps bleiben unberührt. Höchstens 2000 Noten pro Aufruf, alle Noten enden in den ersten 64 Takten.',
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
    })),
  }),
  describe: (i) => {
    const head = [`${i.mode === 'replace' ? 'Noten ersetzen' : 'Noten hinzufügen'}: ${i.channel} in ${i.pattern ?? 'aktuellem Pattern'}, ${i.notes.length} Noten`];
    const shown = i.notes.slice(0, 12).map((n) => `${n.start} ${n.pitch ?? n.pad ?? '?'} ${n.length}${n.velocity !== null ? ` v${n.velocity}` : ''}`);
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
        const pad = checkPad(inst, n.pad ?? ch.pad);
        return { start, length, midi: ch.rootMidi, pad, velocity };
      }
      if (!n.pitch) throw new Error(`Note ${i + 1}: pitch fehlt`);
      return { start, length, midi: pitchIn(inst, ch.options, n.pitch), velocity };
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
    return `${input.length} Noten ${mode === 'replace' ? 'gesetzt' : 'hinzugefügt'} in ${pat.id} "${pat.name}" für ${ch.name}, jetzt ${total} Noten. Die neuen enden bei ${formatPos(end, p.timeSig)} (${bars} Takt(e)).`;
  },
  summary: (i) => `${i.notes.length} ${i.notes.length === 1 ? 'Note' : 'Noten'} in ${channelName(i.channel)} ${i.mode === 'replace' ? 'geschrieben' : 'ergänzt'}`,
});

export const EDIT_TOOLS = [setTempoSwing, addChannel, updateChannel, removeChannel, createPattern, setSteps, writeNotes];
