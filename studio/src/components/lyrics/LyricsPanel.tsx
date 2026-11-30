'use client';

import {
  CheckIcon, CopyIcon, FileTextIcon, ListMusicIcon, MicIcon, PencilIcon, PlayIcon, PlusIcon, SparklesIcon, SquareIcon, Trash2Icon,
  Volume2Icon, VolumeXIcon, WandSparklesIcon,
} from 'lucide-react';
import { nanoid } from 'nanoid';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { askAi } from '@/lib/ai/ask';
import { getEngine } from '@/lib/audio/engine';
import { MELODY_NAME, previewMelody, setMelodyGuide, stopMelodyPreview, syncMelodyTrack, useMelodyGuide, useMelodyPreview } from '@/lib/audio/melody';
import { useTransport } from '@/lib/audio/Transport';
import { ticksPerBar } from '@/lib/model/time';
import { countSyllables, formatLyrics, hasMelody, type LyricLine, type LyricSection, type MelodyNote, type SongLyrics } from '@/lib/music/lyrics';
import { noteName } from '@/lib/music/theory';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';
import { quickVocals } from '../recording/vocalCommand';
import { isLineBusy, isSectionBusy, rewriteLine, rewriteSection, RewriteIconButton, RewritePopover, RewriteSongDialog, useLyricsBusy } from './LyricsRewrite';

type ViewMode = 'prompter' | 'edit';
type TextSize = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<TextSize, { active: string; idle: string }> = {
  sm: { active: 'text-base sm:text-lg font-semibold', idle: 'text-sm' },
  md: { active: 'text-xl sm:text-2xl font-semibold', idle: 'text-base' },
  lg: { active: 'text-2xl sm:text-3xl font-bold', idle: 'text-lg' },
};

interface FlatLine {
  sectionId: string;
  sectionName: string;
  line: LyricLine;
  startBar: number;
  endBar: number;
}

/** Resolves bar ranges for every line so the teleprompter can track playback smoothly. */
function resolveLineTimings(lyrics: SongLyrics): FlatLine[] {
  const out: FlatLine[] = [];
  let cursor = 1;
  for (const sec of lyrics.sections) {
    if (sec.startBar && sec.startBar > 0) cursor = sec.startBar;
    for (const ln of sec.lines) {
      const startBar = ln.bar && ln.bar > 0 ? ln.bar : cursor;
      const dur = ln.bars && ln.bars > 0 ? ln.bars : 2;
      const endBar = startBar + dur;
      out.push({ sectionId: sec.id, sectionName: sec.name, line: ln, startBar, endBar });
      cursor = endBar;
    }
  }
  return out;
}

export default function LyricsPanel() {
  const lyrics = useStudio((s) => s.project.lyrics ?? null);
  const projectName = useStudio((s) => s.project.name);
  const timeSig = useStudio((s) => s.project.timeSig);
  const bpm = useStudio((s) => s.project.bpm);
  const setLyrics = useStudio((s) => s.setLyrics);

  const [mode, setMode] = useState<ViewMode>('prompter');
  const [size, setSize] = useState<TextSize>('md');
  const [preRoll, setPreRoll] = useState(true);
  const [copied, setCopied] = useState(false);
  const [rewriteOpen, setRewriteOpen] = useState(false);
  const busy = useLyricsBusy();
  const anyBusy = busy.all || busy.sections.length > 0 || busy.lines.length > 0;

  if (!lyrics || !lyrics.sections.length) {
    return <EmptyLyrics projectName={projectName} onCreateEmpty={() => {
      setLyrics({
        title: projectName || 'Mein Song',
        language: 'de',
        style: 'Gesang',
        sections: [
          {
            id: `sec_${nanoid(6)}`,
            name: 'Strophe 1',
            startBar: 1,
            bars: 8,
            delivery: 'Ruhig, nah am Mikro',
            lines: [
              { id: `ln_${nanoid(6)}`, bar: 1, bars: 2, text: '' },
              { id: `ln_${nanoid(6)}`, bar: 3, bars: 2, text: '' },
            ],
          },
        ],
      });
      setMode('edit');
    }} />;
  }

  const copyPlain = () => {
    void navigator.clipboard?.writeText(formatLyrics(lyrics)).then(() => {
      setCopied(true);
      toast.success('Songtext in die Zwischenablage kopiert');
      setTimeout(() => setCopied(false), 1500);
    }, () => {});
  };

  const askReview = () => {
    askAi('Mach einen Feinschliff am Songtext: Prüfe ihn zuerst mit review_lyrics und lies ihn mit get_lyrics. Behebe alle Muss-Punkte, beantworte die inhaltliche Checkliste und überarbeite jede schwache Stelle (Prosodie, Silben, Hook, Bilder, Reime, Melodie). Schreib jeden betroffenen Teil mit write_lyrics (mode "update_section") komplett neu, mit Melodie je Silbe und melody_track true, und prüf danach erneut mit review_lyrics. Nenn mir am Ende kurz, was du geändert hast.', { kind: 'project' });
  };

  return (
    <div data-editor="lyrics" className="flex h-full min-h-0 flex-col bg-background text-xs">
      {/* Top toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-card/60 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileTextIcon className="size-4 shrink-0 text-primary" />
          <span className="truncate text-sm font-semibold">{lyrics.title || 'Ohne Titel'}</span>
          <Badge variant="outline" className="text-2xs uppercase">{lyrics.language}</Badge>
          <Badge variant="secondary" className="text-2xs">{lyrics.style}</Badge>
          <span className="hidden font-mono text-2xs text-muted-foreground tabular-nums sm:inline">{bpm} BPM · {timeSig.num}/{timeSig.den}</span>
          {anyBusy && (
            <span className="flex items-center gap-1 text-2xs text-primary" role="status">
              <Spinner className="size-3" />KI schreibt
            </span>
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={mode} onValueChange={(v) => { if (v) setMode(v as ViewMode); }}>
            <ToggleGroupItem value="prompter" className="h-7 gap-1 px-2.5 text-xs">
              <MicIcon className="size-3.5" />Einsingen
            </ToggleGroupItem>
            <ToggleGroupItem value="edit" className="h-7 gap-1 px-2.5 text-xs">
              <PencilIcon className="size-3.5" />Bearbeiten
            </ToggleGroupItem>
          </ToggleGroup>

          {mode === 'prompter' && (
            <>
              <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={size} onValueChange={(v) => { if (v) setSize(v as TextSize); }}>
                <ToggleGroupItem value="sm" className="h-7 px-2 text-2xs">S</ToggleGroupItem>
                <ToggleGroupItem value="md" className="h-7 px-2 text-2xs">M</ToggleGroupItem>
                <ToggleGroupItem value="lg" className="h-7 px-2 text-2xs">L</ToggleGroupItem>
              </ToggleGroup>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="sm" variant={preRoll ? 'secondary' : 'outline'} className="h-7 text-xs" onClick={() => setPreRoll((x) => !x)}>
                    1T Anlauf
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Klick auf eine Zeile springt 1 Takt davor, damit du entspannt einsetzen kannst</TooltipContent>
              </Tooltip>
            </>
          )}

          {hasMelody(lyrics) && <MelodyTrackControls />}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => quickVocals()}>
                <MicIcon className="size-3.5 text-destructive" />Aufnahme-Setup
              </Button>
            </TooltipTrigger>
            <TooltipContent>Gesangsspur + Autotune + Aufnahme vorbereiten</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" disabled={busy.all} onClick={() => setRewriteOpen(true)}>
                <WandSparklesIcon className="size-3.5 text-primary" />Neu schreiben
              </Button>
            </TooltipTrigger>
            <TooltipContent>Den ganzen Songtext neu schreiben lassen, mit deinen Vorgaben zu Thema, Stimmung und Stil</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={askReview}>
                <SparklesIcon className="size-3.5 text-primary" />KI-Feinschliff
              </Button>
            </TooltipTrigger>
            <TooltipContent>Die KI prüft den Text gegen eine Checkliste für gute Songtexte und überarbeitet schwache Stellen</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="icon-sm" variant="ghost" className="size-7" aria-label="Text kopieren" onClick={copyPlain}>
                {copied ? <CheckIcon className="size-3.5 text-success" /> : <CopyIcon className="size-3.5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>Als Text kopieren</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <RewriteSongDialog lyrics={lyrics} open={rewriteOpen} onOpenChange={setRewriteOpen} />

      {mode === 'prompter' ? (
        <TeleprompterView lyrics={lyrics} size={size} preRoll={preRoll} />
      ) : (
        <EditorView lyrics={lyrics} onChange={setLyrics} />
      )}
    </div>
  );
}

function TeleprompterView({ lyrics, size, preRoll }: { lyrics: SongLyrics; size: TextSize; preRoll: boolean }) {
  const playing = useTransport((s) => s.playing);
  const transportMode = useTransport((s) => s.mode);
  const timeSig = useStudio((s) => s.project.timeSig);
  const barTicks = ticksPerBar(timeSig);
  // In quarter bars, so the whole line list re-renders a few times per bar instead of every frame;
  // only the active line's playhead follows every frame (LiveMelodyLane, LiveProgress).
  const currentBar = useTransport((s) => Math.floor((s.position / barTicks) * 4) / 4) + 1;

  const flat = useMemo(() => resolveLineTimings(lyrics), [lyrics]);
  const flatById = useMemo(() => new Map(flat.map((f) => [f.line.id, f])), [flat]);

  const active = useMemo(
    () => flat.find((f) => currentBar >= f.startBar && currentBar < f.endBar) ?? null,
    [flat, currentBar],
  );
  const upcoming = useMemo(
    () => (active ? null : flat.find((f) => f.startBar > currentBar) ?? null),
    [flat, active, currentBar],
  );

  const busy = useLyricsBusy();
  const activeRef = useRef<HTMLDivElement | null>(null);
  const activeId = active?.line.id ?? null;

  useEffect(() => {
    if (playing && activeId && activeRef.current) {
      activeRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [playing, activeId]);

  const jumpToBar = (bar: number, autoPlay = false) => {
    const targetBar = preRoll ? Math.max(1, bar - 1) : Math.max(1, bar);
    const t = getEngine().transport;
    if (t.state.mode !== 'song') t.setMode('song');
    t.seek((targetBar - 1) * barTicks);
    if (autoPlay && !t.state.playing) void t.play();
  };

  const togglePlay = () => {
    const t = getEngine().transport;
    if (t.state.playing) t.stop();
    else {
      if (t.state.mode !== 'song') t.setMode('song');
      void t.play();
    }
  };

  const barsUntilNext = upcoming ? Math.ceil(upcoming.startBar - currentBar) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Live status bar */}
      <div className="flex shrink-0 items-center gap-3 border-b bg-muted/30 px-4 py-1.5 text-xs">
        <Button size="xs" variant={playing ? 'destructive' : 'default'} className="gap-1" onClick={togglePlay}>
          {playing ? <SquareIcon className="size-3" /> : <PlayIcon className="size-3" />}
          {playing ? 'Stopp' : 'Im Song-Modus abspielen'}
        </Button>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          Takt <strong className="text-foreground">{Math.floor(currentBar)}</strong>
        </span>
        {transportMode !== 'song' && (
          <span className="text-2xs text-muted-foreground">(Tipp: Für Takt-Sync im Song-Modus abspielen)</span>
        )}
        {barsUntilNext !== null && upcoming && (
          <span className="ml-auto flex items-center gap-1.5 text-xs text-primary">
            <span className="size-1.5 animate-pulse rounded-full bg-primary" />
            Einsatz in {barsUntilNext} {barsUntilNext === 1 ? 'Takt' : 'Takten'}: „{upcoming.line.text.slice(0, 36)}{upcoming.line.text.length > 36 ? '…' : ''}“
          </span>
        )}
        {active && (
          <span className="ml-auto text-xs font-medium text-primary">
            Aktiv: {active.sectionName} (Takt {active.startBar})
          </span>
        )}
      </div>

      {/* Scrollable teleprompter body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-3xl space-y-7 pb-24">
          {lyrics.theme && (
            <p className="text-center text-xs italic text-muted-foreground">{lyrics.theme}</p>
          )}
          {lyrics.sections.map((sec) => {
            const secBusy = isSectionBusy(busy, sec.name);
            return (
            <section key={sec.id} className="space-y-2.5" aria-busy={secBusy}>
              <div className="group flex flex-wrap items-center gap-2 border-b pb-1">
                <button
                  type="button"
                  onClick={() => sec.startBar && jumpToBar(sec.startBar, false)}
                  className="text-xs font-semibold tracking-wider text-primary uppercase hover:underline"
                >
                  {sec.name}
                </button>
                {sec.startBar && (
                  <span className="font-mono text-2xs text-muted-foreground tabular-nums">
                    Takt {sec.startBar}{sec.bars ? `–${sec.startBar + sec.bars - 1}` : ''}
                  </span>
                )}
                {sec.delivery && (
                  <span className="text-xs text-muted-foreground">· {sec.delivery}</span>
                )}
                <span className="ml-auto flex items-center gap-1">
                  {secBusy ? (
                    <span className="flex items-center gap-1 text-2xs text-primary"><Spinner className="size-3" />wird neu geschrieben</span>
                  ) : (
                    <RewritePopover title={`Teil „${sec.name}“ neu schreiben`} placeholder="Was soll anders sein? (optional)" onSubmit={(hint) => rewriteSection(lyrics, sec, hint)}>
                      <RewriteIconButton label="Teil neu schreiben" busy={false} />
                    </RewritePopover>
                  )}
                </span>
              </div>

              <div className={cn('space-y-2 transition-opacity', secBusy && 'opacity-60')}>
                {sec.lines.map((ln, li) => {
                  const lnBusy = !secBusy && isLineBusy(busy, sec.name, li + 1);
                  const info = flatById.get(ln.id);
                  const isActive = activeId === ln.id;
                  const isPast = info ? currentBar >= info.endBar : false;
                  const syl = countSyllables(ln.text, lyrics.language);

                  return (
                    <div
                      key={ln.id}
                      ref={isActive ? activeRef : undefined}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' && info) jumpToBar(info.startBar, false); }}
                      onClick={() => info && jumpToBar(info.startBar, false)}
                      onDoubleClick={() => info && jumpToBar(info.startBar, true)}
                      aria-busy={lnBusy}
                      className={cn(
                        'group relative block w-full cursor-pointer rounded-lg border px-4 py-2.5 text-left transition-all',
                        lnBusy && 'border-dashed border-primary/60 opacity-70',
                        isActive
                          ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary/40'
                          : isPast && playing
                            ? 'border-transparent bg-transparent opacity-45 hover:bg-muted/40 hover:opacity-80'
                            : 'border-transparent bg-card/40 hover:border-border hover:bg-card',
                      )}
                    >
                      {(ln.chords || ln.cue || info) && (
                        <div className="mb-1 flex flex-wrap items-center gap-2 text-2xs">
                          {info && (
                            <span className="font-mono text-muted-foreground tabular-nums">T.{info.startBar}</span>
                          )}
                          {ln.chords && (
                            <span className="font-mono font-medium text-primary">{ln.chords}</span>
                          )}
                          {ln.cue && (
                            <Badge variant="outline" className="h-4 px-1.5 text-2xs font-normal text-muted-foreground">{ln.cue}</Badge>
                          )}
                          <span className="ml-auto font-mono text-2xs text-muted-foreground/70 tabular-nums">{syl} S.</span>
                          {lnBusy ? (
                            <Spinner className="size-3 text-primary" aria-label="Zeile wird neu geschrieben" />
                          ) : !secBusy && (
                            <RewritePopover title="Zeile neu schreiben" placeholder="Was soll anders sein? (optional)" onSubmit={(hint) => rewriteLine(lyrics, sec, li + 1, hint)}>
                              <RewriteIconButton label="Zeile neu schreiben" busy={false} className="-my-1 size-5" />
                            </RewritePopover>
                          )}
                        </div>
                      )}
                      <div className={cn('leading-snug tracking-tight transition-all', isActive ? SIZE_CLASSES[size].active : SIZE_CLASSES[size].idle)}>
                        {ln.text || <span className="italic text-muted-foreground">(Instrumental / Pause)</span>}
                      </div>
                      {ln.melody?.length && info ? (
                        isActive ? (
                          <LiveMelodyLane
                            lineId={ln.id} melody={ln.melody} startBar={info.startBar} endBar={info.endBar}
                            beatsPerBar={timeSig.num} barTicks={barTicks}
                          />
                        ) : (
                          <MelodyLane
                            lineId={ln.id}
                            melody={ln.melody}
                            totalBeats={(info.endBar - info.startBar) * timeSig.num}
                            beatsPerBar={timeSig.num}
                            songBeat={null}
                          />
                        )
                      ) : isActive && info && <LiveProgress startBar={info.startBar} endBar={info.endBar} barTicks={barTicks} />}
                    </div>
                  );
                })}
              </div>
            </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function EditorView({ lyrics, onChange }: { lyrics: SongLyrics; onChange: (next: SongLyrics) => void }) {
  const busy = useLyricsBusy();
  const updateMeta = (patch: Partial<SongLyrics>) => onChange({ ...lyrics, ...patch });

  const updateSection = (secId: string, fn: (s: LyricSection) => LyricSection) => {
    onChange({ ...lyrics, sections: lyrics.sections.map((s) => (s.id === secId ? fn(s) : s)) });
  };

  const removeSection = (secId: string) => {
    onChange({ ...lyrics, sections: lyrics.sections.filter((s) => s.id !== secId) });
  };

  const addSection = () => {
    const last = lyrics.sections.at(-1);
    const nextStart = last?.startBar && last.bars ? last.startBar + last.bars : undefined;
    onChange({
      ...lyrics,
      sections: [
        ...lyrics.sections,
        {
          id: `sec_${nanoid(6)}`,
          name: `Teil ${lyrics.sections.length + 1}`,
          ...(nextStart ? { startBar: nextStart, bars: 8 } : {}),
          lines: [{ id: `ln_${nanoid(6)}`, ...(nextStart ? { bar: nextStart, bars: 2 } : {}), text: '' }],
        },
      ],
    });
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mx-auto max-w-4xl space-y-4 pb-16">
        {/* Metadata row */}
        <div className="grid grid-cols-2 gap-2 rounded-lg border bg-card p-3 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-2xs text-muted-foreground">Titel</label>
            <Input className="h-7 text-xs" value={lyrics.title} onChange={(e) => updateMeta({ title: e.target.value })} />
          </div>
          <div className="space-y-1">
            <label className="text-2xs text-muted-foreground">Sprache</label>
            <Input className="h-7 text-xs" value={lyrics.language} onChange={(e) => updateMeta({ language: e.target.value })} placeholder="de / en" />
          </div>
          <div className="space-y-1">
            <label className="text-2xs text-muted-foreground">Stil</label>
            <Input className="h-7 text-xs" value={lyrics.style} onChange={(e) => updateMeta({ style: e.target.value })} placeholder="Gesang / Rap" />
          </div>
          <div className="space-y-1 sm:col-span-4">
            <label className="text-2xs text-muted-foreground">Thema / Story</label>
            <Input className="h-7 text-xs" value={lyrics.theme ?? ''} onChange={(e) => updateMeta({ theme: e.target.value || undefined })} placeholder="Worum geht es in dem Song?" />
          </div>
        </div>

        {/* Sections */}
        {lyrics.sections.map((sec) => {
          const secBusy = isSectionBusy(busy, sec.name);
          return (
          <div key={sec.id} className={cn('space-y-2 rounded-lg border bg-card p-3', secBusy && 'border-dashed border-primary/60')} aria-busy={secBusy}>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="h-7 w-40 text-xs font-semibold"
                value={sec.name}
                onChange={(e) => updateSection(sec.id, (s) => ({ ...s, name: e.target.value }))}
              />
              <Input
                className="h-7 w-20 font-mono text-xs"
                type="number"
                min={1}
                placeholder="Takt"
                value={sec.startBar ?? ''}
                onChange={(e) => updateSection(sec.id, (s) => ({ ...s, startBar: Number(e.target.value) || undefined }))}
              />
              <Input
                className="h-7 w-20 font-mono text-xs"
                type="number"
                min={1}
                placeholder="Takte"
                value={sec.bars ?? ''}
                onChange={(e) => updateSection(sec.id, (s) => ({ ...s, bars: Number(e.target.value) || undefined }))}
              />
              <Input
                className="h-7 min-w-40 flex-1 text-xs"
                placeholder="Gesangs-Regie (z. B. ruhig, nah am Mikro)"
                value={sec.delivery ?? ''}
                onChange={(e) => updateSection(sec.id, (s) => ({ ...s, delivery: e.target.value || undefined }))}
              />
              <RewritePopover title={`Teil „${sec.name}“ neu schreiben`} placeholder="Was soll anders sein? (optional)" onSubmit={(hint) => rewriteSection(lyrics, sec, hint)}>
                <Button size="xs" variant="outline" className="gap-1" disabled={secBusy}>
                  {secBusy ? <Spinner className="size-3" /> : <WandSparklesIcon className="size-3 text-primary" />}
                  {secBusy ? 'Wird neu geschrieben' : 'Teil neu schreiben'}
                </Button>
              </RewritePopover>
              <Button size="icon-xs" variant="ghost" aria-label="Teil löschen" onClick={() => removeSection(sec.id)}>
                <Trash2Icon className="size-3.5 text-muted-foreground" />
              </Button>
            </div>

            <div className="space-y-1.5">
              {sec.lines.map((ln, li) => {
                const syl = countSyllables(ln.text, lyrics.language);
                const lnBusy = !secBusy && isLineBusy(busy, sec.name, li + 1);
                return (
                  <div key={ln.id} className={cn('flex flex-wrap items-center gap-1.5', lnBusy && 'opacity-60')} aria-busy={lnBusy}>
                    <Input
                      className="h-7 w-14 font-mono text-2xs"
                      type="number"
                      min={1}
                      placeholder="T."
                      title="Starttakt"
                      value={ln.bar ?? ''}
                      onChange={(e) => updateSection(sec.id, (s) => ({ ...s, lines: s.lines.map((x) => (x.id === ln.id ? { ...x, bar: Number(e.target.value) || undefined } : x)) }))}
                    />
                    <Input
                      className="h-7 min-w-52 flex-1 text-xs"
                      placeholder="Textzeile …"
                      value={ln.text}
                      onChange={(e) => updateSection(sec.id, (s) => ({ ...s, lines: s.lines.map((x) => (x.id === ln.id ? { ...x, text: e.target.value } : x)) }))}
                    />
                    <Input
                      className="h-7 w-28 font-mono text-2xs"
                      placeholder="Akkorde"
                      value={ln.chords ?? ''}
                      onChange={(e) => updateSection(sec.id, (s) => ({ ...s, lines: s.lines.map((x) => (x.id === ln.id ? { ...x, chords: e.target.value || undefined } : x)) }))}
                    />
                    <Input
                      className="h-7 w-32 text-2xs"
                      placeholder="Regie / Cue"
                      value={ln.cue ?? ''}
                      onChange={(e) => updateSection(sec.id, (s) => ({ ...s, lines: s.lines.map((x) => (x.id === ln.id ? { ...x, cue: e.target.value || undefined } : x)) }))}
                    />
                    <Badge variant="outline" className="h-6 w-11 justify-center font-mono text-2xs tabular-nums" title="Geschätzte Silbenzahl">
                      {syl} S.
                    </Badge>
                    {lnBusy ? (
                      <span className="grid size-6 place-items-center"><Spinner className="size-3 text-primary" aria-label="Zeile wird neu geschrieben" /></span>
                    ) : (
                      <RewritePopover title="Zeile neu schreiben" placeholder="Was soll anders sein? (optional)" onSubmit={(hint) => rewriteLine(lyrics, sec, li + 1, hint)}>
                        <RewriteIconButton label="Zeile neu schreiben" busy={secBusy} className="opacity-100" />
                      </RewritePopover>
                    )}
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Zeile löschen"
                      onClick={() => updateSection(sec.id, (s) => ({ ...s, lines: s.lines.filter((x) => x.id !== ln.id) }))}
                    >
                      <Trash2Icon className="size-3 text-muted-foreground" />
                    </Button>
                  </div>
                );
              })}
            </div>

            <Button
              size="xs"
              variant="ghost"
              className="gap-1 text-muted-foreground"
              onClick={() => updateSection(sec.id, (s) => {
                const prev = s.lines.at(-1);
                const nextBar = prev?.bar ? prev.bar + (prev.bars ?? 2) : s.startBar;
                return { ...s, lines: [...s.lines, { id: `ln_${nanoid(6)}`, ...(nextBar ? { bar: nextBar, bars: 2 } : {}), text: '' }] };
              })}
            >
              <PlusIcon className="size-3" />Zeile hinzufügen
            </Button>
          </div>
          );
        })}

        <Button size="sm" variant="outline" className="gap-1.5" onClick={addSection}>
          <PlusIcon className="size-3.5" />Neuen Teil hinzufügen
        </Button>
      </div>
    </div>
  );
}

function EmptyLyrics({ projectName, onCreateEmpty }: { projectName: string; onCreateEmpty: () => void }) {
  const [topic, setTopic] = useState('');

  const writeWithAi = (lang: 'de' | 'en', style: 'Gesang' | 'Rap') => {
    const topicPart = topic.trim() ? ` Thema / Bildwelt: "${topic.trim()}".` : '';
    const langLabel = lang === 'de' ? 'auf Deutsch' : 'auf Englisch';
    askAi(
      `Schreib mir einen starken, singbaren ${style}-Songtext ${langLabel} passend zum aktuellen Projekt („${projectName}“).${topicPart} Lies zuerst mit get_project Tempo, Tonart, Akkorde und Arrangement-Takte, schreibe den Text nach den Lyric-Craft-Regeln (saubere Prosodie, passende Silbenzahl, offene Vokale im Chorus, konkrete Bilder statt Klischees) und speichere ihn mit write_lyrics (inkl. Taktnummern, Akkord-Hinweisen, Delivery-Cues, Gesangsmelodie je Silbe mit Ton und Länge, open_panel true, melody_track true). Prüf ihn danach mit review_lyrics und überarbeite schwache Teile mit update_section, bevor du fertig meldest. Richte danach bei Bedarf auch die Gesangsspur mit setup_vocals ein, damit ich direkt einsingen kann.`,
      { kind: 'project' },
    );
  };

  return (
    <div data-editor="lyrics" className="grid h-full place-items-center overflow-auto p-6">
      <div className="w-[min(520px,100%)] space-y-4 rounded-xl border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
          <FileTextIcon className="size-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-semibold">Songtext & Teleprompter</h3>
          <p className="text-xs text-muted-foreground">
            Lass die KI einen singbaren Text passend zu Tempo, Tonart und Arrangement schreiben – mit Takt-Synchronisation, Akkorden und Gesangs-Hinweisen zum direkten Einsingen.
          </p>
        </div>

        <Input
          className="h-8 text-xs"
          placeholder="Optional: Thema, Stimmung oder erste Zeile (z. B. Nachtzug nach Hause, kein Kitsch)"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button size="sm" className="gap-1.5 text-xs" onClick={() => writeWithAi('de', 'Gesang')}>
            <SparklesIcon className="size-3.5" />Gesang (DE)
          </Button>
          <Button size="sm" variant="secondary" className="gap-1.5 text-xs" onClick={() => writeWithAi('en', 'Gesang')}>
            <WandSparklesIcon className="size-3.5" />Gesang (EN)
          </Button>
          <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => writeWithAi('de', 'Rap')}>
            <MicIcon className="size-3.5" />Rap / Flow
          </Button>
        </div>

        <div className="pt-1">
          <Button size="xs" variant="ghost" className="text-xs text-muted-foreground" onClick={onCreateEmpty}>
            Oder selbst schreiben
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Adds or refreshes the "Gesangsmelodie" track and switches it on or off in the song (same state as the transport bar). */
function MelodyTrackControls() {
  const guide = useMelodyGuide();
  const sync = () => {
    const n = syncMelodyTrack();
    toast.success(`Spur „${MELODY_NAME}“ mit ${n} Noten im Song`);
  };
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={sync}>
            <ListMusicIcon className="size-3.5" />{guide.exists ? 'Melodie-Spur aktualisieren' : 'Melodie in den Song'}
          </Button>
        </TooltipTrigger>
        <TooltipContent>Legt die Gesangsmelodie als Spur „{MELODY_NAME}“ in die Playlist. Sie spielt im Song-Modus mit und lässt sich im Piano Roll bearbeiten.</TooltipContent>
      </Tooltip>
      {guide.exists && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon-sm"
              variant={guide.on ? 'secondary' : 'outline'}
              className="size-7"
              aria-label={guide.on ? 'Melodie stumm' : 'Melodie mitspielen'}
              aria-pressed={guide.on}
              onClick={() => setMelodyGuide(!guide.on)}
            >
              {guide.on ? <Volume2Icon className="size-3.5" /> : <VolumeXIcon className="size-3.5" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{guide.on ? 'Melodie spielt im Song mit. Klick schaltet sie stumm.' : 'Melodie spielt im Song nicht mit. Klick schaltet sie ein und wechselt auf Song.'}</TooltipContent>
        </Tooltip>
      )}
    </>
  );
}

const LANE_H = 64;
const BLOCK_H = 30;

/** Seconds since the preview of this line started, updated every frame while it plays. */
function usePreviewBeat(lineId: string): number | null {
  const preview = useMelodyPreview();
  const active = preview.lineId === lineId && preview.startTime > 0;
  const bpm = useStudio((s) => s.project.bpm);
  const den = useStudio((s) => s.project.timeSig.den);
  const [beat, setBeat] = useState<number | null>(null);
  useEffect(() => {
    if (!active) { setBeat(null); return; }
    const { ctx } = getEngine();
    const beatSec = (60 / bpm) * (4 / den);
    let raf = 0;
    const tick = () => { setBeat((ctx.currentTime - preview.startTime) / beatSec); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, preview.startTime, bpm, den]);
  return active ? beat : null;
}

function LiveMelodyLane({ startBar, endBar, beatsPerBar, barTicks, ...rest }: {
  lineId: string; melody: MelodyNote[]; startBar: number; endBar: number; beatsPerBar: number; barTicks: number;
}) {
  const beat = useTransport((s) => (s.position / barTicks + 1 - startBar) * beatsPerBar);
  return <MelodyLane {...rest} totalBeats={(endBar - startBar) * beatsPerBar} beatsPerBar={beatsPerBar} songBeat={beat} />;
}

function LiveProgress({ startBar, endBar, barTicks }: { startBar: number; endBar: number; barTicks: number }) {
  const progress = useTransport((s) => Math.max(0, Math.min(1, (s.position / barTicks + 1 - startBar) / Math.max(0.25, endBar - startBar))));
  return (
    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-primary/20">
      <div className="h-full bg-primary transition-[width] duration-75" style={{ width: `${Math.round(progress * 100)}%` }} />
    </div>
  );
}

/**
 * The sung melody of one line on a time bar: every syllable is a block at its start beat, as wide as
 * it lasts and as high as it is sung, with the note name. A playhead follows the song or the preview.
 */
function MelodyLane({ lineId, melody, totalBeats, beatsPerBar, songBeat }: {
  lineId: string; melody: MelodyNote[]; totalBeats: number; beatsPerBar: number; songBeat: number | null;
}) {
  const previewing = useMelodyPreview((s) => s.lineId === lineId);
  const previewBeat = usePreviewBeat(lineId);
  const beat = previewBeat ?? songBeat;
  const total = Math.max(totalBeats, ...melody.map((n) => n.beat + n.beats));
  const lo = Math.min(...melody.map((n) => n.midi));
  const hi = Math.max(...melody.map((n) => n.midi));
  const span = Math.max(1, hi - lo);
  const pct = (b: number) => `${(b / total) * 100}%`;

  return (
    <div className="mt-2 flex items-stretch gap-2" onClick={(e) => e.stopPropagation()}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon-sm"
            variant={previewing ? 'secondary' : 'outline'}
            className="size-7 shrink-0 self-center"
            aria-label={previewing ? 'Melodie stoppen' : 'Melodie vorspielen'}
            onClick={() => (previewing ? stopMelodyPreview() : void previewMelody(lineId, melody).catch((e) => toast.error(`Melodie: ${e instanceof Error ? e.message : String(e)}`)))}
          >
            {previewing ? <SquareIcon className="size-3" /> : <PlayIcon className="size-3" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{previewing ? 'Stoppen' : 'Melodie dieser Zeile vorspielen'}</TooltipContent>
      </Tooltip>
      <div className="relative min-w-0 flex-1 overflow-hidden rounded-md border bg-muted/30" style={{ height: LANE_H }}>
        {Array.from({ length: Math.ceil(total) + 1 }, (_, b) => (
          <div
            key={b}
            className={cn('absolute inset-y-0 w-px', b % beatsPerBar === 0 ? 'bg-border' : 'bg-border/40')}
            style={{ left: pct(b) }}
          />
        ))}
        {melody.map((n, i) => {
          const on = beat !== null && beat >= n.beat && beat < n.beat + n.beats;
          const top = ((hi - n.midi) / span) * (LANE_H - BLOCK_H - 4) + 2;
          return (
            <div
              key={i}
              title={`${n.text} · ${noteName(n.midi)} · Schlag ${Math.floor(n.beat % beatsPerBar) + 1}${n.beat >= beatsPerBar ? ` in Takt ${Math.floor(n.beat / beatsPerBar) + 1}` : ''} · ${n.beats} ${n.beats === 1 ? 'Schlag' : 'Schläge'}`}
              className={cn(
                'absolute flex flex-col justify-center overflow-hidden rounded border px-1 leading-none transition-colors',
                on ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/40 bg-primary/15 text-foreground',
              )}
              style={{ left: pct(n.beat), width: `calc(${pct(n.beats)} - 2px)`, top, height: BLOCK_H }}
            >
              <span className="truncate text-[11px] font-medium">{n.text}</span>
              <span className={cn('truncate font-mono text-[9px]', on ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{noteName(n.midi)}</span>
            </div>
          );
        })}
        {beat !== null && beat >= 0 && beat <= total && (
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary" style={{ left: pct(beat) }} />
        )}
      </div>
    </div>
  );
}
