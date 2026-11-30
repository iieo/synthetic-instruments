// The hidden <studio_context> block sent with every user message: what the user sees and has selected.
import { useMixerUi } from '../../components/mixer/state';
import { useRecording } from '../audio/recording';
import { useTransport } from '../audio/Transport';
import { getInstrument } from '../engine/manifest';
import { patternLengthTicks, ticksPerBar } from '../model/time';
import { MASTER_ID, type Channel, type Id, type Pattern, type Project } from '../model/types';
import { getProject } from '../store';
import { resolveCurrentPatternId, useSession } from '../store/session';
import { formatNote, formatPos, formatSteps, mixerLabel, noteName, round, toDb } from './notation';
import type { AiScope } from './ui';
import { lyricsSummaryLine } from '../music/lyrics';
import { tasksContextLine } from './subagents';
import { creativeLine } from './creative';

/** Notes listed in full in the context block; above this only count, ids and ranges. */
export const MAX_CONTEXT_NOTES = 64;
const MAX_LISTED_IDS = 200;

export interface UiContextOptions {
  maxNotes?: number;
}

const bars = (ticks: number, p: Project) => round(ticks / ticksPerBar(p.timeSig), 3);

function channelLine(p: Project, c: Channel): string {
  const inst = getInstrument(c.instrumentId);
  const flags = [c.mute && 'stumm', c.solo && 'solo'].filter(Boolean).join(', ');
  return `${c.id} "${c.name}" (${c.instrumentId}${inst ? ` ${inst.name}` : ''}${c.pad ? `, Pad ${c.pad}` : ''}`
    + `${inst?.pitched ? `, Grundton ${noteName(c.rootMidi)}` : ''}), vol ${round(c.volume)}, pan ${round(c.pan)}, → ${mixerLabel(p, c.mixerTrack)}${flags ? `, ${flags}` : ''}`;
}

function patternLine(p: Project, pat: Pattern): string {
  return `${pat.id} "${pat.name}" (${pat.stepCount} Steps, ${bars(patternLengthTicks(pat, p.timeSig), p)} Takt(e))`;
}

/** Count, ids, position and pitch range of some notes of one channel; the notes themselves up to `max`. */
function notesBlock(p: Project, pat: Pattern, c: Channel, ids: Id[] | null, max: number, indent = '  '): string[] {
  const all = pat.data[c.id]?.notes ?? [];
  const wanted = ids ? new Set(ids) : null;
  const notes = (wanted ? all.filter((n) => wanted.has(n.id)) : all).slice().sort((a, b) => a.start - b.start || a.midi - b.midi);
  if (!notes.length) return [`${indent}keine Noten${wanted ? ' (die ausgewählten IDs gibt es nicht mehr)' : ''}`];
  const ts = p.timeSig;
  const from = notes[0].start;
  const to = notes.reduce((m, n) => Math.max(m, n.start + n.length), 0);
  const pads = [...new Set(notes.map((n) => n.pad).filter((x): x is string => !!x))];
  const midis = notes.map((n) => n.midi);
  const pitch = pads.length ? `Pads ${pads.join(', ')}` : `Tonhöhen ${noteName(Math.min(...midis))} bis ${noteName(Math.max(...midis))}`;
  const out = [`${indent}${notes.length} Noten, ${formatPos(from, ts)} bis ${formatPos(to, ts)} (Ticks ${from} bis ${to}), ${pitch}`];
  if (notes.length <= max) {
    out.push(`${indent}Noten (Position Tonhöhe Länge Velocity [ID]):`);
    for (const n of notes) out.push(`${indent}  ${formatNote(n, c, ts)}`);
  } else {
    const shown = notes.slice(0, MAX_LISTED_IDS).map((n) => n.id);
    out.push(`${indent}IDs: ${shown.join(', ')}${notes.length > shown.length ? ` … und ${notes.length - shown.length} weitere` : ''}`);
    out.push(`${indent}Einzelne Noten mit get_selection oder get_pattern lesen.`);
  }
  return out;
}

function clipLines(p: Project, ids: Id[]): string[] {
  const wanted = new Set(ids);
  const clips = p.playlist.clips.filter((c) => wanted.has(c.id)).sort((a, b) => a.start - b.start);
  if (!clips.length) return ['  keine (die ausgewählten Clips gibt es nicht mehr)'];
  return clips.slice(0, MAX_LISTED_IDS).map((c) => {
    const track = p.playlist.tracks.findIndex((t) => t.id === c.trackId) + 1;
    const what = c.kind === 'pattern' ? `Pattern "${p.patterns.find((x) => x.id === c.patternId)?.name ?? c.patternId}"`
      : c.kind === 'audio' ? `Audio "${p.audioAssets[c.assetId]?.name ?? c.assetId}"`
        : `Automation "${p.automations.find((a) => a.id === c.automationId)?.name ?? c.automationId}"`;
    return `  ${c.id}: Spur ${track}, ${what}, ab Takt ${bars(c.start, p) + 1}, ${bars(c.length, p)} Takt(e)${c.mute ? ', stumm' : ''}`;
  });
}

function trackLine(p: Project, id: Id): string {
  const t = p.mixer.tracks.find((x) => x.id === id);
  if (!t) return `${id} (gibt es nicht mehr)`;
  const feeds = p.channels.filter((c) => c.mixerTrack === t.id).map((c) => c.name);
  const fx = t.fx.map((f) => `${f.id} ${f.type}${f.enabled ? '' : ' (aus)'}`);
  return `${mixerLabel(p, t.id)} ${t.id} "${t.name}": vol ${round(t.volume)} (${toDb(t.volume)}), pan ${round(t.pan)}${t.mute ? ', stumm' : ''}${t.solo ? ', solo' : ''}`
    + `${t.id !== MASTER_ID ? `, → ${mixerLabel(p, t.output)}` : ''}${feeds.length ? `, Channels: ${feeds.join(', ')}` : ''}${fx.length ? `, FX: ${fx.join(', ')}` : ', keine FX'}`;
}

const MAX_LISTED_AUDIO = 30;

/** Audio clips (recordings, imports) with name, track and bars, so the AI can move or trim them with arrange edit. */
function audioLines(p: Project): string[] {
  const clips = p.playlist.clips.filter((c) => c.kind === 'audio').sort((a, b) => a.start - b.start);
  if (!clips.length) return [];
  const out = clips.slice(-MAX_LISTED_AUDIO).map((c) => {
    if (c.kind !== 'audio') return '';
    const ti = p.playlist.tracks.findIndex((t) => t.id === c.trackId);
    return `  ${c.id}: "${p.audioAssets[c.assetId]?.name ?? c.assetId}", Spur ${ti + 1} "${p.playlist.tracks[ti]?.name ?? '?'}", Takt ${bars(c.start, p) + 1} bis ${bars(c.start + c.length, p) + 1}, → ${mixerLabel(p, c.mixerTrack)}${c.mute ? ', stumm' : ''}`;
  });
  const more = clips.length > MAX_LISTED_AUDIO ? ` (die letzten ${MAX_LISTED_AUDIO}, alle mit get_project)` : '';
  return [`Audio-Clips und Aufnahmen (${clips.length})${more}; verschieben, kürzen, Spur wechseln, stumm schalten mit arrange edit:`, ...out];
}

function recordingLine(p: Project): string | null {
  const r = useRecording.getState();
  const t = useTransport.getState();
  if (!t.recording && !r.inputEnabled && !r.punch) return null;
  const armed = p.mixer.tracks.find((x) => x.armed && x.id !== MASTER_ID);
  const bar = ticksPerBar(p.timeSig);
  return `Aufnahme: ${t.recording ? 'scharf' : 'nicht scharf'}${r.capturing ? ', nimmt gerade auf' : ''}, Mikrofon ${r.inputEnabled ? 'offen' : 'zu'}, Ziel ${armed ? `${mixerLabel(p, armed.id)} "${armed.name}"` : 'neue Spur "Aufnahme"'}`
    + `${r.punch ? `, nur Bereich Takt ${round(r.punch[0] / bar + 1, 3)} bis ${round(r.punch[1] / bar + 1, 3)} (Vorlauf ${r.preroll} Takt(e))` : ''}`;
}

function transportLine(p: Project): string {
  const t = useTransport.getState();
  const state = t.playing ? 'spielt' : t.preparing ? 'bereitet die Wiedergabe vor' : 'gestoppt';
  const loop = t.loop ? `Loop Takt ${bars(t.loop[0], p) + 1} bis ${bars(t.loop[1], p) + 1}` : 'kein Loop';
  return `Transport: ${state}${t.recording ? ', Aufnahme an' : ''}, Modus ${t.mode === 'song' ? 'Song' : 'Pattern'}, ${loop}, Position ${formatPos(Math.max(0, Math.round(t.position)), p.timeSig)}`;
}

function scopeBlock(p: Project, scope: AiScope, max: number): string[] {
  switch (scope.kind) {
    case 'project':
      return ['das ganze Projekt (für Details get_project lesen).'];
    case 'pattern': {
      const pat = p.patterns.find((x) => x.id === scope.patternId);
      if (!pat) return [`Pattern ${scope.patternId}, das es nicht mehr gibt.`];
      const used = p.channels.flatMap((c) => {
        const d = pat.data[c.id];
        const steps = d?.steps.filter((s) => s.on).length ?? 0;
        const notes = d?.notes.length ?? 0;
        return steps || notes ? [`  ${c.id} "${c.name}": ${[steps && `${steps} Steps`, notes && `${notes} Noten`].filter(Boolean).join(', ')}`] : [];
      });
      return [`Pattern ${patternLine(p, pat)}`, ...(used.length ? used : ['  leer'])];
    }
    case 'channel': {
      const c = p.channels.find((x) => x.id === scope.channelId);
      if (!c) return [`Channel ${scope.channelId}, den es nicht mehr gibt.`];
      const pat = p.patterns.find((x) => x.id === (scope.patternId ?? resolveCurrentPatternId()));
      const out = [`Channel ${channelLine(p, c)}`];
      if (pat) {
        out.push(`  in Pattern ${patternLine(p, pat)}:`);
        const d = pat.data[c.id];
        if (d?.steps.some((s) => s.on)) out.push(`  Steps: ${formatSteps(d.steps, pat.stepCount)}`);
        out.push(...notesBlock(p, pat, c, null, max));
      }
      return out;
    }
    case 'notes': {
      const pat = p.patterns.find((x) => x.id === scope.patternId);
      const c = p.channels.find((x) => x.id === scope.channelId);
      if (!pat || !c) return ['Noten in einem Pattern oder Channel, den es nicht mehr gibt.'];
      return [`diese Noten von ${c.id} "${c.name}" in Pattern ${pat.id} "${pat.name}":`, ...notesBlock(p, pat, c, scope.noteIds, max)];
    }
    case 'track':
      return [`Mixer-Spur ${trackLine(p, scope.trackId)}`];
    case 'clips':
      return [`diese Playlist-Clips (${scope.clipIds.length}):`, ...clipLines(p, scope.clipIds)];
  }
}

/** Compact description of the editor state for the model, plus the request's scope if given. */
export function buildUiContext(scope?: AiScope, opts: UiContextOptions = {}): string {
  const max = opts.maxNotes ?? MAX_CONTEXT_NOTES;
  const p = getProject();
  const s = useSession.getState();
  const lines: string[] = [];
  lines.push(`Projekt "${p.name}": ${p.bpm} BPM, Taktart ${p.timeSig.num}/${p.timeSig.den}, Swing ${Math.round(p.swing * 100)} %, ${p.channels.length} Channels, ${p.patterns.length} Patterns, ${p.playlist.clips.length} Playlist-Clips`);
  lines.push(transportLine(p));
  const rec = recordingLine(p);
  if (rec) lines.push(rec);
  lines.push(creativeLine(p.songBrief));
  lines.push(lyricsSummaryLine(p.lyrics));
  lines.push(tasksContextLine(p.id));

  const pat = p.patterns.find((x) => x.id === resolveCurrentPatternId());
  if (pat) lines.push(`Aktuelles Pattern: ${patternLine(p, pat)}`);
  const ch = p.channels.find((c) => c.id === s.selectedChannelId);
  lines.push(ch ? `Ausgewählter Channel: ${channelLine(p, ch)}` : 'Ausgewählter Channel: keiner');

  if (s.noteSelection.length && pat && ch) {
    lines.push(`Piano-Roll-Auswahl (${ch.name} in "${pat.name}"):`, ...notesBlock(p, pat, ch, s.noteSelection, max));
  } else {
    lines.push('Piano-Roll-Auswahl: keine');
  }
  if (s.clipSelection.length) lines.push(`Playlist-Auswahl (${s.clipSelection.length} Clips):`, ...clipLines(p, s.clipSelection));
  else lines.push('Playlist-Auswahl: keine');
  lines.push(`Ausgewählte Mixer-Spur: ${trackLine(p, useMixerUi.getState().selectedTrackId)}`);
  lines.push(...audioLines(p));

  if (scope) lines.push('', `Der Auftrag bezieht sich auf: ${scopeBlock(p, scope, max).join('\n')}`);
  return lines.join('\n');
}

/** Short label for the chat bubble, e.g. "12 Noten · Bass". */
export function scopeLabel(scope: AiScope): string {
  const p = getProject();
  const chName = (id: Id) => p.channels.find((c) => c.id === id)?.name ?? 'Channel';
  switch (scope.kind) {
    case 'project': return 'Ganzes Projekt';
    case 'pattern': return `Pattern · ${p.patterns.find((x) => x.id === scope.patternId)?.name ?? scope.patternId}`;
    case 'channel': return `Channel · ${chName(scope.channelId)}`;
    case 'notes': return `${scope.noteIds.length} ${scope.noteIds.length === 1 ? 'Note' : 'Noten'} · ${chName(scope.channelId)}`;
    case 'track': {
      const t = p.mixer.tracks.find((x) => x.id === scope.trackId);
      return t ? `${mixerLabel(p, t.id)} · ${t.name}` : 'Mixer-Spur';
    }
    case 'clips': return `${scope.clipIds.length} ${scope.clipIds.length === 1 ? 'Clip' : 'Clips'}`;
  }
}

export const wrapContext = (context: string) => `<studio_context>\n${context}\n</studio_context>`;
