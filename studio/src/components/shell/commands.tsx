'use client';

import {
  Copy, Download, Drum, FilePlus, FolderOpen, Grid3x3, Library, ListMusic, MessageSquare, Metronome, PanelBottom,
  Pause, Piano, Plus, Redo2, Save, Settings, SlidersVertical, Sparkles, Square, Undo2, WandSparkles, type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { Progress } from '@/components/ui/progress';
import { getEngine } from '@/lib/audio/engine';
import { applyMasteringChain, MASTERING_STYLES, type MasteringStyle } from '@/lib/audio/fx/presets';
import { useTransport } from '@/lib/audio/Transport';
import { useAiUi } from '@/lib/ai/ui';
import { exportProjectWav, openProjectFile, saveProjectFile } from '@/lib/project-files';
import { useStudio } from '@/lib/store';
import { resolveCurrentPatternId, useSession } from '@/lib/store/session';
import { focusComposer, openAiSettings } from '../ai/panelState';
import { useBrowserUi } from '../browser/state';
import { MOD } from './IconButton';
import { useWindows } from './windows';

/** Label of the file action that is running, for the spinner in the header. Errors and results go to toasts. */
export const useShellStatus = create<{ busy: string | null }>()(() => ({ busy: null }));

type Report = (fraction: number, text?: string) => void;

/**
 * Runs a file action with toast feedback: a loading toast (with a progress bar once `fn` reports
 * progress), then success with `done(result)`, or an error with "Erneut versuchen". A falsy
 * result means the user cancelled, the toast just disappears.
 */
export async function runAction<T>(label: string, fn: (report: Report) => Promise<T>, done?: (result: T) => string) {
  useShellStatus.setState({ busy: label });
  const id = toast.loading(`${label} …`);
  const report: Report = (fraction, text) => {
    toast.loading(`${label} …`, {
      id,
      description: (
        <div className="mt-1 flex w-56 flex-col gap-1">
          <Progress value={Math.round(Math.max(0, Math.min(1, fraction)) * 100)} />
          {text && <span className="font-mono text-2xs text-muted-foreground tabular-nums">{text}</span>}
        </div>
      ),
    });
  };
  try {
    const result = await fn(report);
    if (!result) toast.dismiss(id);
    else toast.success(done ? done(result) : `${label} fertig`, { id, description: typeof result === 'string' ? result : undefined });
  } catch (e) {
    toast.error(`${label} fehlgeschlagen`, {
      id,
      description: e instanceof Error ? e.message : String(e),
      action: { label: 'Erneut versuchen', onClick: () => void runAction(label, fn, done) },
    });
  } finally {
    useShellStatus.setState({ busy: null });
  }
}

export const openProject = () => runAction('Projekt öffnen', openProjectFile, () => 'Projekt geöffnet');
export const saveProject = () => runAction('Speichern', saveProjectFile, () => 'Projekt gespeichert');
export const exportWavFile = () => runAction('WAV-Export', (report) => exportProjectWav({
  patternId: resolveCurrentPatternId(),
  onProgress: (p) => report(
    p.phase === 'mix' ? 0.95 : p.total ? (p.done / p.total) * 0.9 : 0,
    p.phase === 'mix' ? 'Mische' : `Rendere ${p.done}/${p.total}`,
  ),
}), () => 'WAV exportiert');

export function applyMastering(style: MasteringStyle) {
  applyMasteringChain(style);
  const name = MASTERING_STYLES.find((m) => m.id === style)?.name ?? style;
  toast.success(`Mastering „${name}“ liegt auf dem Master`, {
    action: { label: 'Rückgängig', onClick: () => useStudio.getState().undo() },
  });
}

/** Opens the "Neuer Beat" dialog. */
export const openNewBeat = () => useWindows.getState().open('beatgen');

/** F9: opens the dock with the mixer, or closes it when the mixer is showing there. */
export function toggleMixerDock() {
  const w = useWindows.getState();
  if (w.dockOpen && w.dockTab === 'mixer' && !w.floating.includes('mixer')) w.setDockOpen(false);
  else w.open('mixer');
}

export function addPattern() {
  const id = useStudio.getState().addPattern();
  useSession.getState().setCurrentPattern(id);
}

export function clonePattern() {
  const id = useStudio.getState().clonePattern(resolveCurrentPatternId());
  if (id) useSession.getState().setCurrentPattern(id);
}

export const COMMAND_GROUPS = ['Ansicht', 'Wiedergabe', 'Datei', 'Mastering', 'Bearbeiten', 'KI'] as const;
export type CommandGroup = (typeof COMMAND_GROUPS)[number];

export interface Command {
  id: string;
  label: string;
  group: CommandGroup;
  icon?: LucideIcon;
  shortcut?: string;
  /** Extra words for the filter. */
  keywords?: string;
  run: () => void;
}

export function buildCommands(): Command[] {
  const s = () => useStudio.getState();
  const t = () => getEngine().transport;
  const w = () => useWindows.getState();
  return [
    { id: 'ai:sidebar', label: 'KI-Seitenleiste ein/aus', group: 'KI', icon: Sparkles, shortcut: 'F8', keywords: 'assistent chat', run: () => useAiUi.getState().toggleSidebar() },
    { id: 'ai:focus', label: 'Nachricht an die KI schreiben', group: 'KI', icon: MessageSquare, shortcut: `${MOD}L`, keywords: 'chat assistent', run: focusComposer },
    { id: 'ai:settings', label: 'KI-Einstellungen (Anmeldung)', group: 'KI', icon: Settings, keywords: 'key schlüssel anthropic denktiefe api-key setup-token claude abo', run: openAiSettings },

    { id: 'view:playlist', label: 'Playlist', group: 'Ansicht', icon: ListMusic, shortcut: 'F5', keywords: 'arrangement song fenster', run: () => w().showMain('playlist') },
    { id: 'view:channelRack', label: 'Channel Rack', group: 'Ansicht', icon: Grid3x3, shortcut: 'F6', keywords: 'channels steps fenster', run: () => w().showMain('channelRack') },
    { id: 'view:pianoRoll', label: 'Piano Roll', group: 'Ansicht', icon: Piano, shortcut: 'F7', keywords: 'noten fenster', run: () => w().showMain('pianoRoll') },
    { id: 'view:mixer', label: 'Mixer ein/aus', group: 'Ansicht', icon: SlidersVertical, shortcut: 'F9', keywords: 'dock spuren fenster', run: toggleMixerDock },
    { id: 'view:dock', label: 'Dock ein/aus', group: 'Ansicht', icon: PanelBottom, keywords: 'unten leiste', run: () => w().setDockOpen(!w().dockOpen) },
    { id: 'view:browser', label: 'Instrumente ein/aus', group: 'Ansicht', icon: Library, keywords: 'browser seitenleiste links', run: () => useBrowserUi.getState().toggle() },

    { id: 'play', label: 'Abspielen / Anhalten', group: 'Wiedergabe', icon: Pause, shortcut: 'Leertaste', keywords: 'play pause start', run: () => void t().togglePlay() },
    { id: 'stop', label: 'Stopp', group: 'Wiedergabe', icon: Square, keywords: 'stop', run: () => t().stop() },
    { id: 'metronome', label: 'Metronom ein/aus', group: 'Wiedergabe', icon: Metronome, keywords: 'klick', run: () => t().setMetronome(!useTransport.getState().metronome) },
    { id: 'mode:pattern', label: 'Pattern abspielen', group: 'Wiedergabe', keywords: 'modus', run: () => t().setMode('pattern') },
    { id: 'mode:song', label: 'Song abspielen', group: 'Wiedergabe', keywords: 'modus playlist', run: () => t().setMode('song') },

    { id: 'file:new', label: 'Neues Projekt', group: 'Datei', icon: FilePlus, keywords: 'leer new', run: () => s().newProject(false) },
    { id: 'file:open', label: 'Projekt öffnen …', group: 'Datei', icon: FolderOpen, keywords: 'laden open', run: () => void openProject() },
    { id: 'file:save', label: 'Projekt speichern', group: 'Datei', icon: Save, keywords: 'save sichern', run: () => void saveProject() },
    { id: 'file:demo', label: 'Demo-Projekt laden', group: 'Datei', keywords: 'beispiel', run: () => s().newProject(true) },
    { id: 'file:wav', label: 'Als WAV exportieren', group: 'Datei', icon: Download, keywords: 'export audio rendern', run: () => void exportWavFile() },
    { id: 'file:beat', label: 'Neuer Beat …', group: 'Datei', icon: Drum, keywords: 'beat generator genre', run: openNewBeat },

    ...MASTERING_STYLES.map((m): Command => ({
      id: `master:${m.id}`, label: `Mastering: ${m.name}`, group: 'Mastering', icon: WandSparkles, keywords: 'master limiter lautheit mix',
      run: () => applyMastering(m.id),
    })),

    { id: 'undo', label: 'Rückgängig', group: 'Bearbeiten', icon: Undo2, shortcut: `${MOD}Z`, keywords: 'undo', run: () => s().undo() },
    { id: 'redo', label: 'Wiederholen', group: 'Bearbeiten', icon: Redo2, shortcut: `${MOD}⇧Z`, keywords: 'redo', run: () => s().redo() },
    { id: 'pattern:new', label: 'Neues Pattern', group: 'Bearbeiten', icon: Plus, keywords: 'pattern anlegen', run: addPattern },
    { id: 'pattern:clone', label: 'Pattern klonen', group: 'Bearbeiten', icon: Copy, keywords: 'pattern kopieren duplizieren', run: clonePattern },
  ];
}
