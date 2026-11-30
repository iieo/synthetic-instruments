'use client';

import { useMemo } from 'react';
import { create } from 'zustand';
import type { AiScope } from '@/lib/ai/ui';
import type { Project } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { isVocalTrack } from '@/lib/audio/vocals';
import { resolveCurrentPatternId, useSession } from '@/lib/store/session';
import { useMixerUi } from '../mixer/state';
import { useWindows, type WindowState } from '../shell/windows';

export type ContextKind = AiScope['kind'] | 'empty' | 'beatgen' | 'vocal';

export interface AiContext {
  scope: AiScope;
  label: string;
  /** 'empty' = project scope on a project without any notes, steps or clips. */
  kind: ContextKind;
  /** Identifies the selection, so a dismissed chip comes back when the selection changes. */
  key: string;
}

export interface Suggestion { label: string; prompt: string }

export function isProjectEmpty(p: Project): boolean {
  if (p.playlist.clips.length) return false;
  return p.patterns.every((pat) => Object.values(pat.data).every((d) => !d.notes.length && !d.steps.some((s) => s?.on)));
}

const PROJECT: AiScope = { kind: 'project' };

function topWindow(windows: Record<string, WindowState>): string | null {
  let top: string | null = null, z = -1;
  for (const [id, w] of Object.entries(windows)) if (w.open && w.z > z) { z = w.z; top = id; }
  return top;
}

interface Inputs {
  project: Project;
  patternId: string;
  channelId: string | null;
  noteSelection: string[];
  clipSelection: string[];
  trackId: string;
  top: string | null;
  pianoRollOpen: boolean;
  playlistOpen: boolean;
}

/** The selected channel (or the first one) in the current pattern, for the context picker. */
function channelContext(i: Inputs): AiContext | null {
  const ch = (i.channelId ? i.project.channels.find((c) => c.id === i.channelId) : undefined) ?? i.project.channels[0];
  if (!ch) return null;
  const patName = i.project.patterns.find((p) => p.id === i.patternId)?.name ?? 'Pattern';
  return { scope: { kind: 'channel', channelId: ch.id, patternId: i.patternId }, label: `${ch.name} · ${patName}`, kind: 'channel', key: `channel:${ch.id}:${i.patternId}` };
}

function derive(i: Inputs): AiContext {
  const { project, patternId } = i;
  const pattern = project.patterns.find((p) => p.id === patternId);
  // Same fallback as the Piano Roll, which shows the first channel when none is selected.
  const channel = (i.channelId ? project.channels.find((c) => c.id === i.channelId) : undefined)
    ?? (i.pianoRollOpen ? project.channels[0] : undefined);
  const patName = pattern?.name ?? 'Pattern';

  // Note and clip selections only count while their editor is open, an old selection must not stick.
  const notes = (): AiContext | null => {
    if (!i.pianoRollOpen || !channel || !i.noteSelection.length) return null;
    const ids = new Set(pattern?.data[channel.id]?.notes.map((n) => n.id) ?? []);
    const noteIds = i.noteSelection.filter((id) => ids.has(id));
    if (!noteIds.length) return null;
    return {
      scope: { kind: 'notes', patternId, channelId: channel.id, noteIds },
      label: `${noteIds.length} ${noteIds.length === 1 ? 'Note' : 'Noten'} · ${channel.name} · ${patName}`,
      kind: 'notes',
      key: `notes:${patternId}:${channel.id}:${noteIds.join(',')}`,
    };
  };
  const chan = (): AiContext | null => channel ? {
    scope: { kind: 'channel', channelId: channel.id, patternId },
    label: `${channel.name} · ${patName}`,
    kind: 'channel',
    key: `channel:${channel.id}:${patternId}`,
  } : null;
  const track = (): AiContext | null => {
    const idx = project.mixer.tracks.findIndex((t) => t.id === i.trackId);
    if (idx < 0) return null;
    const t = project.mixer.tracks[idx];
    const name = idx === 0 ? 'Master' : t.name && !/^Insert \d+$/.test(t.name) ? `Insert ${idx} (${t.name})` : `Insert ${idx}`;
    return { scope: { kind: 'track', trackId: t.id }, label: `Mixer: ${name}`, kind: idx > 0 && isVocalTrack(project, t) ? 'vocal' : 'track', key: `track:${t.id}` };
  };
  const clips = (): AiContext | null => {
    if (!i.playlistOpen) return null;
    const ids = new Set(project.playlist.clips.map((c) => c.id));
    const clipIds = i.clipSelection.filter((id) => ids.has(id));
    if (!clipIds.length) return null;
    const audio = clipIds.every((id) => project.playlist.clips.find((c) => c.id === id)?.kind === 'audio');
    return { scope: { kind: 'clips', clipIds }, label: `${clipIds.length} ${clipIds.length === 1 ? 'Clip' : 'Clips'} · Playlist`, kind: audio ? 'vocal' : 'clips', key: `clips:${clipIds.join(',')}` };
  };

  const byTop: Record<string, () => AiContext | null> = {
    pianoRoll: () => notes() ?? chan(),
    channelRack: chan,
    mixer: track,
    playlist: clips,
    beatgen: () => ({ scope: PROJECT, label: 'Beat-Generator', kind: 'beatgen', key: 'beatgen' }),
  };
  const found = (i.top && byTop[i.top]?.()) || notes() || clips();
  if (found) return found;
  return isProjectEmpty(project)
    ? { scope: PROJECT, label: 'Neues Projekt', kind: 'empty', key: 'empty' }
    : { scope: PROJECT, label: 'Projekt', kind: 'project', key: 'project' };
}

/**
 * Context chip dismissed with x: stays off until the selection changes. `pin` 'channel' makes the
 * selected channel the context regardless of the open editor (set from the context picker).
 */
export const useContextPref = create<{
  off: string | null;
  pin: 'channel' | null;
  dismiss: (key: string | null) => void;
  setPin: (pin: 'channel' | null) => void;
}>()((set) => ({
  off: null,
  pin: null,
  dismiss: (off) => set({ off }),
  setPin: (pin) => set({ pin }),
}));

export interface ResolvedContext extends AiContext {
  dismissed: boolean;
  /** Context from the open editor and its selection, before the user's choice. */
  auto: AiContext;
  /** Selected (or first) channel, null in a project without channels. */
  channel: AiContext | null;
  pinned: boolean;
}

function resolve(i: Inputs, off: string | null, pin: 'channel' | null): ResolvedContext {
  const auto = derive(i);
  const channel = channelContext(i);
  if (pin === 'channel' && channel) return { ...channel, dismissed: false, auto, channel, pinned: true };
  if (off !== auto.key || auto.scope.kind === 'project') return { ...auto, dismissed: false, auto, channel, pinned: false };
  return { scope: PROJECT, label: 'Projekt', kind: 'project', key: auto.key, dismissed: true, auto, channel, pinned: false };
}

/** Live context the next AI message refers to. */
export function useAiContext(): ResolvedContext {
  const project = useStudio((s) => s.project);
  const currentPatternId = useSession((s) => s.currentPatternId);
  const channelId = useSession((s) => s.selectedChannelId);
  const noteSelection = useSession((s) => s.noteSelection);
  const clipSelection = useSession((s) => s.clipSelection);
  const trackId = useMixerUi((s) => s.selectedTrackId);
  const windows = useWindows((s) => s.windows);
  const off = useContextPref((s) => s.off);
  const pin = useContextPref((s) => s.pin);
  const patternId = project.patterns.some((p) => p.id === currentPatternId) ? currentPatternId! : (project.patterns[0]?.id ?? '');
  const top = topWindow(windows);
  const pianoRollOpen = !!windows.pianoRoll?.open;
  const playlistOpen = !!windows.playlist?.open;
  return useMemo(
    () => resolve({ project, patternId, channelId, noteSelection, clipSelection, trackId, top, pianoRollOpen, playlistOpen }, off, pin),
    [project, patternId, channelId, noteSelection, clipSelection, trackId, top, pianoRollOpen, playlistOpen, off, pin],
  );
}

/** Same as useAiContext, for event handlers outside React. */
export function getAiContext(): ResolvedContext {
  const s = useSession.getState();
  const windows = useWindows.getState().windows;
  const pref = useContextPref.getState();
  return resolve({
    project: useStudio.getState().project,
    patternId: resolveCurrentPatternId(),
    channelId: s.selectedChannelId,
    noteSelection: s.noteSelection,
    clipSelection: s.clipSelection,
    trackId: useMixerUi.getState().selectedTrackId,
    top: topWindow(windows),
    pianoRollOpen: !!windows.pianoRoll?.open,
    playlistOpen: !!windows.playlist?.open,
  }, pref.off, pref.pin);
}

const SUGGESTIONS: Record<ContextKind, Suggestion[]> = {
  notes: [
    { label: 'Variieren', prompt: 'Variiere die ausgewählten Noten: gleiche Idee, aber mit neuen rhythmischen und melodischen Details.' },
    { label: 'Humanisieren', prompt: 'Humanisiere die ausgewählten Noten: leichte Schwankungen in Timing und Velocity, damit es gespielt klingt.' },
    { label: 'Harmonie dazu', prompt: 'Schreib eine passende Harmonie (Terzen oder Akkordtöne) zu den ausgewählten Noten, in der Tonart des Stücks.' },
    { label: 'Eine Oktave tiefer', prompt: 'Transponiere die ausgewählten Noten eine Oktave nach unten.' },
  ],
  channel: [
    { label: 'Neues Pattern für diesen Sound', prompt: 'Schreib ein neues Pattern für diesen Channel, passend zum Rest des Projekts.' },
    { label: 'Klang anpassen', prompt: 'Pass den Klang dieses Channels an, damit er besser in den Mix passt: Preset, Optionen, Pegel und Effekte.' },
    { label: 'Groove verbessern', prompt: 'Gib diesem Channel im aktuellen Pattern mehr Groove: Akzente, Ghost-Notes, Velocity.' },
  ],
  track: [
    { label: 'Mix-Check', prompt: 'Mach einen Mix-Check für diese Mixer-Spur: Pegel, Frequenzen, Dynamik. Sag, was auffällt, und schlag Verbesserungen vor.' },
    { label: 'Mehr Druck', prompt: 'Gib dieser Mixer-Spur mehr Druck: Kompression, Sättigung, EQ, wo es hilft.' },
    { label: 'Sidechain zur Kick', prompt: 'Richte für diese Mixer-Spur einen Sidechain zur Kick ein, damit sie Platz macht.' },
  ],
  clips: [
    { label: 'Variation für diese Clips', prompt: 'Bau für die ausgewählten Clips eine Variation, damit sich das Arrangement entwickelt.' },
    { label: 'Übergang bauen', prompt: 'Bau einen Übergang (Fill, Build oder Break) rund um die ausgewählten Clips.' },
    { label: 'Arrangement verlängern', prompt: 'Verlängere das Arrangement ab den ausgewählten Clips sinnvoll.' },
  ],
  vocal: [
    { label: 'Gesang einrichten', prompt: 'Richte die Gesangsspur ein (setup_vocals, Stil pop, Tonart des Projekts) und bereite eine Aufnahme ab Takt 1 mit einem Takt Vorzähler vor.' },
    { label: 'Autotune stärker', prompt: 'Mach das Autotune auf der Gesangsspur deutlich stärker, aber noch nicht roboterhaft.' },
    { label: 'Hard-Tune wie Trap', prompt: 'Stell das Autotune auf der Gesangsspur auf Hard-Tune wie im Trap: sofortiger Retune, Tonart des Projekts.' },
    { label: 'Gesang analysieren', prompt: 'Analysier meine letzte Gesangsaufnahme (analyze_vocal): Pegel, Clipping, Intonation. Stell das Autotune passend zur Empfehlung ein.' },
    { label: 'Harmonie-Stimme dazu', prompt: 'Gib der Gesangsspur eine Harmonie-Stimme über das Autotune: eine Terz drüber, leiser als die Hauptstimme.' },
  ],
  pattern: [
    { label: 'Variation', prompt: 'Bau eine Variation dieses Patterns als neues Pattern.' },
    { label: 'Drop daraus', prompt: 'Mach aus diesem Pattern einen Drop mit mehr Energie als neues Pattern.' },
  ],
  beatgen: [
    { label: 'Beat verfeinern', prompt: 'Verfeinere den zuletzt erzeugten Beat: Groove, Ghost-Notes, Velocity und Klangauswahl, damit er lebendiger klingt.' },
    { label: 'Bassline variieren', prompt: 'Variiere die Bassline des aktuellen Beats: gleiche Harmonie, aber neuer Rhythmus und mehr Bewegung.' },
    { label: 'Arrangement daraus bauen', prompt: 'Bau aus den Patterns des Beats ein Arrangement in der Playlist: Intro, Aufbau, Höhepunkt, Ausklang.' },
  ],
  empty: [
    { label: 'Trap-Beat 140 BPM a-Moll', prompt: 'Bau mir einen Trap-Beat mit 140 BPM in a-Moll: Drums, 808-Bass, Akkorde und eine Melodie.' },
    { label: 'Lofi mit Rhodes', prompt: 'Bau mir einen entspannten Lofi-Beat mit Rhodes-Akkorden, warmem Bass und lockeren Drums.' },
    { label: 'House-Groove 124', prompt: 'Bau mir einen House-Groove mit 124 BPM: Four-on-the-Floor, Offbeat-Hats, Bass und Akkord-Stabs.' },
  ],
  project: [
    { label: 'Wie klingt mein Mix?', prompt: 'Wie klingt mein Mix? Analysier Pegel, Frequenzen und Dynamik und sag mir, was ich verbessern sollte.' },
    { label: 'Arrangement bauen', prompt: 'Bau aus den vorhandenen Patterns ein Arrangement in der Playlist: Intro, Aufbau, Höhepunkt, Ausklang.' },
    { label: 'Mastern', prompt: 'Master den Song: passende Mastering-Kette auf dem Master, sinnvolle Lautheit, kein Clipping.' },
    { label: 'Gesang aufnehmen', prompt: 'Ich will auf diesen Beat singen. Richte eine Gesangsspur mit Autotune in der Tonart des Songs ein und bereite die Aufnahme ab Takt 1 vor.' },
  ],
};

export const suggestionsFor = (kind: ContextKind): Suggestion[] => SUGGESTIONS[kind];
