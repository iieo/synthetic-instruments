'use client';

import {
  Bug, Circle, Copy, Download, Drum, FilePlus, FileText, FolderOpen, Grid3x3, Keyboard, Library, ListMusic, MessageSquare, Metronome, MicVocal, PanelBottom,
  Pause, Pencil, Piano, Plus, Redo2, Repeat, Rows3, Save, SaveAll, Scale, Settings, SlidersVertical, Sparkles, Square, Undo2, WandSparkles,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { Progress } from '@/components/ui/progress';
import { getEngine } from '@/lib/audio/engine';
import { guideState, setMelodyGuide } from '@/lib/audio/melody';
import { applyMasteringChain, MASTERING_STYLES, type MasteringStyle } from '@/lib/audio/fx/presets';
import { useTransport } from '@/lib/audio/Transport';
import { useAiUi } from '@/lib/ai/ui';
import { revealLogs } from '@/lib/crashlog';
import { isTauri } from '@/lib/platform';
import { exportProjectWav, hasUnsavedChanges, openProjectFile, saveProjectFile } from '@/lib/project-files';
import { useStudio } from '@/lib/store';
import { resolveCurrentPatternId, useSession } from '@/lib/store/session';
import { focusComposer, openAiSettings } from '../ai/panelState';
import { splitByInstrument } from '../playlist/edit';
import { useBrowserUi } from '../browser/state';
import { vocalCommand } from '../recording/vocalCommand';
import { confirmAction } from './ConfirmDialog';
import { openLicenses } from './LicensesDialog';
import { useShortcutsUi } from './ShortcutsDialog';
import { useWindows } from './windows';

/** Label of the file action that is running, for the spinner in the header. Errors and results go to toasts. */
export const useShellStatus = create<{ busy: string | null }>()(() => ({ busy: null }));
const activeActions: { id: number; label: string }[] = [];
let nextActionId = 1;

type Report = (fraction: number, text?: string) => void;

/**
 * Runs a file action with toast feedback: a loading toast (with a progress bar once `fn` reports
 * progress), then success with `done(result)`, or an error with "Erneut versuchen". A falsy
 * result means the user cancelled, the toast just disappears.
 */
export async function runAction<T>(label: string, fn: (report: Report) => Promise<T>, done?: (result: T) => string) {
  const actionId = nextActionId++;
  activeActions.push({ id: actionId, label });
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
    const idx = activeActions.findIndex((a) => a.id === actionId);
    if (idx >= 0) activeActions.splice(idx, 1);
    useShellStatus.setState({ busy: activeActions.at(-1)?.label ?? null });
  }
}

/** Asks before unsaved changes would be lost. True means go ahead. */
export async function confirmDiscard(action: string): Promise<boolean> {
  if (!hasUnsavedChanges()) return true;
  return confirmAction({
    title: 'Ungespeicherte Änderungen verwerfen?',
    description: `„${useStudio.getState().project.name}“ hat Änderungen, die noch nicht gespeichert sind. ${action} verwirft sie.`,
    confirmLabel: 'Verwerfen',
    destructive: true,
  });
}

export async function newProject(demo = false) {
  if (await confirmDiscard(demo ? 'Die Demo zu laden' : 'Ein neues Projekt')) useStudio.getState().newProject(demo);
}
export async function openProject() {
  if (!(await confirmDiscard('Ein anderes Projekt zu öffnen'))) return;
  await runAction('Projekt öffnen', openProjectFile, () => 'Projekt geöffnet');
}
export const saveProject = () => runAction('Speichern', () => saveProjectFile(), () => 'Projekt gespeichert');
export const saveProjectAs = () => runAction('Speichern unter', () => saveProjectFile(true), () => 'Projekt gespeichert');

/** Inline renaming of the project name in the header (ProjectMenu). */
export const useProjectRename = create<{ editing: boolean }>()(() => ({ editing: false }));
export const renameProject = () => useProjectRename.setState({ editing: true });

export function stopToStart() {
  const t = getEngine().transport;
  t.stop();
  t.seek(0);
}
export const toggleRecording = () => getEngine().transport.setRecording(!useTransport.getState().recording);
export const toggleMetronome = () => getEngine().transport.setMetronome(!useTransport.getState().metronome);
export const togglePlayMode = () => getEngine().transport.setMode(useTransport.getState().mode === 'song' ? 'pattern' : 'song');
export const openShortcuts = () => useShortcutsUi.getState().setOpen(true);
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

/** Switches the sung guide melody on or off in the song (on also switches to song mode). */
export function toggleMelodyGuide() {
  const g = guideState(useStudio.getState().project);
  if (!g.available) { toast.info('Der Songtext hat noch keine Gesangsmelodie'); return; }
  setMelodyGuide(!g.on);
  toast.success(g.on ? 'Gesangsmelodie spielt im Song nicht mehr mit' : 'Gesangsmelodie spielt im Song mit');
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

export const COMMAND_GROUPS = ['Ansicht', 'Wiedergabe', 'Datei', 'Mastering', 'Bearbeiten', 'KI', 'Hilfe'] as const;
export type CommandGroup = (typeof COMMAND_GROUPS)[number];

export interface Command {
  id: string;
  label: string;
  group: CommandGroup;
  icon?: LucideIcon;
  /** Shortcut text; by default the registry entry with the same id (shortcuts.ts). */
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
    { id: 'ai:sidebar', label: 'KI-Seitenleiste ein/aus', group: 'KI', icon: Sparkles, keywords: 'assistent chat', run: () => useAiUi.getState().toggleSidebar() },
    { id: 'ai:focus', label: 'Nachricht an die KI schreiben', group: 'KI', icon: MessageSquare, keywords: 'chat assistent', run: focusComposer },
    { id: 'ai:settings', label: 'KI-Einstellungen (Anmeldung)', group: 'KI', icon: Settings, keywords: 'key schlüssel anthropic denktiefe api-key setup-token claude abo', run: openAiSettings },

    { id: 'view:playlist', label: 'Playlist', group: 'Ansicht', icon: ListMusic, keywords: 'arrangement song fenster', run: () => w().showMain('playlist') },
    { id: 'view:channelRack', label: 'Channel Rack', group: 'Ansicht', icon: Grid3x3, keywords: 'channels steps fenster', run: () => w().showMain('channelRack') },
    { id: 'view:pianoRoll', label: 'Piano Roll', group: 'Ansicht', icon: Piano, keywords: 'noten fenster', run: () => w().showMain('pianoRoll') },
    { id: 'view:lyrics', label: 'Songtext & Teleprompter', group: 'Ansicht', icon: FileText, keywords: 'lyrics text gesang teleprompter singen', run: () => w().showMain('lyrics') },
    { id: 'view:mixer', label: 'Mixer ein/aus', group: 'Ansicht', icon: SlidersVertical, keywords: 'dock spuren fenster', run: toggleMixerDock },
    { id: 'view:dock', label: 'Dock ein/aus', group: 'Ansicht', icon: PanelBottom, keywords: 'unten leiste', run: () => w().setDockOpen(!w().dockOpen) },
    { id: 'view:browser', label: 'Instrumente ein/aus', group: 'Ansicht', icon: Library, keywords: 'browser seitenleiste links', run: () => useBrowserUi.getState().toggle() },

    { id: 'play', label: 'Abspielen / Anhalten', group: 'Wiedergabe', icon: Pause, keywords: 'play pause start', run: () => void t().togglePlay() },
    { id: 'stop', label: 'Stopp und zum Anfang', group: 'Wiedergabe', icon: Square, keywords: 'stop anfang', run: stopToStart },
    { id: 'record', label: 'Aufnahme scharf schalten', group: 'Wiedergabe', icon: Circle, keywords: 'record aufnehmen mikrofon', run: toggleRecording },
    vocalCommand,
    { id: 'metronome', label: 'Metronom ein/aus', group: 'Wiedergabe', icon: Metronome, keywords: 'klick', run: toggleMetronome },
    { id: 'mode:toggle', label: 'Pattern / Song umschalten', group: 'Wiedergabe', icon: Repeat, keywords: 'modus playlist', run: togglePlayMode },
    { id: 'mode:pattern', label: 'Pattern abspielen', group: 'Wiedergabe', keywords: 'modus', run: () => t().setMode('pattern') },
    { id: 'mode:song', label: 'Song abspielen', group: 'Wiedergabe', keywords: 'modus playlist', run: () => t().setMode('song') },
    { id: 'melody:guide', label: 'Gesangsmelodie im Song mitspielen ein/aus', group: 'Wiedergabe', icon: MicVocal, keywords: 'melodie gesang songtext lyrics vocal singen', run: toggleMelodyGuide },

    { id: 'file:new', label: 'Neues Projekt', group: 'Datei', icon: FilePlus, keywords: 'leer new', run: () => void newProject(false) },
    { id: 'file:open', label: 'Projekt öffnen …', group: 'Datei', icon: FolderOpen, keywords: 'laden open', run: () => void openProject() },
    { id: 'file:save', label: 'Projekt speichern', group: 'Datei', icon: Save, keywords: 'save sichern', run: () => void saveProject() },
    { id: 'file:saveAs', label: 'Speichern unter …', group: 'Datei', icon: SaveAll, keywords: 'save as kopie sichern', run: () => void saveProjectAs() },
    { id: 'file:rename', label: 'Projekt umbenennen …', group: 'Datei', icon: Pencil, keywords: 'name titel', run: renameProject },
    { id: 'file:demo', label: 'Demo-Projekt laden', group: 'Datei', keywords: 'beispiel', run: () => void newProject(true) },
    { id: 'file:wav', label: 'Als WAV exportieren', group: 'Datei', icon: Download, keywords: 'export audio rendern', run: () => void exportWavFile() },
    { id: 'file:beat', label: 'Neuer Beat …', group: 'Datei', icon: Drum, keywords: 'beat generator genre', run: openNewBeat },

    ...MASTERING_STYLES.map((m): Command => ({
      id: `master:${m.id}`, label: `Mastering: ${m.name}`, group: 'Mastering', icon: WandSparkles, keywords: 'master limiter lautheit mix',
      run: () => applyMastering(m.id),
    })),

    { id: 'undo', label: 'Rückgängig', group: 'Bearbeiten', icon: Undo2, keywords: 'undo', run: () => s().undo() },
    { id: 'redo', label: 'Wiederholen', group: 'Bearbeiten', icon: Redo2, keywords: 'redo', run: () => s().redo() },
    { id: 'pattern:new', label: 'Neues Pattern', group: 'Bearbeiten', icon: Plus, keywords: 'pattern anlegen', run: addPattern },
    { id: 'pattern:clone', label: 'Pattern klonen', group: 'Bearbeiten', icon: Copy, keywords: 'pattern kopieren duplizieren', run: clonePattern },
    {
      id: 'playlist:splitByInstrument', label: 'Playlist nach Instrumenten aufteilen', group: 'Bearbeiten', icon: Rows3,
      keywords: 'spuren tracks channels split by channel arrangement trennen', run: () => { w().showMain('playlist'); splitByInstrument(); },
    },

    { id: 'help:shortcuts', label: 'Tastenkürzel anzeigen', group: 'Hilfe', icon: Keyboard, keywords: 'shortcuts tasten hilfe kürzel', run: openShortcuts },
    { id: 'help:licenses', label: 'Lizenzen und Quellen', group: 'Hilfe', icon: Scale, keywords: 'lizenz quellen namensnennung credits copyright samples aufnahmen open source cc0 cc-by mit', run: () => openLicenses() },
    ...(isTauri() ? [{
      id: 'help:logs', label: 'Crash-Log anzeigen', group: 'Hilfe', icon: Bug, keywords: 'absturz crash fehler log protokoll debug',
      run: () => void revealLogs().catch((e) => toast.error(`Crash-Log nicht zu öffnen: ${e}`)),
    } satisfies Command] : []),
  ];
}
