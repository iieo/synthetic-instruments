import { getEngine } from '../../audio/engine';
import { applyMasteringChain, MASTERING_MARK, MASTERING_STYLES, type MasteringStyle } from '../../audio/fx/presets';
import { getFx, listFx, resolveFxParams, type FxDefinition } from '../../audio/fx/registry';
import { getInstrument, isPadInstrument } from '../../engine/manifest';
import { emptyStep } from '../../model/defaults';
import { patternLengthTicks, secondsToTicks, ticksPerBar } from '../../model/time';
import { MASTER_ID, MAX_PATTERN_STEPS, TICKS_PER_STEP, type Channel, type Clip, type MixerTrack, type Note, type Pattern, type Project, type Step } from '../../model/types';
import { drumRole, type DrumRole } from '../../music/rhythm';
import type { NoteInput } from '../../store/slices/patterns';
import { getProject, useStudio } from '../../store';
import { ensureInserts } from './inserts';
import { findChannel, findMixerTrack, findPattern, MAX_ARRANGE_ACTIONS, MAX_NOTE_BARS, MAX_SONG_BARS, mixerLabel, round, toDb, trackName } from '../notation';
import { arr, bool, int, nullable, num, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

// ---------- playlist ----------

type ArrangeAction = {
  action: 'place' | 'edit' | 'remove' | 'clear';
  pattern: string | null; clip_id: string | null; track: number | null; start_bar: number | null; bars: number | null; vary_last: boolean | null;
  mute?: boolean | null; cut_start?: number | null;
};

const isDrumChannel = (ch: Channel) => {
  const inst = getInstrument(ch.instrumentId);
  return (!!inst && isPadInstrument(inst)) || drumRole(ch.pad, ch.name) !== null;
};

interface OneShots { crash: string[]; fill: string[] }

/** Drum hits that only belong once per section: a crash in the first bar, a fill (toms, crash or a dense last bar) in the last. */
function oneShots(p: Project, pat: Pattern): OneShots {
  const bar = ticksPerBar(p.timeSig);
  const len = patternLengthTicks(pat, p.timeSig);
  const bars = Math.round(len / bar);
  const hits: { tick: number; role: DrumRole | null; ch: string }[] = [];
  for (const ch of p.channels) {
    const d = pat.data[ch.id];
    if (!d || !isDrumChannel(ch)) continue;
    d.steps.forEach((st, i) => { if (st.on) hits.push({ tick: i * TICKS_PER_STEP, role: drumRole(ch.pad, ch.name), ch: ch.name }); });
    for (const n of d.notes) if (!n.mute) hits.push({ tick: n.start, role: drumRole(n.pad ?? ch.pad, n.pad ? '' : ch.name), ch: ch.name });
  }
  const names = (list: typeof hits) => [...new Set(list.map((h) => h.ch))];
  const crash = names(hits.filter((h) => h.role === 'crash' && h.tick < bar));
  if (bars < 2) return { crash, fill: [] };
  const last = hits.filter((h) => h.tick >= len - bar);
  const rest = hits.filter((h) => h.tick < len - bar);
  const avg = rest.length / (bars - 1);
  const toms = (l: typeof hits) => l.filter((h) => h.role === 'tom').length;
  const fill = toms(last) > toms(rest) / (bars - 1) || last.some((h) => h.role === 'crash') || (last.length >= avg + 3 && last.length >= 1.4 * avg);
  return { crash, fill: fill ? names(last.filter((h) => h.role !== 'kick' && h.role !== 'hat')) : [] };
}

function repeatWarning(p: Project, pat: Pattern, start: number, length: number): string | null {
  const bar = ticksPerBar(p.timeSig);
  const patLen = patternLengthTicks(pat, p.timeSig);
  if (length <= patLen) return null;
  const reps = Math.ceil(length / patLen);
  const { crash, fill } = oneShots(p, pat);
  const head = `"${pat.name}" ist ${round(patLen / bar, 2)} Takte lang, der Clip ${round(length / bar, 2)}: das Pattern läuft ${reps}-mal hintereinander.`;
  if (!crash.length && !fill.length) return `Hinweis: ${head}`;
  const at = (offset: number, from: number, to: number) => Array.from({ length: reps }, (_, k) => k)
    .filter((k) => k >= from && k < to && k * patLen + offset < length).map((k) => round((start + k * patLen + offset) / bar + 1, 2));
  const parts = [
    crash.length && `der Crash aus Takt 1 (${crash.join(', ')}) auch in Song-Takt ${at(0, 1, reps).join(', ')}`,
    fill.length && `der Fill im letzten Takt (${fill.join(', ')}) auch in Song-Takt ${at(patLen - bar, 0, reps - 1).join(', ')}`,
  ].filter(Boolean);
  return `Achtung: ${head} Dadurch klingt ${parts.join(' und ')}, also mitten im Teil. Abhilfe: place mit vary_last true (Crash nur am Anfang, Fill nur am Ende) oder das Pattern so lang wie den Teil schreiben (Steps bis ${MAX_PATTERN_STEPS}, Noten bis ${MAX_NOTE_BARS} Takte).`;
}

/**
 * Writes "<Pattern> (<n> Takte)": the pattern repeated over `length`, with the drum crash of bar 1 only in the
 * first pass and the drum fill of the last bar only in the last pass (earlier passes repeat the bar before).
 */
function variedPattern(p: Project, pat: Pattern, length: number): { pattern: Pattern; note: string } {
  const bar = ticksPerBar(p.timeSig);
  const patLen = patternLengthTicks(pat, p.timeSig);
  const steps = Math.ceil(length / TICKS_PER_STEP);
  if (steps > MAX_PATTERN_STEPS) throw new Error(`vary_last geht bis ${MAX_PATTERN_STEPS} Steps (${round((MAX_PATTERN_STEPS * TICKS_PER_STEP) / bar, 2)} Takte). Setz den Teil in zwei Clips, jeden mit vary_last`);
  const reps = Math.ceil(length / patLen);
  const patBars = Math.round(patLen / bar);
  const { crash, fill } = oneShots(p, pat);
  const dropFill = fill.length > 0 && patBars >= 2;
  const isCrash = (ch: Channel, pad?: string) => drumRole(pad ?? ch.pad, pad ? '' : ch.name) === 'crash';
  const lastBar = patLen - bar;
  const name = `${pat.name} (${round(length / bar, 2)} Takte)`;
  const a = useStudio.getState();
  const existing = getProject().patterns.find((x) => x.name === name);
  const id = existing?.id ?? a.addPattern(name);
  a.setPatternStepCount(id, steps);
  for (const ch of p.channels) {
    const d = pat.data[ch.id];
    const drum = isDrumChannel(ch);
    if (!d || (!d.notes.length && !d.steps.some((x) => x.on))) { a.clearChannelInPattern(id, ch.id); continue; }
    const out: Step[] = Array.from({ length: steps }, emptyStep);
    const notes: NoteInput[] = [];
    for (let k = 0; k < reps; k++) {
      const offset = k * patLen;
      const noFill = drum && dropFill && k < reps - 1;
      // In a pass without fill the last bar plays the bar before it.
      const srcTick = (t: number) => (noFill && t >= lastBar ? t - bar : t);
      for (let t = 0; t < patLen; t += TICKS_PER_STEP) {
        const i = (offset + t) / TICKS_PER_STEP;
        if (i >= steps) break;
        const st = d.steps[srcTick(t) / TICKS_PER_STEP];
        if (!st?.on) continue;
        if (drum && isCrash(ch) && ((k > 0 && t < bar) || (noFill && t >= lastBar))) continue;
        out[i] = { ...st };
      }
      const src: Note[] = noFill ? [...d.notes.filter((n) => n.start < lastBar), ...d.notes.filter((n) => n.start >= lastBar - bar && n.start < lastBar).map((n) => ({ ...n, start: n.start + bar }))] : d.notes;
      for (const n of src) {
        if (drum && isCrash(ch, n.pad) && ((k > 0 && n.start < bar) || (noFill && n.start >= lastBar))) continue;
        const start = offset + n.start;
        if (start >= length) continue;
        const { id: _id, ...rest } = n;
        notes.push({ ...rest, start, length: Math.min(n.length, length - start) });
      }
    }
    a.setSteps(id, ch.id, out);
    a.setNotes(id, ch.id, notes);
  }
  const done = [
    crash.length && reps > 1 && `Crash (${crash.join(', ')}) nur im ersten Durchlauf`,
    dropFill && `Fill (${fill.join(', ')}) nur im letzten Takt`,
  ].filter(Boolean);
  const note = `vary_last: "${name}" geschrieben, ${reps} Durchläufe von "${pat.name}"${done.length ? `, ${done.join(', ')}` : ', keine Crashes oder Fills gefunden'}. Spätere Änderungen an "${pat.name}" erreichen es nicht; danach erneut mit vary_last setzen.`;
  return { pattern: getProject().patterns.find((x) => x.id === id)!, note };
}

function freeTrack(p: Project, start: number, end: number): number {
  const i = p.playlist.tracks.findIndex((t) => !p.playlist.clips.some((c) => c.trackId === t.id && c.start < end && c.start + c.length > start));
  return i < 0 ? p.playlist.tracks.length : i;
}

/** One line per clip for tool results, e.g. "Clip x Audio „Aufnahme 3“ Spur 4 „Gesang“, Takt 9 bis 17, stumm". */
export function clipSummary(p: Project, c: Clip): string {
  const bar = ticksPerBar(p.timeSig);
  const ti = p.playlist.tracks.findIndex((t) => t.id === c.trackId);
  const what = c.kind === 'pattern' ? `Pattern „${p.patterns.find((x) => x.id === c.patternId)?.name ?? c.patternId}“`
    : c.kind === 'audio' ? `Audio „${p.audioAssets[c.assetId]?.name ?? c.assetId}“`
      : `Automation „${p.automations.find((a) => a.id === c.automationId)?.name ?? c.automationId}“`;
  return `Clip ${c.id} ${what} Spur ${ti + 1} „${p.playlist.tracks[ti]?.name ?? '?'}“, Takt ${round(c.start / bar + 1, 3)} bis ${round((c.start + c.length) / bar + 1, 3)}${c.mute ? ', stumm' : ''}`;
}

/** The edit action of arrange: move, retrack, resize, trim the start, mute. One undo step per clip. */
function editClip(act: ArrangeAction): string {
  const p = getProject();
  const c = p.playlist.clips.find((x) => x.id === act.clip_id);
  if (!c) throw new Error(`Clip "${act.clip_id}" gibt es nicht`);
  const bar = ticksPerBar(p.timeSig);
  const patch: Partial<Clip> & { id: string } = { id: c.id };
  let start = c.start, length = c.length, offset = c.offset;
  if (act.cut_start != null && act.cut_start !== 0) {
    const cut = Math.max(-offset, Math.min(length - 1, Math.round(act.cut_start * bar)));
    start += cut; offset += cut; length -= cut;
  }
  if (act.start_bar != null) {
    if (act.start_bar < 1) throw new Error('start_bar beginnt bei 1');
    start = Math.round((act.start_bar - 1) * bar);
  }
  if (act.bars != null) {
    if (act.bars <= 0) throw new Error('bars muss größer als 0 sein');
    length = Math.max(1, Math.round(act.bars * bar));
  }
  let note = '';
  if (c.kind === 'audio') {
    const a = p.audioAssets[c.assetId];
    const max = a ? Math.max(1, secondsToTicks(a.frames / a.sampleRate, p.bpm) - offset) : length;
    if (length > max) { length = max; note = ' (gekürzt auf das Ende der Aufnahme)'; }
  }
  if (start + length > MAX_SONG_BARS * bar) throw new Error(`Der Clip reicht bis Takt ${round((start + length) / bar + 1, 2)}. Der Song darf höchstens ${MAX_SONG_BARS} Takte lang sein`);
  Object.assign(patch, { start, length, offset });
  if (act.track != null) {
    if (act.track < 1 || act.track > 64) throw new Error('track liegt zwischen 1 und 64');
    while (act.track > getProject().playlist.tracks.length) useStudio.getState().addPlaylistTrack();
    patch.trackId = getProject().playlist.tracks[act.track - 1].id;
  }
  if (act.mute != null) patch.mute = act.mute;
  useStudio.getState().updateClips([patch]);
  const now = getProject().playlist.clips.find((x) => x.id === c.id)!;
  return `Geändert: ${clipSummary(getProject(), now)}${note}`;
}

const arrange = defineTool<{ actions: ArrangeAction[] }>({
  name: 'arrange',
  description: 'Bearbeitet die Playlist (Song-Modus) in Takten. place setzt ein Pattern (start_bar 1-basiert, null: hinter den letzten Clip; bars null: Patternlänge; ist der Clip länger als das Pattern, wiederholt es sich, und das Ergebnis warnt, wenn dadurch ein Crash aus Takt 1 oder ein Fill aus dem letzten Takt mitten im Teil erklingt; jeder Clip endet bis Takt 1000). vary_last true schreibt dafür ein Pattern "<Pattern> (<n> Takte)" über die ganze Clip-Länge, in dem der Crash nur am Anfang und der Fill nur am Ende spielt (bis 256 Steps). Besser ist meist, den Teil gleich so lang zu schreiben, wie er im Song steht. Jedes Instrument des Patterns landet automatisch auf seiner eigenen Spur, benannt wie der Channel, als Pattern "<Pattern> · <Channel>" mit nur diesem Channel; der Klang bleibt gleich. Diese Instrument-Patterns bleiben mit dem Quell-Pattern synchron: Änderungen an "Chorus" (write_notes, set_steps, humanize, drum_fill …) landen auch im Song, neue Channels in "Chorus" bekommen eigene Clips. track gilt nur für leere Patterns (1-basiert, null: erste freie Spur). edit ändert einen vorhandenen Clip per clip_id, auch Audio- und Aufnahme-Clips: start_bar verschiebt, track legt ihn auf eine andere Spur (1-basiert, fehlende Spuren entstehen), bars setzt die Länge (Audio höchstens bis zum Ende der Aufnahme), cut_start schneidet so viele Takte vorne ab (der Rest bleibt, wo er klang), mute schaltet stumm oder wieder an; null lässt das Feld unverändert. remove entfernt einen Clip per clip_id. clear entfernt alle Clips, oder nur die eines Patterns samt seiner Instrument-Clips, wenn pattern gesetzt ist. Aktionen laufen der Reihe nach.',
  mutating: true,
  schema: obj({
    actions: arr(obj({
      action: oneOf(['place', 'edit', 'remove', 'clear']),
      pattern: nullable(str('Pattern-ID oder Name')),
      clip_id: nullable(str()),
      track: nullable(int('Playlist-Spur, 1-basiert, nur für leere Patterns; sonst null')),
      start_bar: nullable(num('Starttakt, 1-basiert')),
      bars: nullable(num('Länge in Takten')),
      vary_last: nullable(bool('nur bei place: Crash nur im ersten, Fill nur im letzten Durchlauf, wenn der Clip länger als das Pattern ist; null: false')),
      mute: nullable(bool('nur bei edit: stumm schalten (true) oder wieder hörbar (false)')),
      cut_start: nullable(num('nur bei edit: Takte, die vorne abgeschnitten werden')),
    })),
  }),
  describe: (i) => i.actions.map((a) => (a.action === 'place'
    ? `Setze ${a.pattern ?? '?'} ab Takt ${a.start_bar ?? 'Ende'}${a.bars !== null ? `, ${a.bars} Takte` : ''}${a.track !== null ? `, Spur ${a.track}` : ''}${a.vary_last ? ', Fill nur am Ende' : ''}`
    : a.action === 'edit' ? `Ändere Clip ${a.clip_id}${[
      a.start_bar != null && `nach Takt ${a.start_bar}`, a.track != null && `auf Spur ${a.track}`, a.bars != null && `${a.bars} Takte lang`,
      a.cut_start && `vorne ${a.cut_start} Takte kürzer`, a.mute != null && (a.mute ? 'stumm' : 'hörbar'),
    ].filter(Boolean).map((x) => `, ${x}`).join('')}`
      : a.action === 'remove' ? `Entferne Clip ${a.clip_id}` : `Leere Playlist${a.pattern ? ` (nur ${a.pattern})` : ''}`)),
  run: ({ actions }) => {
    if (actions.length > MAX_ARRANGE_ACTIONS) throw new Error(`Höchstens ${MAX_ARRANGE_ACTIONS} Aktionen pro Aufruf`);
    const out: string[] = [];
    const a = useStudio.getState();
    for (const act of actions) {
      const p = getProject();
      const bar = ticksPerBar(p.timeSig);
      if (act.action === 'place') {
        if (!act.pattern) throw new Error('place braucht pattern');
        let pat = findPattern(p, act.pattern);
        if (act.start_bar !== null && act.start_bar < 1) throw new Error('start_bar beginnt bei 1');
        if (act.bars !== null && act.bars <= 0) throw new Error('bars muss größer als 0 sein');
        const songEnd = p.playlist.clips.reduce((m, c) => Math.max(m, c.start + c.length), 0);
        const start = act.start_bar !== null ? Math.round((act.start_bar - 1) * bar) : Math.ceil(songEnd / bar) * bar;
        const length = act.bars !== null ? Math.round(act.bars * bar) : patternLengthTicks(pat, p.timeSig);
        if (length < 1) throw new Error('bars ist zu klein für einen Clip');
        if (start + length > MAX_SONG_BARS * bar) {
          throw new Error(`Der Clip reicht bis Takt ${round((start + length) / bar, 2)}. Der Song darf höchstens ${MAX_SONG_BARS} Takte lang sein`);
        }
        let warning = repeatWarning(p, pat, start, length);
        if (act.vary_last && length > patternLengthTicks(pat, p.timeSig)) {
          const v = variedPattern(p, pat, length);
          pat = v.pattern;
          warning = v.note;
        }
        let ti = act.track !== null ? act.track - 1 : freeTrack(getProject(), start, start + length);
        if (ti < 0 || ti > 63) throw new Error('track liegt zwischen 1 und 64');
        while (ti >= getProject().playlist.tracks.length) a.addPlaylistTrack();
        const trackId = getProject().playlist.tracks[ti].id;
        const id = a.placeClip({ kind: 'pattern', patternId: pat.id, trackId, start, length });
        const split = a.splitClipsByChannel([id]);
        const range = `Takt ${round(start / bar + 1, 3)} bis ${round((start + length) / bar + 1, 3)}`;
        if (!split.clips.length) {
          out.push(`Clip ${id}: "${pat.name}" (leer) Spur ${ti + 1}, ${range}`);
          continue;
        }
        const np = getProject();
        const parts = split.clips.map((c) => {
          const ch = np.channels.find((x) => x.id === c.channelId);
          return `Clip ${c.clipId} ${ch?.name ?? '?'} Spur ${np.playlist.tracks.findIndex((t) => t.id === c.trackId) + 1}`;
        });
        out.push(`"${pat.name}" ${range}: ${parts.join('; ')}`);
        if (warning) out.push(`  ${warning}`);
      } else if (act.action === 'edit') {
        out.push(editClip(act));
      } else if (act.action === 'remove') {
        const c = p.playlist.clips.find((x) => x.id === act.clip_id);
        if (!c) throw new Error(`Clip "${act.clip_id}" gibt es nicht`);
        a.removeClip(c.id);
        out.push(`Clip ${c.id} entfernt`);
      } else {
        const target = act.pattern ? findPattern(p, act.pattern) : null;
        const ids = target ? new Set(p.patterns.filter((x) => x.id === target.id || x.splitOf?.pattern === target.id || x.name.startsWith(`${target.name} · `)).map((x) => x.id)) : null;
        const clips = p.playlist.clips.filter((c) => !ids || (c.kind === 'pattern' && ids.has(c.patternId)));
        for (const c of clips) a.removeClip(c.id);
        out.push(`${clips.length} Clips entfernt`);
      }
    }
    // A built arrangement is what the user wants to hear: Space should play the song with its playhead, not loop one pattern.
    if (actions.some((x) => x.action === 'place')) {
      const { transport } = getEngine();
      if (!transport.state.playing && transport.state.mode !== 'song') transport.setMode('song');
    }
    return out.join('\n');
  },
  summary: (_i, r) => {
    const lines = r.split('\n');
    const edited = lines.filter((l) => l.startsWith('Geändert:')).length;
    const placed = lines.filter((l) => !l.startsWith('  ') && !l.endsWith('entfernt') && !l.startsWith('Geändert:')).reduce((n, l) => n + (l.match(/Clip \S+ /g)?.length ?? 0), 0);
    const removed = lines.filter((l) => l.endsWith(' entfernt') && l.startsWith('Clip ')).length
      + lines.reduce((n, l) => n + Number(/^(\d+) Clips entfernt/.exec(l)?.[1] ?? 0), 0);
    return `Playlist: ${[placed && `${placed} ${placed === 1 ? 'Clip' : 'Clips'} gesetzt`, edited && `${edited} geändert`, removed && `${removed} entfernt`].filter(Boolean).join(', ') || 'bearbeitet'}`;
  },
});

const splitByInstrument = defineTool<{ clip_ids: string[] | null }>({
  name: 'split_by_instrument',
  description: 'Teilt Pattern-Clips der Playlist nach Instrumenten auf: jeder Channel bekommt eine eigene Spur (benannt und gefärbt wie der Channel) und darauf einen Clip mit einem Pattern "<Pattern> · <Channel>", das nur diesen Channel enthält, an derselben Stelle mit gleicher Länge, Versatz und Stummschaltung. Der Klang bleibt gleich. Nötig nur für ältere Arrangements, arrange macht das beim Setzen selbst. clip_ids null: alle Pattern-Clips.',
  mutating: true,
  schema: obj({ clip_ids: nullable(arr(str('Clip-ID'), 'nur diese Clips, null: alle')) }),
  describe: (i) => [i.clip_ids ? `${i.clip_ids.length} Clips nach Instrumenten aufteilen` : 'Alle Pattern-Clips nach Instrumenten aufteilen'],
  run: ({ clip_ids }) => {
    const p = getProject();
    for (const id of clip_ids ?? []) if (!p.playlist.clips.some((c) => c.id === id)) throw new Error(`Clip "${id}" gibt es nicht`);
    const r = useStudio.getState().splitClipsByChannel(clip_ids ?? undefined);
    if (!r.sources) return 'Keine Pattern-Clips mit Inhalt gefunden, nichts geändert.';
    const np = getProject();
    const bar = ticksPerBar(np.timeSig);
    const perTrack = new Map<string, number>();
    for (const c of r.clips) perTrack.set(c.trackId, (perTrack.get(c.trackId) ?? 0) + 1);
    const tracks = [...perTrack].map(([id, n]) => {
      const i = np.playlist.tracks.findIndex((t) => t.id === id);
      return `Spur ${i + 1} "${np.playlist.tracks[i]?.name}": ${n} ${n === 1 ? 'Clip' : 'Clips'}`;
    });
    const end = r.clips.reduce((m, c) => Math.max(m, ...np.playlist.clips.filter((x) => x.id === c.clipId).map((x) => x.start + x.length)), 0);
    return [
      `${r.sources} Clips auf ${r.clips.length} Instrument-Clips verteilt, ${r.newPatterns} neue Patterns, ${r.newTracks} neue Spuren, bis Takt ${round(end / bar + 1, 2)}.`,
      ...tracks,
    ].join('\n');
  },
  summary: (_i, r) => (r.startsWith('Keine') ? 'Nichts aufzuteilen' : `Playlist nach Instrumenten aufgeteilt (${r.split('\n').length - 1} Spuren)`),
});

// ---------- mixer ----------

type TrackChange = { track: string; name: string | null; volume: number | null; pan: number | null; mute: boolean | null; solo: boolean | null; output: string | null };
type MixerIn = { track_changes: TrackChange[]; routes: { channel: string; track: string }[]; sends: { from: string; to: string; amount: number }[] };

const trackLine = (p: Project, t: MixerTrack) =>
  `${mixerLabel(p, t.id)} "${t.name}": vol ${round(t.volume)} (${toDb(t.volume)}), pan ${round(t.pan)}${t.mute ? ', stumm' : ''}${t.solo ? ', solo' : ''}${t.id !== MASTER_ID ? `, → ${mixerLabel(p, t.output)}` : ''}`;

const mixer = defineTool<MixerIn>({
  name: 'mixer',
  description: 'Mixer-Änderungen in einem Aufruf: track_changes (Volume 0 bis 1.25 linear, 0.8 ist Standard; Pan -1 bis 1; Mute, Solo, Name, Ausgang einer Insert-Spur), routes (Channel auf Insert-Spur oder master leiten) und sends (Send-Pegel 0 bis 1 von einer Spur zu einer anderen, 0 entfernt). Spuren als "master" oder Insert-Nummer wie "3". Leere Listen für Teile, die sich nicht ändern sollen. Felder mit null bleiben unverändert.',
  mutating: true,
  schema: obj({
    track_changes: arr(obj({
      track: str('master oder Insert-Nummer'),
      name: nullable(str()),
      volume: nullable(num()),
      pan: nullable(num()),
      mute: nullable(bool()),
      solo: nullable(bool()),
      output: nullable(str('Ziel-Spur des Ausgangs, nur bei Inserts')),
    })),
    routes: arr(obj({ channel: str('Channel-ID oder Name'), track: str('master oder Insert-Nummer') })),
    sends: arr(obj({ from: str('Insert-Nummer'), to: str('Ziel: master oder Insert-Nummer'), amount: num('0 bis 1, 0 entfernt den Send') })),
  }),
  describe: (i) => [
    ...i.track_changes.map((c) => `Spur ${c.track}: ${[
      c.name && `Name ${c.name}`, c.volume !== null && `Vol ${c.volume}`, c.pan !== null && `Pan ${c.pan}`,
      c.mute !== null && (c.mute ? 'stumm' : 'laut'), c.solo !== null && (c.solo ? 'Solo' : 'kein Solo'), c.output && `Ausgang ${c.output}`,
    ].filter(Boolean).join(', ')}`),
    ...i.routes.map((r) => `Channel ${r.channel} → ${r.track}`),
    ...i.sends.map((s) => `Send ${s.from} → ${s.to}: ${s.amount}`),
  ],
  run: ({ track_changes, routes, sends }) => {
    ensureInserts([...track_changes.flatMap((c) => [c.track, c.output]), ...routes.map((r) => r.track), ...sends.flatMap((x) => [x.from, x.to])]);
    const p = getProject();
    const a = useStudio.getState();
    // Resolve everything first, so a bad reference changes nothing.
    const changes = track_changes.map((c) => {
      if (c.volume !== null && (c.volume < 0 || c.volume > 1.25)) throw new Error('Volume liegt zwischen 0 und 1.25');
      if (c.pan !== null && (c.pan < -1 || c.pan > 1)) throw new Error('Pan liegt zwischen -1 und 1');
      const t = findMixerTrack(p, c.track);
      const out = c.output !== null ? findMixerTrack(p, c.output) : null;
      if (out && t.id === MASTER_ID) throw new Error('Der Master hat keinen einstellbaren Ausgang');
      return { t, c, out };
    });
    const rs = routes.map((r) => ({ ch: findChannel(p, r.channel), t: findMixerTrack(p, r.track) }));
    const ss = sends.map((s) => {
      if (s.amount < 0 || s.amount > 1) throw new Error('Send-Pegel liegt zwischen 0 und 1');
      const from = findMixerTrack(p, s.from);
      if (from.id === MASTER_ID) throw new Error('Der Master hat keine Sends');
      return { from, to: findMixerTrack(p, s.to), amount: s.amount };
    });
    const notes: string[] = [];
    for (const { t, c, out } of changes) {
      const patch: Partial<MixerTrack> = {};
      if (c.name !== null) patch.name = c.name;
      if (c.volume !== null) patch.volume = c.volume;
      if (c.pan !== null) patch.pan = c.pan;
      if (c.mute !== null) patch.mute = c.mute;
      if (c.solo !== null) patch.solo = c.solo;
      if (out) patch.output = out.id;
      a.updateMixerTrack(t.id, patch);
      if (out && getProject().mixer.tracks.find((x) => x.id === t.id)!.output !== out.id) notes.push(`Ausgang ${mixerLabel(p, t.id)} → ${mixerLabel(p, out.id)} abgelehnt (Schleife)`);
    }
    for (const { ch, t } of rs) a.updateChannel(ch.id, { mixerTrack: t.id });
    for (const { from, to, amount } of ss) {
      a.setSend(from.id, to.id, amount);
      const has = getProject().mixer.tracks.find((x) => x.id === from.id)!.sends.some((x) => x.targetId === to.id);
      if (amount > 0 && !has) notes.push(`Send ${mixerLabel(p, from.id)} → ${mixerLabel(p, to.id)} abgelehnt (Schleife oder gleiche Spur)`);
    }
    const np = getProject();
    const touched = new Set([...changes.map((x) => x.t.id), ...rs.map((x) => x.t.id), ...ss.map((x) => x.from.id)]);
    return [
      ...np.mixer.tracks.filter((t) => touched.has(t.id)).map((t) => trackLine(np, t)
        + (t.sends.length ? `, Sends ${t.sends.map((s) => `${mixerLabel(np, s.targetId)} ${round(s.amount)}`).join(', ')}` : '')),
      ...rs.map(({ ch, t }) => `Channel ${ch.name} → ${mixerLabel(np, t.id)}`),
      ...notes,
    ].join('\n') || 'Nichts geändert.';
  },
  summary: (i) => `Mixer: ${[
    i.track_changes.length && i.track_changes.map((c) => trackName(c.track)).join(', '),
    i.routes.length && `${i.routes.length} ${i.routes.length === 1 ? 'Routing' : 'Routings'}`,
    i.sends.length && `${i.sends.length} ${i.sends.length === 1 ? 'Send' : 'Sends'}`,
  ].filter(Boolean).join(', ')} geändert`,
});

// ---------- effects ----------

type ParamPair = { id: string; value: number };

function checkParams(def: FxDefinition, pairs: ParamPair[]): { values: Record<string, number>; notes: string[] } {
  const values: Record<string, number> = {};
  const notes: string[] = [];
  for (const { id, value } of pairs) {
    const spec = def.params.find((ps) => ps.id === id);
    if (!spec) throw new Error(`${def.type} hat keinen Parameter "${id}". Parameter: ${def.params.map((ps) => ps.id).join(', ')}`);
    if (spec.choices && !spec.choices.some((c) => c.value === value)) {
      throw new Error(`${id} erlaubt nur ${spec.choices.map((c) => `${c.value} (${c.label})`).join(', ')}`);
    }
    const clamped = resolveFxParams(def, { [id]: value })[id];
    if (clamped !== value) notes.push(`${id} auf ${clamped} begrenzt (${spec.min} bis ${spec.max})`);
    values[id] = clamped;
  }
  return { values, notes };
}

function requireFx(type: string): FxDefinition {
  const def = getFx(type);
  if (!def) throw new Error(`Effekt "${type}" gibt es nicht. Verfügbar: ${listFx().map((d) => d.type).join(', ')}`);
  return def;
}

const fxParamsArg = (d: string) => arr(obj({ id: str('Parameter-ID'), value: num() }), d);
const fmtParams = (ps: ParamPair[] | null) => (ps?.length ? ps.map((x) => `${x.id}=${x.value}`).join(', ') : '');

type AddFxIn = { track: string; type: string; preset: string | null; params: ParamPair[] | null; mix: number | null; position: number | null };

const addEffect = defineTool<AddFxIn>({
  name: 'add_effect',
  description: [
    'Fügt einer Mixer-Spur einen Effekt hinzu. Parameter-IDs und Bereiche stehen in list_effects (einmal pro Effekttyp reicht, für ein Preset allein brauchst du es nicht); Werte außerhalb des Bereichs werden begrenzt. mix ist Dry/Wet 0 bis 1. position 0-basiert in der Effektkette, null hängt hinten an. preset lädt ein benanntes Preset des Effekts, params überschreiben einzelne Werte daraus. Liefert die Slot-ID.',
    `Presets je Typ: ${listFx().filter((d) => d.presets?.length).map((d) => `${d.type}: ${d.presets!.map((pr) => pr.name).join(', ')}`).join('; ')}.`,
    'Typen: eq, filter, compressor (sidechain), limiter, noise-gate (Gate und Expander, sidechain), deesser, transient, distortion, amp (Gitarrenverstärker mit Box), bitcrusher, tape (Tape und Vinyl: Sättigung, Wow, Flutter, Rauschen, Knistern), chorus, flanger, phaser, tremolo (Tremolo und Auto-Pan, tempo-synchron), pitch (Pitch-Shifter für Vocal Chops), stereo-imager (Breite, Haas), delay, reverb, gate-shaper, pumper, autotune, gain.',
    'amp: model 1 Amerikanisch (Fender Hot Rod/Deluxe, gläsern, leicht ausgehöhlt), 2 Britisch (EL84, AC30/Orange, Biss in den oberen Mitten, frühes Anzerren), 3 Britisch High Gain; cab 1 1x12 offen, 2 2x12 offen, 3 2x12 Alnico, 4 4x12 geschlossen, 5 Kleiner Lautsprecher, 6 Telefon. Startwerte: Fender clean gain 4 bass -1 treble 3 cab 2; Fender crunch gain 17 mid 3 treble 3 presence 2 cab 2; Britisch chime model 2 gain 6 treble 3 presence 2 cab 3; Britisch crunch model 2 gain 15 mid 2 treble 2 cab 3. amp steht auf der Gitarrenspur vor EQ und Kompressor, slot mix 1.',
    'Klangrezepte: Strokes-Gitarre amp "Strokes Rhythmus" (Fender, gain 13, mid 3, treble 2, cab 1), Lead amp "Strokes Lead" (gain 15, Präsenz -2) mit delay "Slapback", optional chorus "Gitarre dezent", kein Hall. Gain über 20, Höhen und Präsenz über +2 machen clean aufgenommene Gitarren metallisch und kratzig. Strokes-Gesang amp "Kleiner Verstärker Gesang" oder eq "Telefonstimme" plus distortion, compressor "Gesang modern", kein Hall. Trockene dichte Drums: compressor "Drums trocken und dicht", noise-gate "Drums trocken". Großer Pop-Gesang (BERQ, Levin Liam): deesser, compressor "Gesang modern", eq "Gesang Luft", auf Sends reverb "Nur Platte" und delay "Gesang Throw 1/4"; Dopplung mit chorus "Dopplung" oder stereo-imager haas 10 bis 18 ms. Electropop (Tove Lo): compressor "Sidechain Pumpen hart" mit Send von der Kick oder pumper, filter "Pad dunkel atmend", bitcrusher "Lo-Fi Hauch", pitch "Vocal Chop hoch" plus gate-shaper. Akustik-Poprock: eq "Akustikgitarre hell", compressor "Akustikgitarre", reverb "Drum Room" für Stomps und Claps, compressor "Bus Glue" auf dem Bus. Boom-Bap und Cro: tape "Boom-Bap Drums" auf den Drums, tape "Vinyl" oder "Lo-Fi Hip-Hop" auf Keys und Gitarre, eq "Klavier warm". Filter-Sweeps und Riser: filter mit Automation der frequency.',
  ].join(' '),
  mutating: true,
  schema: obj({
    track: str('master oder Insert-Nummer'),
    type: str('Effekttyp aus list_effects'),
    preset: nullable(str('Name eines Presets des Effekts, null: keins')),
    params: nullable(fxParamsArg('Startwerte, null: Standardwerte bzw. Preset')),
    mix: nullable(num()),
    position: nullable(int()),
  }),
  describe: (i) => [`Effekt ${i.type} auf Spur ${i.track}`, i.preset && `Preset ${i.preset}`, fmtParams(i.params) && `Parameter: ${fmtParams(i.params)}`, i.mix !== null && `Mix ${i.mix}`].filter((x): x is string => !!x),
  run: (i) => {
    ensureInserts([i.track]);
    const p = getProject();
    const t = findMixerTrack(p, i.track);
    const def = requireFx(i.type);
    let base: Record<string, number> = {};
    if (i.preset) {
      const preset = def.presets?.find((pr) => pr.name.toLowerCase() === i.preset!.trim().toLowerCase());
      if (!preset) throw new Error(`${def.type} hat kein Preset "${i.preset}". Presets: ${def.presets?.map((pr) => pr.name).join(', ') || 'keine'}. Für die Grundeinstellung preset null setzen.`);
      base = { ...preset.params };
    }
    const { values, notes } = checkParams(def, i.params ?? []);
    if (i.mix !== null && (i.mix < 0 || i.mix > 1)) throw new Error('mix liegt zwischen 0 und 1');
    const a = useStudio.getState();
    const slot = a.addFx(t.id, def.type, { ...base, ...values }, i.position ?? undefined);
    if (!slot) throw new Error(`Effekt ${def.type} konnte nicht angelegt werden`);
    if (i.mix !== null) a.updateFx(t.id, slot, { mix: i.mix });
    const s = getProject().mixer.tracks.find((x) => x.id === t.id)!.fx.find((f) => f.id === slot)!;
    return [`${def.name} (${slot}) auf ${mixerLabel(p, t.id)}: ${JSON.stringify(s.params)}, mix ${s.mix}`, ...notes].join('\n');
  },
  summary: (i) => `Effekt ${getFx(i.type)?.name ?? i.type} auf ${trackName(i.track)} eingefügt`,
});

type SetFxIn = { track: string; slot_id: string; params: ParamPair[]; enabled: boolean | null; mix: number | null; remove: boolean };

const setEffectParams = defineTool<SetFxIn>({
  name: 'set_effect_params',
  description: 'Ändert Parameter, An/Aus oder Dry/Wet eines Effekts auf einer Mixer-Spur, oder entfernt ihn (remove true). Slot-IDs stehen in get_project.',
  mutating: true,
  schema: obj({
    track: str('master oder Insert-Nummer'),
    slot_id: str('Effekt-Slot-ID'),
    params: fxParamsArg('Neue Werte, leer lassen, wenn sich nichts ändert'),
    enabled: nullable(bool()),
    mix: nullable(num()),
    remove: bool('true entfernt den Effekt'),
  }),
  describe: (i) => (i.remove ? [`Effekt ${i.slot_id} auf Spur ${i.track} entfernen`] : [
    `Effekt ${i.slot_id} auf Spur ${i.track}`,
    fmtParams(i.params) && `Parameter: ${fmtParams(i.params)}`,
    i.enabled !== null && (i.enabled ? 'einschalten' : 'ausschalten'),
    i.mix !== null && `Mix ${i.mix}`,
  ].filter((x): x is string => !!x)),
  run: (i) => {
    const p = getProject();
    const t = findMixerTrack(p, i.track);
    const slot = t.fx.find((f) => f.id === i.slot_id);
    if (!slot) throw new Error(`Slot "${i.slot_id}" gibt es auf ${mixerLabel(p, t.id)} nicht. Slots: ${t.fx.map((f) => `${f.id} (${f.type})`).join(', ') || 'keine'}`);
    const a = useStudio.getState();
    if (i.remove) {
      a.removeFx(t.id, slot.id);
      return `Effekt ${slot.id} (${slot.type}) von ${mixerLabel(p, t.id)} entfernt.`;
    }
    const def = requireFx(slot.type);
    const { values, notes } = checkParams(def, i.params);
    if (i.mix !== null && (i.mix < 0 || i.mix > 1)) throw new Error('mix liegt zwischen 0 und 1');
    for (const [id, v] of Object.entries(values)) a.setFxParam(t.id, slot.id, id, v);
    const patch: { enabled?: boolean; mix?: number } = {};
    if (i.enabled !== null) patch.enabled = i.enabled;
    if (i.mix !== null) patch.mix = i.mix;
    if (Object.keys(patch).length) a.updateFx(t.id, slot.id, patch);
    const s = getProject().mixer.tracks.find((x) => x.id === t.id)!.fx.find((f) => f.id === slot.id)!;
    return [`${def.name} (${s.id}) auf ${mixerLabel(p, t.id)}: ${JSON.stringify(s.params)}, ${s.enabled ? 'an' : 'aus'}, mix ${s.mix}`, ...notes].join('\n');
  },
  summary: (i, r) => (i.remove
    ? `Effekt ${/\(([^)]+)\) von/.exec(r)?.[1] ?? i.slot_id} von ${trackName(i.track)} entfernt`
    : `${r.split(' (')[0]} auf ${trackName(i.track)} eingestellt`),
});

// ---------- mastering ----------

type MasterIn = { style: MasteringStyle; track: string | null };

const master = defineTool<MasterIn>({
  name: 'master',
  description: `Legt eine Mastering-Kette an das Ende der Effekte einer Spur, standardmäßig des Master-Tracks: EQ mit Low-Cut, Glue-Kompressor, je nach Stil Sättigung und ein Limiter auf -1 dB. Nimm es, wenn der Mix fertig ist oder der Nutzer den Song lauter oder fertig klingen lassen will. Stile: ${MASTERING_STYLES.map((m) => `${m.id} (${m.name})`).join(', ')}. dynamic: keine Sättigung, sanfter Kompressor, der Limiter fängt nur Spitzen; für Balladen, Akustik, Singer-Songwriter, Jazz, Klassik, Filmmusik und große Pop-Balladen mit Dynamik (BERQ). bright: wenig Sättigung, Höhen und Präsenz; für trockenen Indie- und Garage-Rock (The Strokes, Arctic Monkeys) und Gitarrenpop. clean: leichte Sättigung, neutral; für Pop, Poprock und Deutschpop. warm: sanfte Röhren- und Bandsättigung, weichere Höhen; für Lo-Fi, Boom-Bap, Soul, R&B und Neo-Soul. loud: am meisten Pegel und Sättigung; für EDM, House, Trap, Hip-Hop, Electropop und Metal. Ein erneuter Aufruf ersetzt nur die Slots der eigenen Kette, andere Effekte bleiben. track null: master. Liefert die angelegten Slots.`,
  mutating: true,
  schema: obj({
    style: oneOf(MASTERING_STYLES.map((m) => m.id)),
    track: nullable(str('master oder Insert-Nummer, null: master')),
  }),
  describe: (i) => [`Mastering ${MASTERING_STYLES.find((m) => m.id === i.style)?.name ?? i.style} auf Spur ${i.track ?? 'master'}`],
  run: (i) => {
    const p = getProject();
    const t = findMixerTrack(p, i.track ?? 'master');
    const replaced = t.fx.filter((f) => f.params[MASTERING_MARK] === 1).length;
    const ids = applyMasteringChain(i.style, t.id);
    if (!ids.length) throw new Error('Mastering-Kette konnte nicht angelegt werden');
    const fx = getProject().mixer.tracks.find((x) => x.id === t.id)!.fx;
    const slots = ids.map((id) => `${fx.find((f) => f.id === id)?.type ?? '?'} (${id})`).join(', ');
    return `Mastering ${i.style} auf ${mixerLabel(p, t.id)}: ${slots}${replaced ? `. ${replaced} alte Slots ersetzt` : ''}`;
  },
  summary: (i) => `Mastering „${MASTERING_STYLES.find((m) => m.id === i.style)?.name ?? i.style}“ auf ${trackName(i.track ?? 'master')}`,
});

export const MIX_TOOLS = [arrange, splitByInstrument, mixer, addEffect, setEffectParams, master];
