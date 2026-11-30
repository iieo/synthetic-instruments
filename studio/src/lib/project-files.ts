import { create } from 'zustand';
import { exportWav, type ExportOptions } from './audio/export';
import type { Project } from './model/types';
import { isTauri, openFile, saveFile } from './platform';
import { useStudio } from './store';
import { PROJECT_FILE_EXT, serializeProject } from './store/serialize';

const safeName = (s: string) => s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Projekt';

/** Where the project was last saved or opened from (path only in Tauri) and which state that was. */
export const useProjectFile = create<{ path: string | null; saved: Project | null }>()(() => ({ path: null, saved: null }));

const markSaved = (path: string | null, savedProject: Project = useStudio.getState().project, expectedLoadSeq?: number) => {
  if (expectedLoadSeq !== undefined && useStudio.getState().loadSeq !== expectedLoadSeq) return;
  useProjectFile.setState({ path, saved: savedProject });
};

/** Unsaved changes: the project differs from the last saved one and there is history to lose. */
export function hasUnsavedChanges(): boolean {
  const { project, past, future } = useStudio.getState();
  return project !== useProjectFile.getState().saved && (past.length > 0 || future.length > 0);
}

// A loaded or new project starts clean; its file path no longer applies.
useStudio.subscribe((s, prev) => {
  if (s.loadSeq !== prev.loadSeq) useProjectFile.setState({ path: null, saved: s.project });
});

/** Saves the project. In Tauri a known path is overwritten without a dialog unless `as` is set. */
export async function saveProjectFile(as = false): Promise<string | null> {
  const { project: p, loadSeq } = useStudio.getState();
  const data = serializeProject(p);
  const known = useProjectFile.getState().path;
  if (isTauri() && known && !as) {
    try {
      const { writeTextFile } = await import('@tauri-apps/plugin-fs');
      await writeTextFile(known, data);
      markSaved(known, p, loadSeq);
      return known;
    } catch {
      // Path no longer writable (moved, other session): fall back to the dialog.
    }
  }
  const path = await saveFile(data, `${safeName(p.name)}.${PROJECT_FILE_EXT}`, [{ name: 'Synth-Studio-Projekt', extensions: [PROJECT_FILE_EXT, 'json'] }]);
  if (path) markSaved(isTauri() ? path : null, p, loadSeq);
  return path;
}

/** Opens a project file and replaces the current project. Throws on invalid files. */
export async function openProjectFile(): Promise<boolean> {
  const f = await openFile('text', [{ name: 'Synth-Studio-Projekt', extensions: [PROJECT_FILE_EXT, 'json'] }]);
  if (!f) return false;
  if (!f.text?.trim()) throw new Error(`${f.name} ist leer.`);
  let unnamed = false;
  try {
    const raw = JSON.parse(f.text) as { name?: unknown };
    unnamed = typeof raw?.name !== 'string' || ['', 'Neues Projekt', 'Unbenannt'].includes(raw.name.trim());
  } catch { /* parseProject reports it */ }
  useStudio.getState().loadProject(f.text);
  if (unnamed) {
    const name = f.name.replace(/\.[^.]+$/, '').trim();
    if (name) useStudio.setState((s) => ({ project: { ...s.project, name } }));
  }
  markSaved(f.path ?? null);
  return true;
}

export async function exportProjectWav(opts: ExportOptions = {}): Promise<string | null> {
  const p = useStudio.getState().project;
  const { wav } = await exportWav(p, opts);
  return saveFile(wav, `${safeName(p.name)}.wav`, [{ name: 'WAV-Audio', extensions: ['wav'] }]);
}
