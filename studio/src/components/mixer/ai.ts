import { askAi } from '@/lib/ai/ask';
import type { AiScope } from '@/lib/ai/ui';
import { MASTER_ID, type MixerTrack } from '@/lib/model/types';
import { openInlineAt, type AiItem } from '../pianoroll/AiMenu';

export const trackLabel = (t: MixerTrack) => (t.id === MASTER_ID ? 'Master' : `Spur ${t.name}`);

/** AI actions for a mixer track. The first item is what Strg/Cmd+I opens. */
export function mixerAiItems(t: MixerTrack): AiItem[] {
  const scope: AiScope = { kind: 'track', trackId: t.id };
  const isMaster = t.id === MASTER_ID;
  const items: AiItem[] = [
    { label: 'Mit KI bearbeiten …', shortcut: true, run: (at) => openInlineAt(scope, trackLabel(t), at) },
    {
      label: isMaster ? 'Mix-Check des Masters' : 'Mix-Check dieser Spur',
      run: () => askAi(
        isMaster
          ? 'Analysiere den Mix am Master: Pegel, Frequenzbalance, Dynamik und Stereobild. Nenne die größten Probleme und schlage konkrete Korrekturen vor.'
          : `Analysiere den Mix der Mixer-Spur „${t.name}“: Pegel, Frequenzbalance, Dynamik und Stereobild im Verhältnis zum Rest. Nenne Probleme und schlage konkrete Korrekturen vor.`,
        scope,
      ),
    },
  ];
  if (isMaster) {
    items.push({
      label: 'Mastern lassen',
      run: () => askAi('Mastere den Song: prüfe zuerst den Mix am Master, wähle dann einen passenden Mastering-Stil und sag kurz, warum.', scope),
    });
  }
  return items;
}
