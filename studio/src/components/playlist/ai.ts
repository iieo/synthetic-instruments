import { askAi } from '@/lib/ai/ask';
import type { AiScope } from '@/lib/ai/ui';
import { openInlineAt, type AiItem } from '../pianoroll/AiMenu';
import { usePlaylistView } from './view';

export const clipLabel = (n: number) => `${n} ${n === 1 ? 'Clip' : 'Clips'}`;

/** AI actions for the clip selection, or the whole song without one. The first item is what Strg/Cmd+I opens. */
export function aiItems(): AiItem[] {
  const ids = [...usePlaylistView.getState().selection];
  if (ids.length) {
    const scope: AiScope = { kind: 'clips', clipIds: ids };
    return [
      { label: 'Mit KI bearbeiten …', shortcut: true, run: (at) => openInlineAt(scope, clipLabel(ids.length), at) },
      {
        label: 'Arrangement fortsetzen',
        run: () => askAi('Setze das Arrangement nach den ausgewählten Clips fort, mit passenden Patterns und einer sinnvollen Steigerung.', scope),
      },
    ];
  }
  const scope: AiScope = { kind: 'project' };
  return [
    { label: 'Mit KI bearbeiten …', shortcut: true, run: (at) => openInlineAt(scope, 'Song', at) },
    {
      label: 'Arrangement aus den Patterns bauen',
      run: () => askAi('Baue aus den vorhandenen Patterns ein vollständiges Arrangement in der Playlist, mit Intro, Aufbau, Höhepunkt und Outro.', scope),
    },
    {
      label: 'Arrangement fortsetzen',
      run: () => askAi('Setze das Arrangement in der Playlist nach dem letzten Clip fort, mit passenden Patterns und einer sinnvollen Steigerung.', scope),
    },
  ];
}

export const aiHeader = () => {
  const n = usePlaylistView.getState().selection.size;
  return n ? clipLabel(n) : 'Ganzer Song';
};
