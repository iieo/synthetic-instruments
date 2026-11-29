import { useStudio } from '../../store';
import { arr, obj, str } from '../schema';
import { MAX_PARALLEL } from '../limits';
import { runningTasks, startTask } from '../subagents';
import { defineTool } from './types';

type DelegateIn = { tasks: { title: string; instructions: string }[] };

const delegate = defineTool<DelegateIn>({
  name: 'delegate',
  description: `Gibt Teilaufgaben an Subagents ab, die parallel im Hintergrund am Projekt arbeiten (höchstens ${MAX_PARALLEL} gleichzeitig). Kehrt sofort zurück; jeder Subagent meldet sich mit einem Bericht, sobald er fertig ist. Jeder Auftrag muss für sich allein verständlich sein: Ziel, genaue Channels/Patterns/Takte, die er ändern darf, Tonart, Tempo, Stil und Akkorde, die er braucht. Zwei Subagents nie dieselben Channels oder Patterns geben. Subagents können nicht weiter delegieren und nichts abspielen.`,
  mutating: true,
  schema: obj({
    tasks: arr(obj({
      title: str('Kurzer Titel, z. B. "Drums Strophe und Refrain"'),
      instructions: str('Vollständiger Auftrag mit Zuständigkeit (Channels, Patterns, Takte), musikalischen Vorgaben und erwartetem Ergebnis'),
    }), 'Unabhängige Teilaufgaben'),
  }),
  describe: (i) => [
    `${i.tasks.length} ${i.tasks.length === 1 ? 'Subagent' : 'Subagents'} starten: ${i.tasks.map((t) => t.title).join(', ')}`,
    'Die Subagents ändern das Projekt danach ohne weitere Rückfrage.',
  ],
  run: ({ tasks }) => {
    if (!tasks.length) throw new Error('Mindestens einen Auftrag angeben');
    const key = useStudio.getState().project.id;
    const free = MAX_PARALLEL - runningTasks(key).length;
    if (free <= 0) throw new Error(`Es laufen schon ${MAX_PARALLEL} Subagents. Warte auf ihre Berichte.`);
    const started = tasks.slice(0, free);
    for (const t of started) startTask(key, t.title.trim() || 'Teilaufgabe', t.instructions);
    const skipped = tasks.slice(free);
    return [
      `Gestartet: ${started.map((t) => `„${t.title}“`).join(', ')}. Die Berichte kommen als eigene Nachrichten, sobald die Subagents fertig sind.`,
      skipped.length ? `Nicht gestartet (Limit ${MAX_PARALLEL}): ${skipped.map((t) => `„${t.title}“`).join(', ')}. Gib sie später ab.` : '',
      'Beende deine Antwort jetzt mit einem Satz an den Nutzer, was gerade parallel läuft.',
    ].filter(Boolean).join('\n');
  },
  summary: (i) => `${i.tasks.length} ${i.tasks.length === 1 ? 'Subagent' : 'Subagents'} gestartet`,
});

export const DELEGATE_TOOLS = [delegate];
