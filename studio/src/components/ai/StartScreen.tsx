'use client';

import { Dices, FilePlusIcon, FolderOpenIcon, MicIcon, PlayIcon, SparklesIcon, WandSparklesIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getEngine } from '@/lib/audio/engine';
import { askAi } from '@/lib/ai/ask';
import { useAiSettings } from '@/lib/ai/settings';
import { applyBeatPlan, generateBeat, GENRES, randomSeed, SCALES, type GenreId, type GenreInfo } from '@/lib/beatgen';
import { useManifest } from '@/lib/engine/useManifest';
import { useStudio } from '@/lib/store';
import { useSession } from '@/lib/store/session';
import { quickVocals } from '../recording/vocalCommand';
import { newProject, openNewBeat, openProject } from '../shell/commands';
import { useWindows } from '../shell/windows';
import Composer from './Composer';
import { kbd } from '../shell/shortcuts';
import { isProjectEmpty } from './context';
import { focusComposer, openAiSettings, usePanelState } from './panelState';

const GERMAN_KEYS: Record<string, string> = { 'C#': 'Cis', Db: 'Des', Eb: 'Es', 'D#': 'Dis', 'F#': 'Fis', Gb: 'Ges', Ab: 'As', 'G#': 'Gis', Bb: 'B', 'A#': 'Ais', B: 'H' };
const keyLabel = (key: string, scale: string) => {
  const name = SCALES.find((s) => s.id === scale)?.name ?? scale;
  return `${GERMAN_KEYS[key] ?? key}-${name}`;
};

const prompt = (g: GenreInfo) =>
  `Bau mir einen ${g.name}-Beat mit ${Math.round((g.bpmRange[0] + g.bpmRange[1]) / 2)} BPM in ${keyLabel(g.defaultKey, g.defaultScale)}: ${g.description}`;

const SURPRISE = 'Überrasch mich: Plane mit plan_song (seed "random", apply true) einen eigenen Song und setz ihn um. Nimm die ungewöhnlichere passende Option.';

/** Centered start card over the workspace while the project is empty. */
export default function StartScreen() {
  const projectId = useStudio((s) => s.project.id);
  if (!useStartVisible()) return null;
  return <Card projectId={projectId} />;
}

/** Whether the start card is showing. The sidebar hides its key hint meanwhile. */
export function useStartVisible(): boolean {
  const project = useStudio((s) => s.project);
  const dismissed = usePanelState((s) => s.startDismissed.includes(project.id));
  return !dismissed && isProjectEmpty(project);
}

function Card({ projectId }: { projectId: string }) {
  const hasKey = useAiSettings((s) => s.hasKey);
  const refreshKey = useAiSettings((s) => s.refreshKey);
  const { manifest } = useManifest();
  const [error, setError] = useState<string | null>(null);
  const noKey = hasKey === false;
  const dismiss = () => usePanelState.getState().dismissStart(projectId);

  useEffect(() => { if (hasKey === null) void refreshKey(); }, [hasKey, refreshKey]);

  const ask = (t: string) => {
    if (!t.trim()) return;
    dismiss();
    askAi(t, { kind: 'project' });
  };

  const offline = (g: GenreInfo) => {
    if (!manifest) { setError('Die Instrumente laden noch. Versuch es gleich noch einmal.'); return; }
    try {
      const plan = generateBeat({ genre: g.id as GenreId }, randomSeed(), manifest);
      applyBeatPlan(plan, { mode: 'pattern' });
      useSession.getState().setCurrentPattern(useStudio.getState().project.patterns.at(-1)?.id ?? null);
      useWindows.getState().open('channelRack');
      dismiss();
      toast.success(`${g.name} in ${keyLabel(plan.key, plan.scale)}, ${plan.bpm} BPM, ${plan.channels.length} Spuren angelegt`, {
        action: { label: 'Abspielen', onClick: () => void getEngine().transport.play() },
        cancel: {
          label: 'In der KI verfeinern',
          onClick: () => {
            usePanelState.getState().setPrefill(`Verfeinere den ${g.name}-Beat: `);
            focusComposer();
          },
        },
        duration: 6000,
        // Sonner's own CSS is unlayered, so the utilities need ! to win.
        classNames: { toast: 'flex-wrap! gap-y-2!', content: 'basis-[calc(100%-2rem)]!', cancelButton: 'ml-auto!' },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="absolute inset-0 z-[700] grid place-items-center overflow-auto bg-background/70 p-6 backdrop-blur-[2px]">
      <div className="w-[min(640px,100%)] space-y-4 rounded-xl border bg-popover p-5 text-popover-foreground shadow-2xl">
        <div className="flex items-center gap-2">
          <SparklesIcon className="size-5 text-primary" />
          <h2 className="text-lg font-semibold">Was möchtest du bauen?</h2>
        </div>

        <Composer
          autoFocus
          onSubmit={ask}
          placeholder="z. B. düsterer Trap-Beat mit 808 und Glocken"
          textareaClassName="min-h-16"
        />
        {noKey && (
          <p className="text-xs text-muted-foreground">
            Für Aufträge an die KI brauchst du einen API-Key oder ein Setup-Token deines Claude-Abos.{' '}
            <Button variant="link" size="xs" className="h-auto px-0 text-xs" onClick={openAiSettings}>Anmelden</Button>
            {' '}Die Genres baut der Beat-Generator auch ohne KI.
          </p>
        )}

        <div className="space-y-2">
          <div className="text-xs text-muted-foreground">{noKey ? 'Beat erzeugen' : 'Oder mit einem Genre starten'}</div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {GENRES.map((g, i) => (
              <Tooltip key={g.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="flex h-11 min-w-0 items-center gap-2 rounded-md border bg-card px-2.5 text-left transition-colors hover:border-primary/60 hover:bg-accent"
                    onClick={() => (noKey ? offline(g) : ask(prompt(g)))}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ background: `oklch(0.72 0.14 ${(i * 360) / GENRES.length})` }} />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium">{g.name}</span>
                      <span className="block text-xs leading-tight text-muted-foreground tabular-nums">{g.bpmRange[0]}–{g.bpmRange[1]} BPM</span>
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-64">
                  {noKey ? `${g.name}-Beat mit dem Beat-Generator erzeugen` : g.description}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>

        {error && <p className="text-xs text-destructive">{error}</p>}

        <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
          {!noKey && <Button size="sm" variant="outline" onClick={() => ask(SURPRISE)}><Dices />Überrasch mich</Button>}
          <Button size="sm" variant="outline" onClick={() => void openProject()}><FolderOpenIcon />Projekt öffnen</Button>
          <Button size="sm" variant="outline" onClick={() => void newProject(true)}><PlayIcon />Demo laden</Button>
          <Button size="sm" variant="outline" onClick={() => { dismiss(); openNewBeat(); }}><WandSparklesIcon />Neuer Beat …</Button>
          <Button size="sm" variant="outline" onClick={() => { dismiss(); quickVocals(); }}><MicIcon />Gesang aufnehmen</Button>
          <Button size="sm" variant="ghost" onClick={dismiss}><FilePlusIcon />Leer starten</Button>
          <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Kbd>Leertaste</Kbd>spielt ab</span>
            <span className="flex items-center gap-1"><Kbd>{kbd('ai:command')}</Kbd>Befehle</span>
          </span>
        </div>
      </div>
    </div>
  );
}
