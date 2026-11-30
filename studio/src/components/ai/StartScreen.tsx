'use client';

import {
  ChevronDownIcon, Dices, FilePlusIcon, FolderOpenIcon, MicIcon, PlayIcon, ShuffleIcon, SlidersHorizontalIcon, SparklesIcon, WandSparklesIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getEngine } from '@/lib/audio/engine';
import { askAi } from '@/lib/ai/ask';
import { SURPRISES, useCreativeSettings } from '@/lib/ai/creative';
import { useAiSettings } from '@/lib/ai/settings';
import { applyBeatPlan, generateBeat, KEYS, randomSeed, SCALES, type GenreId } from '@/lib/beatgen';
import { useManifest } from '@/lib/engine/useManifest';
import {
  BRIEF_GENRE_LIST, BRIEF_MODES, parseTimeSig, TIME_SIGS,
  type BriefGenreCategory, type BriefGenreInfo, type BriefMode, type SongLength, type SoundPalette, type Surprise,
} from '@/lib/music/seed';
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

const CATEGORIES: { id: 'featured' | BriefGenreCategory; label: string }[] = [
  { id: 'featured', label: 'Beliebt' },
  { id: 'electronic', label: 'Elektronisch' },
  { id: 'hiphop', label: 'Hip-Hop & Urban' },
  { id: 'pop-rock', label: 'Pop, Rock & Funk' },
  { id: 'jazz-world-film', label: 'Jazz, Welt & Film' },
];

const FEATURED_IDS = new Set(['lofi', 'trap', 'house', 'synthwave', 'pop', 'indie', 'funk', 'jazz', 'cinematic', 'dnb', 'world', 'folk', 'ambient']);

const MOOD_OPTIONS: { id: string; label: string }[] = [
  { id: 'auto', label: 'Zufällig' },
  { id: 'düster, atmosphärisch', label: 'Düster' },
  { id: 'melancholisch, sehnsüchtig', label: 'Melancholisch' },
  { id: 'euphorisch, sonnig', label: 'Euphorisch' },
  { id: 'entspannt, verträumt', label: 'Entspannt' },
  { id: 'treibend, energiegeladen', label: 'Treibend' },
  { id: 'episch, filmisch', label: 'Episch' },
  { id: 'groovig, warm, funky', label: 'Groovig' },
  { id: 'mystisch, exotisch', label: 'Mystisch' },
];

const PALETTE_OPTIONS: { id: SoundPalette; label: string }[] = [
  { id: 'hybrid', label: 'Gemischt' },
  { id: 'synthetic', label: 'Synthetisch' },
  { id: 'recorded', label: 'Echte Aufnahmen' },
  { id: 'acoustic', label: 'Akustisch / Orchester' },
  { id: 'vintage', label: 'Vintage / Analog' },
  { id: 'world', label: 'Weltmusik' },
];

type StartScope = 'song' | 'sketch' | 'epic' | 'loop';
const SCOPE_OPTIONS: { id: StartScope; label: string }[] = [
  { id: 'song', label: 'Ganzer Song' },
  { id: 'sketch', label: 'Kurze Skizze' },
  { id: 'epic', label: 'Langer Track' },
  { id: 'loop', label: '4-Takt-Loop' },
];

const MODE_LABELS: Record<BriefMode, string> = {
  major: 'Dur', minor: 'Moll', dorian: 'Dorisch', phrygian: 'Phrygisch',
  phrygianDominant: 'Phrygisch-Dominant', lydian: 'Lydisch', mixolydian: 'Mixolydisch',
  harmonicMinor: 'Harmonisch Moll', melodicMinor: 'Melodisch Moll', blues: 'Blues',
};

const KEY_ROOT_INDEX: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

const IDEA_SEEDS = [
  'Ein melancholischer 6/8-Filmscore mit Duduk, Cello-Ostinato und Chromatic-Mediant-Wechsel im Finale',
  'Ein treibender 70er-Funk-Groove mit Clavinet, Moog-Bass, Bläser-Stabs und synkopierten Ghost-Snares',
  'Ein verträumter Lydisch-Ambient-Track im 3/4-Takt mit Granular-Pad, Celesta und langsamer Filter-Bewegung',
  'Ein keltischer 6/8-Folk-Tanz mit Tin Whistle, Bouzouki, Bodhrán und Hurdy-Gurdy-Bordun',
  'Ein hypnotischer 5/4-IDM-Track mit euklidischer Percussion, Karplus-Synth und unerwarteten Quartakkorden',
  'Ein entspannter Bossa-Nova mit Nylongitarre, Querflöte, Rootless-Maj9-Voicings und warmem Kontrabass',
  'Ein dunkler Phrygisch-Dominant-Trap-Beat mit Guzheng, tiefen 808-Glides und wechselnden Hi-Hat-Mustern',
  'Ein nostalgischer 80er-Synthwave mit Juno-Pad, Prophet-Brass, Oktav-Bass und Gated-Reverb-Snare',
  'Ein intimes Neoklassik-Stück im 3/4-Takt mit gebrochenem Klavier, Cello-Gegenbewegung und Trugschluss',
  'Ein sonniger Reggae-Dub mit One-Drop-Groove, Melodica-Hook, Orgel-Skank und Delay-Throws',
  'Ein moderner Jazz-Track in Dorisch mit Vibraphon, Walking Bass, Soprano-Sax und Tritonus-Substitution',
  'Ein orientalischer 7/8-Weltmusik-Groove mit Ney, Santoor, Udu und Call-and-Response-Melodie',
];

type LyricsMode = 'none' | 'sing-de' | 'sing-en' | 'rap-de' | 'rap-en';
const LYRICS_OPTIONS: { id: LyricsMode; label: string }[] = [
  { id: 'none', label: 'Ohne Text' },
  { id: 'sing-de', label: 'Gesang (DE)' },
  { id: 'sing-en', label: 'Gesang (EN)' },
  { id: 'rap-de', label: 'Rap (DE)' },
  { id: 'rap-en', label: 'Rap (EN)' },
];

interface StartOptions {
  mood: string;
  palette: SoundPalette;
  scope: StartScope;
  lyricsMode: LyricsMode;
  timeSig: string;
  key: string;
  mode: string;
  bpm: string;
}

function lyricsInstruction(m: LyricsMode): string {
  switch (m) {
    case 'sing-de': return 'Schreib außerdem einen singbaren deutschen Songtext passend zu Arrangement und Takten mit Gesangsmelodie je Silbe mit write_lyrics (open_panel true, melody_track true) und richte mit setup_vocals + prepare_recording eine Gesangsspur zum direkten Einsingen ein.';
    case 'sing-en': return 'Schreib außerdem einen singbaren englischen Songtext passend zu Arrangement und Takten mit Gesangsmelodie je Silbe mit write_lyrics (open_panel true, melody_track true) und richte mit setup_vocals + prepare_recording eine Gesangsspur zum direkten Einsingen ein.';
    case 'rap-de': return 'Schreib außerdem einen starken deutschen Rap-Text mit sauberem Flow und Binnenreimen passend zu den Takten mit Melodie je Silbe mit write_lyrics (open_panel true, melody_track true) und richte mit setup_vocals + prepare_recording eine Gesangsspur zum direkten Einrappen ein.';
    case 'rap-en': return 'Schreib außerdem einen starken englischen Rap-Text mit sauberem Flow und Binnenreimen passend zu den Takten mit Melodie je Silbe mit write_lyrics (open_panel true, melody_track true) und richte mit setup_vocals + prepare_recording eine Gesangsspur zum direkten Einrappen ein.';
    case 'none': return '';
  }
}

function buildLocksSummary(opts: StartOptions): string {
  const locks: string[] = [];
  if (opts.palette !== 'hybrid') locks.push(`soundPalette "${opts.palette}"`);
  if (opts.scope === 'sketch') locks.push('length "sketch"');
  else if (opts.scope === 'epic') locks.push('length "epic"');
  if (opts.timeSig !== 'auto') locks.push(`timeSig "${opts.timeSig}"`);
  if (opts.key !== 'auto') locks.push(`key "${opts.key}"`);
  if (opts.mode !== 'auto') locks.push(`mode "${opts.mode}"`);
  const bpmNum = Number(opts.bpm);
  if (opts.bpm.trim() && Number.isFinite(bpmNum) && bpmNum >= 20 && bpmNum <= 400) locks.push(`tempo ${Math.round(bpmNum)}`);
  return locks.join(', ');
}

function buildGenrePrompt(g: BriefGenreInfo, opts: StartOptions): string {
  const locks = buildLocksSummary(opts);
  const moodPart = opts.mood !== 'auto' ? ` mit Stimmung "${opts.mood}"` : '';
  const scopePart = opts.scope === 'loop'
    ? 'Baue daraus einen ausgefeilten, abwechslungsreichen 4- bis 8-Takt-Loop im aktuellen Pattern (kein volles Arrangement nötig).'
    : 'Arrangiere die Teile vollständig in der Playlist nach der Form aus dem Song-Brief.';
  const lyricsPart = lyricsInstruction(opts.lyricsMode);
  return `Starte ein neues ${g.name}-Projekt${moodPart}. Rufe zuerst plan_song auf (genre "${g.id}", seed "random", apply true${opts.mood !== 'auto' ? `, mood "${opts.mood}"` : ''}${locks ? `, locks { ${locks} }` : ''}) und setze den Song-Brief musikalisch um. ${scopePart}${lyricsPart ? ` ${lyricsPart}` : ''}`;
}

function buildCustomPrompt(text: string, opts: StartOptions): string {
  const locks = buildLocksSummary(opts);
  const extras: string[] = [];
  if (opts.mood !== 'auto') extras.push(`Stimmung: ${opts.mood}`);
  if (opts.scope === 'loop') extras.push('Umfang: kompakter 4–8-Takt-Loop');
  if (locks) extras.push(`plan_song locks: { ${locks} }`);
  const lyricsPart = lyricsInstruction(opts.lyricsMode);
  if (!extras.length && !lyricsPart) return text;
  return `${text}${lyricsPart ? `\n\n${lyricsPart}` : ''}${extras.length ? `\n\n[Gewählte Projekt-Optionen: ${extras.join(' | ')}]` : ''}`;
}

function buildSurprisePrompt(opts: StartOptions): string {
  const locks = buildLocksSummary(opts);
  const moodPart = opts.mood !== 'auto' ? `, mood "${opts.mood}"` : '';
  const scopePart = opts.scope === 'loop' ? ' Bau daraus einen starken 4–8-Takt-Loop.' : '';
  const lyricsPart = lyricsInstruction(opts.lyricsMode);
  return `Überrasch mich: Plane mit plan_song (seed "random", apply true${moodPart}${locks ? `, locks { ${locks} }` : ''}) einen eigenen, unverwechselbaren Song und setz ihn um. Wähle bewusst die ungewöhnlichere, aber stimmige musikalische Option.${scopePart}${lyricsPart ? ` ${lyricsPart}` : ''}`;
}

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
  const surprise = useCreativeSettings((s) => s.surprise);
  const setSurprise = useCreativeSettings((s) => s.setSurprise);
  const { manifest } = useManifest();

  const [category, setCategory] = useState<'featured' | BriefGenreCategory>('featured');
  const [mood, setMood] = useState<string>('auto');
  const [palette, setPalette] = useState<SoundPalette>('hybrid');
  const [scope, setScope] = useState<StartScope>('song');
  const [lyricsMode, setLyricsMode] = useState<LyricsMode>('none');
  const [timeSig, setTimeSig] = useState<string>('auto');
  const [key, setKey] = useState<string>('auto');
  const [mode, setMode] = useState<string>('auto');
  const [bpm, setBpm] = useState<string>('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [ideaText, setIdeaText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const noKey = hasKey === false;
  const dismiss = () => usePanelState.getState().dismissStart(projectId);
  const opts: StartOptions = { mood, palette, scope, lyricsMode, timeSig, key, mode, bpm };

  useEffect(() => { if (hasKey === null) void refreshKey(); }, [hasKey, refreshKey]);

  const applyManualProjectSetup = () => {
    const a = useStudio.getState();
    const bpmNum = Number(bpm);
    if (bpm.trim() && Number.isFinite(bpmNum) && bpmNum >= 20 && bpmNum <= 400) a.setBpm(Math.round(bpmNum));
    if (timeSig !== 'auto') {
      const ts = parseTimeSig(timeSig);
      a.setTimeSig(ts.num, ts.den);
    }
    if (key !== 'auto' && key in KEY_ROOT_INDEX) {
      a.setProjectKey({ root: KEY_ROOT_INDEX[key], scale: (mode !== 'auto' ? mode : 'minor') as BriefMode });
    }
  };

  const ask = (t: string) => {
    if (!t.trim()) return;
    dismiss();
    askAi(t, { kind: 'project' });
  };

  const handleSubmitCustom = (t: string) => {
    if (!t.trim()) return;
    ask(buildCustomPrompt(t.trim(), opts));
  };

  const offline = (g: BriefGenreInfo) => {
    if (!manifest) { setError('Die Instrumente laden noch. Versuch es gleich noch einmal.'); return; }
    if (!g.beatGenre) {
      setError(`${g.name} braucht die KI-Anbindung. Melde dich an oder wähle ein Beat-Generator-Genre.`);
      return;
    }
    try {
      const bpmNum = Number(bpm);
      const spec: { genre: GenreId; key?: string; bpm?: number; sections?: boolean } = {
        genre: g.beatGenre,
        ...(key !== 'auto' ? { key } : {}),
        ...(bpm.trim() && Number.isFinite(bpmNum) && bpmNum >= 20 && bpmNum <= 400 ? { bpm: Math.round(bpmNum) } : {}),
        ...(scope === 'song' || scope === 'epic' ? { sections: true } : {}),
      };
      const plan = generateBeat(spec, randomSeed(), manifest);
      applyBeatPlan(plan, { mode: scope === 'song' || scope === 'epic' ? 'song' : 'pattern' });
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

  const rollIdea = () => {
    const pick = IDEA_SEEDS[Math.floor(Math.random() * IDEA_SEEDS.length)];
    setIdeaText(pick);
  };

  const startEmpty = () => {
    applyManualProjectSetup();
    dismiss();
  };

  const visibleGenres = BRIEF_GENRE_LIST.filter((g) => (category === 'featured' ? FEATURED_IDS.has(g.id) : g.category === category));
  const customOptionCount = [timeSig !== 'auto', key !== 'auto', mode !== 'auto', !!bpm.trim()].filter(Boolean).length;

  return (
    <div className="absolute inset-0 z-[700] grid place-items-center overflow-auto bg-background/70 p-4 sm:p-6 backdrop-blur-[2px]">
      <div className="w-[min(760px,100%)] space-y-3.5 rounded-xl border bg-popover p-5 text-popover-foreground shadow-2xl">
        <div className="flex items-center gap-2">
          <SparklesIcon className="size-5 text-primary" />
          <h2 className="text-lg font-semibold">Was möchtest du bauen?</h2>
          {!noKey && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="xs" variant="ghost" className="ml-auto gap-1.5 text-xs text-muted-foreground" onClick={rollIdea}>
                  <ShuffleIcon className="size-3.5" />
                  Idee würfeln
                </Button>
              </TooltipTrigger>
              <TooltipContent className="z-[800]">Schreibt eine zufällige Song-Idee ins Eingabefeld</TooltipContent>
            </Tooltip>
          )}
        </div>

        <Composer
          autoFocus
          onSubmit={handleSubmitCustom}
          prefill={ideaText}
          onPrefillTaken={() => setIdeaText(null)}
          placeholder="z. B. melancholischer 6/8-Filmscore mit Duduk und Streichern oder funkiger 70s-Groove"
          textareaClassName="min-h-16"
        />
        {noKey && (
          <p className="text-xs text-muted-foreground">
            Für Aufträge an die KI brauchst du einen API-Key oder ein Setup-Token deines Claude-Abos.{' '}
            <Button variant="link" size="xs" className="h-auto px-0 text-xs" onClick={openAiSettings}>Anmelden</Button>
            {' '}Genres mit Beat-Generator funktionieren auch ohne KI.
          </p>
        )}

        {/* Quick creative options for the new project */}
        <div className="grid grid-cols-2 gap-2 rounded-lg border bg-card/60 p-2.5 sm:grid-cols-5">
          <div className="space-y-1">
            <Label htmlFor="start-mood" className="text-2xs text-muted-foreground">Stimmung</Label>
            <Select value={mood} onValueChange={setMood}>
              <SelectTrigger id="start-mood" size="sm" className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[800]">
                {MOOD_OPTIONS.map((m) => <SelectItem key={m.id} value={m.id} className="text-xs">{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="start-palette" className="text-2xs text-muted-foreground">Klangwelt</Label>
            <Select value={palette} onValueChange={(v) => setPalette(v as SoundPalette)}>
              <SelectTrigger id="start-palette" size="sm" className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[800]">
                {PALETTE_OPTIONS.map((p) => <SelectItem key={p.id} value={p.id} className="text-xs">{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="start-scope" className="text-2xs text-muted-foreground">Umfang</Label>
            <Select value={scope} onValueChange={(v) => setScope(v as StartScope)}>
              <SelectTrigger id="start-scope" size="sm" className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[800]">
                {SCOPE_OPTIONS.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="start-lyrics" className="text-2xs text-muted-foreground">Songtext</Label>
            <Select value={lyricsMode} onValueChange={(v) => setLyricsMode(v as LyricsMode)}>
              <SelectTrigger id="start-lyrics" size="sm" className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[800]">
                {LYRICS_OPTIONS.map((l) => <SelectItem key={l.id} value={l.id} className="text-xs">{l.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 space-y-1 sm:col-span-1">
            <Label className="text-2xs text-muted-foreground">Überraschung</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              spacing={0}
              value={surprise}
              onValueChange={(v) => { if (v) setSurprise(v as Surprise); }}
              className="w-full"
            >
              {SURPRISES.map((s) => (
                <ToggleGroupItem key={s.id} value={s.id} className="h-7 flex-1 px-1.5 text-2xs" title={s.hint}>
                  {s.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        {/* Collapsible musical setup: time signature, key, mode, tempo */}
        <Collapsible open={moreOpen} onOpenChange={setMoreOpen} className="rounded-lg border">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <SlidersHorizontalIcon className="size-3.5" />
              <span className="font-medium">Taktart, Tonart & Tempo festlegen</span>
              {customOptionCount > 0 && <Badge variant="secondary" className="h-4 px-1.5 text-2xs">{customOptionCount} aktiv</Badge>}
              <span className="ml-auto text-2xs">{moreOpen ? 'Einklappen' : 'Automatisch würfeln'}</span>
              <ChevronDownIcon className={`size-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="grid grid-cols-2 gap-2 border-t p-2.5 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="start-timesig" className="text-2xs text-muted-foreground">Taktart</Label>
              <Select value={timeSig} onValueChange={setTimeSig}>
                <SelectTrigger id="start-timesig" size="sm" className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="z-[800]">
                  <SelectItem value="auto" className="text-xs">Automatisch</SelectItem>
                  {TIME_SIGS.map((ts) => <SelectItem key={ts} value={ts} className="font-mono text-xs">{ts}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="start-key" className="text-2xs text-muted-foreground">Grundton</Label>
              <Select value={key} onValueChange={setKey}>
                <SelectTrigger id="start-key" size="sm" className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="z-[800]">
                  <SelectItem value="auto" className="text-xs">Automatisch</SelectItem>
                  {KEYS.map((k) => <SelectItem key={k} value={k} className="text-xs">{GERMAN_KEYS[k] ?? k}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="start-mode" className="text-2xs text-muted-foreground">Modus / Skala</Label>
              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger id="start-mode" size="sm" className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="z-[800]">
                  <SelectItem value="auto" className="text-xs">Automatisch</SelectItem>
                  {BRIEF_MODES.map((m) => <SelectItem key={m} value={m} className="text-xs">{MODE_LABELS[m]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="start-bpm" className="text-2xs text-muted-foreground">Tempo (BPM)</Label>
              <Input
                id="start-bpm"
                type="number"
                min={20}
                max={400}
                placeholder="Auto"
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                className="h-7 font-mono text-xs tabular-nums md:text-xs"
              />
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Genre picker with categories */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">{noKey ? 'Beat erzeugen' : 'Oder mit einem Genre starten (jeder Klick würfelt neu)'}</span>
            <div className="flex flex-wrap gap-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`rounded-md px-2 py-0.5 text-2xs font-medium transition-colors ${category === c.id ? 'bg-primary text-primary-foreground' : 'bg-muted/60 text-muted-foreground hover:bg-accent hover:text-foreground'}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {visibleGenres.map((g, i) => {
              const disabledOffline = noKey && !g.beatGenre;
              return (
                <Tooltip key={g.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      disabled={disabledOffline}
                      className={`flex h-11 min-w-0 items-center gap-2 rounded-md border bg-card px-2.5 text-left transition-colors ${disabledOffline ? 'cursor-not-allowed opacity-45' : 'hover:border-primary/60 hover:bg-accent'}`}
                      onClick={() => (noKey ? offline(g) : ask(buildGenrePrompt(g, opts)))}
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ background: `oklch(0.72 0.14 ${(i * 360) / Math.max(1, visibleGenres.length)})` }} />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium">{g.name}</span>
                        <span className="block text-xs leading-tight text-muted-foreground tabular-nums">{g.bpmRange[0]}–{g.bpmRange[1]} BPM</span>
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">
                    {disabledOffline ? `${g.name} benötigt die KI-Anbindung.` : g.description}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </div>

        {error && <p className="text-xs text-destructive">{error}</p>}

        <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
          {!noKey && <Button size="sm" variant="outline" onClick={() => ask(buildSurprisePrompt(opts))}><Dices />Überrasch mich</Button>}
          <Button size="sm" variant="outline" onClick={() => void openProject()}><FolderOpenIcon />Projekt öffnen</Button>
          <Button size="sm" variant="outline" onClick={() => void newProject(true)}><PlayIcon />Demo laden</Button>
          <Button size="sm" variant="outline" onClick={() => { dismiss(); openNewBeat(); }}><WandSparklesIcon />Neuer Beat …</Button>
          <Button size="sm" variant="outline" onClick={() => { dismiss(); quickVocals(); }}><MicIcon />Gesang aufnehmen</Button>
          <Button size="sm" variant="ghost" onClick={startEmpty}><FilePlusIcon />Leer starten</Button>
          <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Kbd>Leertaste</Kbd>spielt ab</span>
            <span className="flex items-center gap-1"><Kbd>{kbd('ai:command')}</Kbd>Befehle</span>
          </span>
        </div>
      </div>
    </div>
  );
}
