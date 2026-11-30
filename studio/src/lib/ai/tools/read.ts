import { getFx, listFx } from '../../audio/fx/registry';
import { KEY_NAMES, keyLabel } from '../../audio/keys';
import { getInstrument, getManifest, isPadInstrument, originOf, rangeFor, type InstrumentInfo, type OriginKind } from '../../engine/manifest';
import { patternLengthTicks, ticksPerBar } from '../../model/time';
import { MASTER_ID, type Pattern, type Project } from '../../model/types';
import { getProject } from '../../store';
import { resolveCurrentPatternId } from '../../store/session';
import { buildUiContext } from '../context';
import { findChannel, findPattern, formatNote, formatSteps, mixerLabel, noteName, round, toDb } from '../notation';
import { PLAY_HINTS, PLAY_TAGS } from '../playHints';
import { bool, nullable, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

const opts = (o: Record<string, string>) => {
  const e = Object.entries(o);
  return e.length ? ` {${e.map(([k, v]) => `${k}:${v}`).join(', ')}}` : '';
};

/** Where a pattern plays: its clips, or for a split source the instrument patterns that play it (kept in sync). */
function splitInfo(p: Project, pat: Pattern): string {
  const clips = (id: string) => p.playlist.clips.filter((c) => c.kind === 'pattern' && c.patternId === id).length;
  const own = clips(pat.id);
  const placed = own ? `${own} Clip(s) in der Playlist` : 'nicht in der Playlist';
  if (pat.splitOf) {
    const src = p.patterns.find((x) => x.id === pat.splitOf!.pattern);
    return `${placed}; Instrument-Pattern von "${src?.name ?? pat.splitOf.pattern}"${src ? ', synchron: Änderungen hier oder dort gelten für beide' : ''}`;
  }
  const copies = p.patterns.filter((x) => x.splitOf?.pattern === pat.id);
  if (!copies.length) return placed;
  const inSong = copies.filter((x) => clips(x.id)).length;
  const list = copies.map((x) => `"${x.name}"`).join(', ');
  return inSong
    ? `${placed}, spielt im Song über ${inSong} Instrument-Pattern(s) (${list}), synchron: Bearbeite ruhig "${pat.name}", es landet im Song`
    : `${placed}; Instrument-Patterns ${list} (auch nicht gesetzt), synchron`;
}

export function projectSummary(p: Project): string {
  const ts = p.timeSig;
  const bar = ticksPerBar(ts);
  const lines: string[] = [];
  const current = resolveCurrentPatternId();
  lines.push(`Projekt "${p.name}": ${p.bpm} BPM, Swing ${round(p.swing)}, Taktart ${ts.num}/${ts.den}, Tonart ${p.key ? `${keyLabel(p.key)} (${KEY_NAMES[p.key.root]} ${p.key.scale})` : 'nicht gesetzt'}, aktuelles Pattern ${current}`);

  lines.push(`\nChannels (${p.channels.length}):`);
  for (const c of p.channels) {
    const inst = getInstrument(c.instrumentId);
    const flags = [c.mute && 'stumm', c.solo && 'solo'].filter(Boolean).join(', ');
    lines.push(`- ${c.id} "${c.name}": ${c.instrumentId}${inst ? ` (${inst.name})` : ' (fehlt!)'}${c.pad ? ` pad=${c.pad}` : ''}${opts(c.options)}`
      + `${inst?.pitched ? ` grundton=${noteName(c.rootMidi)}` : ''}, vol ${round(c.volume)} (${toDb(c.volume)}), pan ${round(c.pan)}, → ${mixerLabel(p, c.mixerTrack)}${flags ? `, ${flags}` : ''}`);
  }

  lines.push(`\nPatterns (${p.patterns.length}):`);
  for (const pat of p.patterns) {
    const used = p.channels.flatMap((c) => {
      const d = pat.data[c.id];
      if (!d) return [];
      const steps = d.steps.filter((s) => s.on).length;
      const notes = d.notes.length;
      if (!steps && !notes) return [];
      return [`${c.name} (${[steps && `${steps} Steps`, notes && `${notes} Noten`].filter(Boolean).join(', ')})`];
    });
    lines.push(`- ${pat.id} "${pat.name}"${pat.id === current ? ' [aktuell]' : ''}: ${pat.stepCount} Steps, Länge ${patternLengthTicks(pat, ts) / bar} Takt(e); belegt: ${used.join(', ') || 'leer'}; ${splitInfo(p, pat)}`);
  }

  const clips = [...p.playlist.clips].sort((a, b) => a.start - b.start);
  lines.push(`\nPlaylist: ${p.playlist.tracks.length} Spuren, ${clips.length} Clips${clips.length ? ':' : ''}`);
  for (const c of clips) {
    const track = p.playlist.tracks.findIndex((t) => t.id === c.trackId) + 1;
    const what = c.kind === 'pattern' ? `Pattern "${p.patterns.find((x) => x.id === c.patternId)?.name ?? c.patternId}"`
      : c.kind === 'audio' ? `Audio "${p.audioAssets[c.assetId]?.name ?? c.assetId}" → ${mixerLabel(p, c.mixerTrack)}` : 'Automation';
    lines.push(`- ${c.id}: Spur ${track} "${p.playlist.tracks[track - 1]?.name ?? '?'}", ${what}, ab Takt ${round(c.start / bar + 1, 3)}, ${round(c.length / bar, 3)} Takt(e)${c.mute ? ', stumm' : ''}`);
  }

  lines.push('\nMixer (Insert-Nummer, ID, Name):');
  p.mixer.tracks.forEach((t, i) => {
    const feeds = p.channels.filter((c) => c.mixerTrack === t.id).map((c) => c.name);
    const isDefault = t.id !== MASTER_ID && !feeds.length && !t.fx.length && !t.sends.length && !t.mute && t.output === MASTER_ID && round(t.volume) === 0.8 && t.pan === 0;
    if (isDefault) return;
    const fx = t.fx.map((f) => `${f.id} ${f.type}${f.enabled ? '' : ' (aus)'}${f.mix < 1 ? ` mix ${round(f.mix)}` : ''} ${JSON.stringify(Object.fromEntries(Object.entries(f.params).map(([k, v]) => [k, round(v, 3)])))}`);
    const sends = t.sends.map((s) => `${mixerLabel(p, s.targetId)} ${round(s.amount)}${s.amount === 0 ? ' (Sidechain)' : ''}`);
    lines.push(`- ${i === 0 ? 'master' : i} ${t.id} "${t.name}": vol ${round(t.volume)} (${toDb(t.volume)}), pan ${round(t.pan)}${t.mute ? ', stumm' : ''}${t.solo ? ', solo' : ''}`
      + `${t.id !== MASTER_ID ? `, → ${mixerLabel(p, t.output)}` : ''}${sends.length ? `, Sends: ${sends.join(', ')}` : ''}${feeds.length ? `, Channels: ${feeds.join(', ')}` : ''}`
      + `${fx.length ? `\n    Fx: ${fx.join('; ')}` : ''}`);
  });
  const unused = p.mixer.tracks.length - 1 - lines.filter((l) => /^- \d+ /.test(l)).length;
  if (unused > 0) lines.push(`(${unused} weitere Inserts frei und unverändert)`);
  return lines.join('\n');
}

const getProjectTool = defineTool<Record<string, never>>({
  name: 'get_project',
  description: 'Liest den aktuellen Projektzustand: Tempo, Swing, Taktart, alle Channels (ID, Name, Instrument, Pad, Optionen, Mixer-Spur, Volume, Pan), Patterns mit Länge und belegten Channels, Playlist-Clips und Mixer-Spuren mit Effekten. Vor jeder Änderung aufrufen, wenn du den Stand nicht sicher kennst.',
  mutating: false,
  schema: obj({}),
  describe: () => ['Projekt lesen'],
  run: () => projectSummary(getProject()),
});

type PatternIn = { pattern: string | null; channel: string | null };

const getPatternTool = defineTool<PatternIn>({
  name: 'get_pattern',
  description: 'Liest den Inhalt eines Patterns: pro Channel die Steps als Muster (X laut, x normal, o Ghost, . aus, | trennt je 16 Steps) mit Velocities und die Piano-Roll-Noten als "Position Note Länge Velocity" (Position Takt.Beat.Step, 1-basiert).',
  mutating: false,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name, null für das aktuelle Pattern')),
    channel: nullable(str('Nur diesen Channel (ID oder Name), null für alle belegten')),
  }),
  describe: (i) => [`Pattern lesen: ${i.pattern ?? 'aktuelles'}${i.channel ? `, Channel ${i.channel}` : ''}`],
  run: ({ pattern, channel }) => {
    const p = getProject();
    const pat = findPattern(p, pattern);
    const ts = p.timeSig;
    const chans = channel ? [findChannel(p, channel)] : p.channels;
    const out = [`Pattern ${pat.id} "${pat.name}": ${pat.stepCount} Steps, Länge ${patternLengthTicks(pat, ts) / ticksPerBar(ts)} Takt(e); ${splitInfo(p, pat)}`];
    for (const c of chans) {
      const d = pat.data[c.id];
      const on = d?.steps.filter((s) => s.on) ?? [];
      if (!channel && !on.length && !d?.notes.length) continue;
      out.push(`\n${c.id} "${c.name}" (${c.instrumentId}${c.pad ? ` pad=${c.pad}` : ''}):`);
      if (d && on.length) {
        out.push(`  steps: ${formatSteps(d.steps, pat.stepCount)}`);
        out.push(`  velocities: ${d.steps.map((s, i) => (s.on ? `${i + 1}:${round(s.velocity)}${s.midi !== undefined ? `@${noteName(s.midi)}` : ''}` : '')).filter(Boolean).join(' ')}`);
      }
      if (d?.notes.length) {
        const notes = [...d.notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
        out.push(`  notes (${notes.length}):`);
        for (const n of notes) out.push(`    ${formatNote(n, c, ts)}`);
      }
      if (!on.length && !d?.notes.length) out.push('  leer');
    }
    if (out.length === 1) out.push('Pattern ist leer.');
    return out.join('\n');
  },
});

type InstIn = { category: string | null; text: string | null; pitched: boolean | null; pads: boolean | null; origin: OriginKind | null };

function originText(i: InstrumentInfo, long: boolean): string {
  const o = originOf(i);
  if (o.kind !== 'open-source') return 'KI-generiert';
  if (!long) return `aufgenommen, ${o.library ?? 'freie Bibliothek'}, ${o.license ?? 'Lizenz unbekannt'}`;
  const base = `Open Source, echte Aufnahme: ${[o.library, o.license && `Lizenz ${o.license}${o.licenseUrl ? ` (${o.licenseUrl})` : ''}`, o.author && `von ${o.author}`, o.url].filter(Boolean).join(', ')}`;
  return o.attributionRequired && o.attribution ? `${base}. Namensnennung Pflicht: ${o.attribution}` : base;
}

const listInstrumentsTool = defineTool<InstIn>({
  name: 'list_instruments',
  description: 'Sucht Instrumente im Katalog mit Beschreibung, Herkunft, Pads, Tonumfang und Optionen samt Wert-IDs. Der Katalog im System-Prompt ist kompakt, hier stehen die Details. Herkunft: KI-generiert heißt im Code synthetisiert, Open Source heißt echte Aufnahmen aus einer freien Sample-Bibliothek (mit Bibliothek, Lizenz, Autor).',
  mutating: false,
  schema: obj({
    category: nullable(str('Kategorie, z. B. Schlagwerk, Elektronisch')),
    text: nullable(str('Suchtext in ID, Name, Beschreibung, Tags und Bibliothek')),
    pitched: nullable(bool('true: nur tonale Instrumente, false: nur ungestimmte')),
    pads: nullable(bool('true: nur Instrumente mit Pads (Drums)')),
    origin: nullable(oneOf(['ai-generated', 'open-source'], 'ai-generated: nur synthetisierte (KI-generiert), open-source: nur aufgenommene Samples')),
  }),
  describe: (i) => [`Instrumente suchen${i.origin ? ` (${i.origin === 'open-source' ? 'Open Source' : 'KI-generiert'})` : ''}`],
  run: ({ category, text, pitched, pads, origin }) => {
    const m = getManifest();
    if (!m) throw new Error('Instrumentkatalog ist noch nicht geladen');
    const q = text?.toLowerCase();
    const list = m.instruments.filter((i) => i.available
      && (!category || i.category.toLowerCase() === category.toLowerCase())
      && (pitched === null || !!i.pitched === pitched)
      && (pads === null || isPadInstrument(i) === pads)
      && (!origin || originOf(i).kind === origin)
      && (!q || [i.id, i.name, i.description, ...(i.tags ?? []), originOf(i).library, originOf(i).author].join(' ').toLowerCase().includes(q)));
    if (!list.length) return 'Keine Treffer.';
    const full = list.length <= 12;
    return `${list.length} Treffer${full ? '' : ' (kurz, für Details enger filtern)'}:\n` + list.map((i) => {
      const head = `${i.id} "${i.name}" [${i.category}]${i.pitched ? ` tonal ${rangeFor(i, {}).map(noteName).join('-')}` : ''}`;
      if (!full) return `- ${head} (${originText(i, false)})${i.pads?.length ? ` pads: ${i.pads.map((p) => p.id).join(',')}` : ''}${PLAY_TAGS[i.id] ? `; ${PLAY_TAGS[i.id]}` : ''}`;
      const lines = [`- ${head}: ${i.description}`, ...(PLAY_HINTS[i.id] ? [`  So spielen: ${PLAY_HINTS[i.id]}`] : []), `  Herkunft: ${originText(i, true)}`];
      if (i.pads?.length) lines.push(`  pads: ${i.pads.map((p) => `${p.id} (${p.label})`).join(', ')}`);
      for (const o of i.options ?? []) {
        const scope = [o.pads && `nur pads ${o.pads.join(',')}`, o.presets && `nur presets ${o.presets.join(',')}`].filter(Boolean).join('; ');
        lines.push(`  option ${o.key} "${o.label}"${scope ? ` (${scope})` : ''}: ${o.values.map((v) => `${v.id}${v.label !== v.id ? ` (${v.label})` : ''}`).join(', ')}`);
      }
      if (i.ranges) lines.push(`  Tonumfang je Preset: ${Object.entries(i.ranges).map(([k, r]) => `${k} ${r.map(noteName).join('-')}`).join(', ')}`);
      return lines.join('\n');
    }).join('\n');
  },
});

const listEffectsTool = defineTool<{ type: string | null }>({
  name: 'list_effects',
  description: 'Listet die verfügbaren Mixer-Effekte mit Parametern (ID, Bereich, Einheit, Standard, Auswahlwerte). Effekttypen und Grenzen kommen zur Laufzeit aus der Registry.',
  mutating: false,
  schema: obj({ type: nullable(str('Nur diesen Effekttyp')) }),
  describe: () => ['Effekte auflisten'],
  run: ({ type }) => {
    const defs = type ? [getFx(type)].filter((d) => !!d) : listFx();
    if (!defs.length) return type ? `Effekt "${type}" gibt es nicht. Verfügbar: ${listFx().map((d) => d.type).join(', ')}` : 'Keine Effekte registriert.';
    return defs.map((d) => {
      const params = d.params.map((ps) => {
        const choices = ps.choices ? ` Auswahl ${ps.choices.map((c) => `${c.value}=${c.label}`).join('/')}` : '';
        return `  ${ps.id} "${ps.name}": ${ps.min}..${ps.max}${ps.unit ? ` ${ps.unit}` : ''}, Standard ${ps.default}${choices}`;
      });
      const presets = d.presets?.length ? `\n  Presets: ${d.presets.map((pr) => (type ? `${pr.name} (${Object.entries(pr.params).map(([k, v]) => `${k}=${v}`).join(' ')})` : pr.name)).join('; ')}` : '';
      return `${d.type} "${d.name}"${d.category ? ` [${d.category}]` : ''}${d.sidechain ? ' (Sidechain-Eingang)' : ''}\n${params.join('\n')}${presets}`;
    }).join('\n');
  },
});

const getSelectionTool = defineTool<Record<string, never>>({
  name: 'get_selection',
  description: 'Liest ausführlich, was der Nutzer gerade in der Oberfläche ausgewählt hat: aktuelles Pattern, Channel, markierte Piano-Roll-Noten (bis 500 mit allen Daten), Playlist-Clips, Mixer-Spur und Transport. Wie der studio_context, nur mit mehr Noten.',
  mutating: false,
  schema: obj({}),
  describe: () => ['Auswahl lesen'],
  run: () => buildUiContext(undefined, { maxNotes: 500 }),
});

export const READ_TOOLS = [getProjectTool, getPatternTool, getSelectionTool, listInstrumentsTool, listEffectsTool];
