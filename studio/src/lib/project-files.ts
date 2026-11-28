import { exportWav, type ExportOptions } from './audio/export';
import { openFile, saveFile } from './platform';
import { useStudio } from './store';
import { PROJECT_FILE_EXT, serializeProject } from './store/serialize';

const safeName = (s: string) => s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Projekt';

export async function saveProjectFile(): Promise<string | null> {
  const p = useStudio.getState().project;
  return saveFile(serializeProject(p), `${safeName(p.name)}.${PROJECT_FILE_EXT}`, [{ name: 'Synth-Studio-Projekt', extensions: [PROJECT_FILE_EXT, 'json'] }]);
}

/** Opens a project file and replaces the current project. Throws on invalid files. */
export async function openProjectFile(): Promise<boolean> {
  const f = await openFile('text', [{ name: 'Synth-Studio-Projekt', extensions: [PROJECT_FILE_EXT, 'json'] }]);
  if (!f) return false;
  if (!f.text?.trim()) throw new Error(`${f.name} ist leer.`);
  useStudio.getState().loadProject(f.text);
  return true;
}

export async function exportProjectWav(opts: ExportOptions = {}): Promise<string | null> {
  const p = useStudio.getState().project;
  const { wav } = await exportWav(p, opts);
  return saveFile(wav, `${safeName(p.name)}.wav`, [{ name: 'WAV-Audio', extensions: ['wav'] }]);
}
