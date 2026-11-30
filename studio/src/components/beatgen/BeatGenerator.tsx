'use client';

import { ChevronRightIcon, DicesIcon, PlayIcon, SparklesIcon, SquareIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TempoControl, TempoControlInput, TempoControlTap } from '@/components/ui/tempo-control';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { askAi } from '@/lib/ai/ask';
import { getEngine } from '@/lib/audio/engine';
import { applyBeatPlan, generateBeat, GENRES, KEYS, randomSeed, SCALES } from '@/lib/beatgen';
import type { ApplyResult, BeatPlan, BeatSpec, GenreId, PlanPattern, ScaleId, SectionId, TrackRole } from '@/lib/beatgen';
import { GENRE_PROFILES } from '@/lib/beatgen/genres';
import { useManifest } from '@/lib/engine/useManifest';
import type { Id, Project } from '@/lib/model/types';
import { TICKS_PER_STEP } from '@/lib/model/types';
import { useStudio } from '@/lib/store';
import { useSession } from '@/lib/store/session';

const PARTS: { role: TrackRole; label: string }[] = [
  { role: 'drums', label: 'Drums' },
  { role: 'bass', label: 'Bass' },
  { role: 'chords', label: 'Akkorde' },
  { role: 'melody', label: 'Melodie' },
];

const SECTION_ORDER: SectionId[] = ['intro', 'verse', 'build', 'drop', 'break', 'outro'];
const BAR_OPTIONS = [1, 2, 4, 8];

const GERMAN_KEYS: Record<string, string> = { 'C#': 'Cis', Db: 'Des', Eb: 'Es', 'D#': 'Dis', 'F#': 'Fis', Gb: 'Ges', Ab: 'As', 'G#': 'Gis', Bb: 'B', 'A#': 'Ais', B: 'H' };
const keyName = (k: string) => GERMAN_KEYS[k] ?? k;
const keyLabel = (key: string, scale: string) => `${keyName(key)}-${SCALES.find((s) => s.id === scale)?.name ?? scale}`;
const genreHue = (id: GenreId) => `oklch(0.72 0.14 ${(GENRES.findIndex((g) => g.id === id) * 360) / GENRES.length})`;

type Mode = 'pattern' | 'song';
interface Preview { after: Project; patternBefore: Id | null; result: ApplyResult; plan: BeatPlan }

/** Tooltip on an enabled button, or on a wrapping span when the button is disabled (disabled buttons get no pointer events). */
function Hint({ tip, disabled, children }: { tip: ReactNode; disabled?: boolean; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {disabled ? <span tabIndex={0} className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">{children}</span> : children}
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{tip}</TooltipContent>
    </Tooltip>
  );
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={htmlFor} className="text-xs font-normal text-muted-foreground">
        {label}
        {hint && <span className="ml-auto font-mono text-2xs tabular-nums">{hint}</span>}
      </Label>
      {children}
    </div>
  );
}

export default function BeatGenerator() {
  const { manifest, error: manifestError } = useManifest();
  const [genre, setGenre] = useState<GenreId>('trap');
  const [key, setKey] = useState(GENRE_PROFILES.trap.defaultKey);
  const [scale, setScale] = useState<ScaleId>(GENRE_PROFILES.trap.defaultScale);
  const [bpm, setBpm] = useState(GENRE_PROFILES.trap.bpmDefault);
  const [complexity, setComplexity] = useState(0.5);
  const [bars, setBars] = useState(4);
  const [parts, setParts] = useState<Record<TrackRole, boolean>>({ drums: true, bass: true, chords: true, melody: true });
  const [sections, setSections] = useState(false);
  const [seed, setSeed] = useState(1);
  const [partSeeds, setPartSeeds] = useState<Partial<Record<TrackRole, number>>>({});
  const [advanced, setAdvanced] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  /** Description of the beat last put into the project, for "Mit KI verfeinern". */
  const [placed, setPlaced] = useState<string | null>(null);
  const preview = useRef<Preview | null>(null);

  useEffect(() => { setSeed(randomSeed()); }, []);

  const spec: BeatSpec = useMemo(
    () => ({ genre, key, scale, bpm, complexity, bars, sections, parts, partSeeds }),
    [genre, key, scale, bpm, complexity, bars, sections, parts, partSeeds],
  );

  const { plan, error } = useMemo((): { plan: BeatPlan | null; error: string | null } => {
    if (!manifest) return { plan: null, error: null };
    try { return { plan: generateBeat(spec, seed, manifest), error: null }; }
    catch (e) { return { plan: null, error: e instanceof Error ? e.message : String(e) }; }
  }, [spec, seed, manifest]);

  const changeGenre = (id: GenreId) => {
    const p = GENRE_PROFILES[id];
    setGenre(id);
    setBpm(p.bpmDefault);
    setKey(p.defaultKey);
    setScale(p.defaultScale);
  };

  const rollAll = () => { setSeed(randomSeed()); setPartSeeds({}); };
  const rollPart = (role: TrackRole) => setPartSeeds((s) => ({ ...s, [role]: randomSeed() }));

  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));

  const announce = (pl: BeatPlan, res: ApplyResult, mode: Mode, patternBefore: Id | null) => {
    const after = useStudio.getState().project;
    const tracks = Object.keys(res.channelIds).length;
    toast.success(`${GENRE_PROFILES[pl.genre].name} in ${keyLabel(pl.key, pl.scale)}, ${pl.bpm} BPM, ${tracks} ${tracks === 1 ? 'Spur' : 'Spuren'} angelegt`, {
      description: mode === 'song' ? `${res.clipIds.length} Clips in der Playlist.` : undefined,
      duration: 6000,
      action: {
        label: 'Abspielen',
        onClick: () => {
          const t = getEngine().transport;
          if (t.state.mode !== mode) t.setMode(mode);
          void t.play();
        },
      },
      cancel: {
        label: 'Rückgängig',
        onClick: () => {
          if (useStudio.getState().project !== after) {
            toast.warning('Das Projekt wurde inzwischen geändert. Mit Strg+Z nimmst du den Beat Schritt für Schritt zurück.');
            return;
          }
          getEngine().transport.stop();
          useStudio.getState().undo();
          useSession.getState().setCurrentPattern(patternBefore);
          setPlaced(null);
        },
      },
    });
  };

  // Preview = apply as one undo step and play the pattern; stopping undoes exactly that step.
  const undoPreview = () => {
    const p = preview.current;
    preview.current = null;
    if (!p) return true;
    if (useStudio.getState().project !== p.after) return false;
    useStudio.getState().undo();
    useSession.getState().setCurrentPattern(p.patternBefore);
    return true;
  };

  const startPreview = (pl: BeatPlan) => {
    const patternBefore = preview.current?.patternBefore ?? useSession.getState().currentPatternId;
    undoPreview();
    const result = applyBeatPlan(pl, { mode: 'pattern' });
    preview.current = { after: useStudio.getState().project, patternBefore, result, plan: pl };
    const t = getEngine().transport;
    if (t.state.mode !== 'pattern') t.setMode('pattern');
    void t.play();
    setPreviewing(true);
    setPlaced(result.summary);
  };

  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearSwapTimer = () => {
    if (swapTimer.current !== null) {
      clearTimeout(swapTimer.current);
      swapTimer.current = null;
    }
  };

  const stopPreview = () => {
    clearSwapTimer();
    getEngine().transport.stop();
    const clean = undoPreview();
    setPreviewing(false);
    if (clean) setPlaced(null);
    else toast.warning('Das Projekt wurde seit der Vorschau geändert, deshalb bleibt der Beat drin. Mit Strg+Z kannst du ihn zurücknehmen.');
  };

  const togglePreview = () => {
    if (previewing) { stopPreview(); return; }
    if (!plan) return;
    try { startPreview(plan); } catch (e) { fail(e); }
  };

  const keep = () => {
    clearSwapTimer();
    const p = preview.current;
    preview.current = null;
    setPreviewing(false);
    if (p) announce(p.plan, p.result, 'pattern', p.patternBefore);
  };

  const apply = (mode: Mode) => {
    if (!plan) return;
    clearSwapTimer();
    try {
      if (previewing && mode === 'pattern') { keep(); return; }
      let patternBefore = useSession.getState().currentPatternId;
      if (previewing) {
        patternBefore = preview.current?.patternBefore ?? patternBefore;
        getEngine().transport.stop();
        undoPreview();
        setPreviewing(false);
      }
      const res = applyBeatPlan(plan, { mode });
      setPlaced(res.summary);
      announce(plan, res, mode, patternBefore);
    } catch (e) {
      fail(e);
    }
  };

  const refine = () => {
    if (!placed) return;
    askAi(
      `Verfeinere den eben generierten Beat: mach Drums, Bass, Akkorde und Melodie lebendiger und abwechslungsreicher und prüfe den Mix. Zusammenfassung des Generators: ${placed}`,
      { kind: 'project' },
    );
  };

  // Clean up an active preview if the dialog is closed/unmounted.
  useEffect(() => () => {
    clearSwapTimer();
    if (preview.current) {
      getEngine().transport.stop();
      undoPreview();
    }
  }, []);

  // Re-rolling while the preview plays swaps the beat in place, like a loop starter.
  useEffect(() => {
    if (!previewing || !plan) return;
    clearSwapTimer();
    swapTimer.current = setTimeout(() => {
      swapTimer.current = null;
      if (!preview.current) return;
      try { startPreview(plan); } catch (e) { fail(e); }
    }, 200);
    return clearSwapTimer;
  }, [plan]);

  const info = GENRE_PROFILES[genre];
  const noPlanReason = manifestError
    ? 'Die Instrumente konnten nicht geladen werden.'
    : !manifest ? 'Die Instrumente laden noch.'
    : error ? 'Mit diesen Einstellungen lässt sich kein Beat erzeugen.'
    : null;

  return (
    <div className="@container/beatgen flex h-full min-h-0 flex-col text-xs">
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-0.5 pb-3">
        <section className="space-y-1.5" aria-label="Genre">
          <div className="flex items-baseline gap-2">
            <h3 className="text-xs font-medium">Genre</h3>
            <span className="min-w-0 truncate text-muted-foreground" title={info.description}>{info.description}</span>
          </div>
          <div role="radiogroup" aria-label="Genre" className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-1.5">
            {GENRES.map((g) => {
              const selected = g.id === genre;
              return (
                <Tooltip key={g.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => changeGenre(g.id)}
                      className={`flex h-11 min-w-0 items-center gap-2 rounded-md border bg-card px-2.5 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 ${selected ? 'border-primary ring-1 ring-primary' : 'hover:border-primary/60'}`}
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ background: genreHue(g.id) }} />
                      <span className="min-w-0">
                        <span className={`block truncate text-xs font-medium ${selected ? 'text-primary' : ''}`}>{g.name}</span>
                        <span className="block font-mono text-2xs leading-tight text-muted-foreground tabular-nums">{g.bpmRange[0]}–{g.bpmRange[1]} BPM</span>
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">{g.description}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </section>

        <section className="flex flex-wrap items-end gap-x-4 gap-y-3" aria-label="Grundeinstellungen">
          <Field label="Tonart" htmlFor="beatgen-key">
            <div className="flex gap-1">
              <Select value={key} onValueChange={setKey}>
                <SelectTrigger id="beatgen-key" size="sm" className="w-20 text-xs" aria-label="Grundton"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KEYS.map((k) => <SelectItem key={k} value={k} className="text-xs">{keyName(k)}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={scale} onValueChange={(v) => setScale(v as ScaleId)}>
                <SelectTrigger size="sm" className="w-36 text-xs" aria-label="Skala"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SCALES.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </Field>
          <Field label="Tempo" hint={`typisch ${info.bpmRange[0]}–${info.bpmRange[1]}`}>
            <TempoControl size="sm" min={20} max={400} value={bpm} onValueChange={(v) => setBpm(v)} className="gap-1">
              <TempoControlInput className="w-10 text-xs" />
              <TempoControlTap className="px-2 text-xs">Tap</TempoControlTap>
            </TempoControl>
          </Field>
          <Field label="Takte" htmlFor="beatgen-bars">
            <Select value={String(bars)} onValueChange={(v) => setBars(Number(v))}>
              <SelectTrigger id="beatgen-bars" size="sm" className="w-20 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {BAR_OPTIONS.map((n) => <SelectItem key={n} value={String(n)} className="font-mono text-xs">{n}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </section>

        <Collapsible open={advanced} onOpenChange={setAdvanced} className="rounded-md border">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="w-full justify-start rounded-md text-xs font-medium">
              <ChevronRightIcon className={`transition-transform ${advanced ? 'rotate-90' : ''}`} />
              Erweitert
              <span className="ml-auto font-normal text-muted-foreground">Komplexität, Abschnitte, Seed, Teile</span>
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="grid gap-x-6 gap-y-4 border-t p-3 @xl/beatgen:grid-cols-2">
            <div className="space-y-4">
              <Field label="Komplexität" hint={Math.round(complexity * 100)}>
                <Slider
                  min={0} max={1} step={0.05} value={[complexity]} onValueChange={([v]) => setComplexity(v)}
                  aria-label="Komplexität" className="h-5"
                />
                <span className="text-muted-foreground">Mehr Ghost Notes, Rolls, Fills und eine dichtere Melodie.</span>
              </Field>
              <div className="flex items-start gap-2">
                <Switch id="beatgen-sections" checked={sections} onCheckedChange={setSections} className="mt-0.5" />
                <Label htmlFor="beatgen-sections" className="flex-col items-start gap-1 text-xs font-normal">
                  Abschnitte
                  <span className="text-muted-foreground">Intro, Build, Drop, Break und Outro als eigene Patterns.</span>
                </Label>
              </div>
              <Field label="Seed" htmlFor="beatgen-seed">
                <div className="flex gap-1">
                  <Input
                    id="beatgen-seed" type="number" min={0} autoComplete="off" spellCheck={false}
                    className="h-7 w-32 font-mono text-xs tabular-nums md:text-xs" value={seed}
                    onChange={(e) => { setSeed(Math.max(0, Math.floor(Number(e.target.value) || 0))); setPartSeeds({}); }}
                  />
                  <Hint tip="Alles neu würfeln">
                    <Button variant="outline" size="sm" className="text-xs" onClick={rollAll}>
                      <DicesIcon />Alles neu
                    </Button>
                  </Hint>
                </div>
                <span className="text-muted-foreground">Gleicher Seed, gleicher Beat.</span>
              </Field>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs text-muted-foreground">Teile</div>
              {PARTS.map(({ role, label }) => (
                <div key={role} className="flex h-7 items-center gap-2">
                  <Switch id={`beatgen-part-${role}`} checked={parts[role]} onCheckedChange={(v) => setParts((p) => ({ ...p, [role]: v }))} />
                  <Label htmlFor={`beatgen-part-${role}`} className="text-xs font-normal">{label}</Label>
                  <span className="ml-auto">
                    <Hint tip={parts[role] ? `Nur ${label} neu würfeln` : `${label} ist ausgeschaltet`} disabled={!parts[role]}>
                      <Button variant="ghost" size="icon-sm" aria-label={`Nur ${label} neu würfeln`} disabled={!parts[role]} onClick={() => rollPart(role)}>
                        <DicesIcon />
                      </Button>
                    </Hint>
                  </span>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>

        <section className="space-y-2" aria-label="Vorschau">
          {manifestError && (
            <Alert variant="destructive">
              <AlertTitle className="text-xs">Instrumente nicht geladen</AlertTitle>
              <AlertDescription className="text-xs">{manifestError}</AlertDescription>
            </Alert>
          )}
          {!manifest && !manifestError && (
            <div className="flex items-center gap-2 py-4 text-muted-foreground"><Spinner className="size-3.5" />Lade Instrumente …</div>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertTitle className="text-xs">Kein Beat möglich</AlertTitle>
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}
          {plan && <PlanPreview plan={plan} />}
        </section>
      </div>

      <div className="sticky bottom-0 flex shrink-0 flex-wrap items-center gap-1.5 border-t bg-popover pt-3">
        <Hint tip={noPlanReason ?? (previewing ? 'Vorschau stoppen und wieder aus dem Projekt nehmen' : 'Beat einsetzen und im Pattern-Modus abspielen. Stoppen nimmt ihn wieder heraus.')} disabled={!plan && !previewing}>
          <Button variant="outline" size="sm" className="text-xs" disabled={!plan && !previewing} onClick={togglePreview}>
            {previewing ? <SquareIcon /> : <PlayIcon />}
            {previewing ? 'Stoppen' : 'Vorhören'}
          </Button>
        </Hint>
        <Hint tip={placed ? 'Die KI überarbeitet den eben generierten Beat im Projekt' : 'Erst vorhören oder einsetzen, dann kann die KI den Beat verfeinern.'} disabled={!placed}>
          <Button variant="outline" size="sm" className="text-xs" disabled={!placed} onClick={refine}>
            <SparklesIcon />Mit KI verfeinern
          </Button>
        </Hint>
        {previewing && <Badge variant="secondary" className="text-2xs">Vorschau läuft</Badge>}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Hint
            tip={noPlanReason ?? (sections ? 'Abschnitte nach dem letzten Clip in die Playlist legen' : 'Dafür unter Erweitert die Abschnitte einschalten.')}
            disabled={!plan || !sections}
          >
            <Button variant="outline" size="sm" className="text-xs" disabled={!plan || !sections} onClick={() => apply('song')}>
              Song arrangieren
            </Button>
          </Hint>
          <Hint tip={noPlanReason ?? (previewing ? 'Den vorgehörten Beat im Projekt behalten' : 'Channels und neue Patterns anlegen')} disabled={!plan}>
            <Button size="sm" className="text-xs" disabled={!plan} onClick={() => apply('pattern')}>
              Einsetzen
            </Button>
          </Hint>
        </div>
      </div>
    </div>
  );
}

function PlanPreview({ plan }: { plan: BeatPlan }) {
  const sections = SECTION_ORDER.filter((s) => plan.patterns.some((p) => p.section === s));
  const [tab, setTab] = useState<SectionId>('drop');
  const pattern: PlanPattern = plan.patterns.find((p) => p.section === tab) ?? plan.patterns.find((p) => p.section === 'drop') ?? plan.patterns[0];
  const drums = plan.channels.filter((c) => c.role === 'drums');
  const pitched = plan.channels.filter((c) => c.role !== 'drums');

  return (
    <div className="space-y-2 rounded-md border bg-card p-2.5">
      <p className="leading-relaxed">{plan.summary}</p>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-muted-foreground">Akkorde</span>
        {plan.chords.map((c, i) => <Badge key={i} variant="outline" className="font-mono text-2xs text-primary">{c}</Badge>)}
      </div>
      {sections.length > 1 && (
        <Tabs value={pattern.section} onValueChange={(v) => setTab(v as SectionId)}>
          <TabsList className="h-7 w-full">
            {sections.map((s) => (
              <TabsTrigger key={s} value={s} className="text-xs">
                {plan.patterns.find((p) => p.section === s)!.name.replace(`${GENRE_PROFILES[plan.genre].name} `, '')}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      <div className="space-y-px">
        {drums.map((ch) => {
          const d = pattern.data[ch.key];
          const rolls = new Set((d?.notes ?? []).map((n) => Math.floor(n.start / TICKS_PER_STEP)));
          return (
            <div key={ch.key} className="flex items-center gap-1.5">
              <span className="w-20 shrink-0 truncate text-muted-foreground" title={`${ch.name}: ${ch.instrumentId}${ch.pad ? ` (${ch.pad})` : ''}`}>{ch.name}</span>
              <div className="grid flex-1 gap-px" style={{ gridTemplateColumns: `repeat(${pattern.stepCount}, minmax(0, 1fr))` }}>
                {Array.from({ length: pattern.stepCount }, (_, i) => {
                  const s = d?.steps?.[i];
                  const v = s && typeof s === 'object' ? s.velocity ?? 0.8 : s ? 0.8 : 0;
                  const pitchedHit = !d?.steps && d?.notes?.some((n) => Math.floor(n.start / TICKS_PER_STEP) === i);
                  const on = v > 0 || pitchedHit;
                  return (
                    <div
                      key={i}
                      className={`h-3 rounded-[2px] ${on ? '' : rolls.has(i) ? 'bg-success/60' : Math.floor(i / 4) % 2 ? 'bg-muted' : 'bg-border/60'}`}
                      style={on ? { background: ch.color ?? 'var(--primary)', opacity: 0.35 + 0.65 * (pitchedHit ? 0.9 : v) } : undefined}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
        {pitched.map((ch) => <NoteStrip key={ch.key} name={ch.name} title={ch.instrumentId} color={ch.color} pattern={pattern} channelKey={ch.key} />)}
      </div>
    </div>
  );
}

function NoteStrip({ name, title, color, pattern, channelKey }: { name: string; title: string; color?: string; pattern: PlanPattern; channelKey: string }) {
  const notes = pattern.data[channelKey]?.notes ?? [];
  const total = pattern.stepCount * TICKS_PER_STEP;
  const lo = notes.length ? Math.min(...notes.map((n) => n.midi)) : 60;
  const hi = notes.length ? Math.max(...notes.map((n) => n.midi)) : 60;
  const rows = Math.max(1, hi - lo + 1);
  return (
    <div className="flex items-center gap-1.5 pt-1">
      <span className="w-20 shrink-0 truncate text-muted-foreground" title={title}>{name}</span>
      <svg className="h-10 flex-1 rounded bg-field" viewBox={`0 0 ${total} ${rows}`} preserveAspectRatio="none">
        {Array.from({ length: pattern.stepCount / 16 }, (_, b) => (
          <line key={b} x1={b * 16 * TICKS_PER_STEP} x2={b * 16 * TICKS_PER_STEP} y1={0} y2={rows} stroke="var(--border)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        ))}
        {notes.map((n, i) => (
          <rect key={i} x={n.start} y={hi - n.midi} width={Math.max(6, n.length - 2)} height={1} fill={color ?? 'var(--success)'} opacity={0.4 + 0.6 * (n.velocity ?? 0.8)} />
        ))}
      </svg>
    </div>
  );
}
