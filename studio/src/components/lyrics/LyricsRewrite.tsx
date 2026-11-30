'use client';

import { WandSparklesIcon } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useChat } from '@/lib/ai/chat';
import { askAi } from '@/lib/ai/ask';
import { countSyllables, hasMelody, resolveLineBars, type LyricSection, type SongLyrics } from '@/lib/music/lyrics';
import type { SongBrief } from '@/lib/music/seed';
import { useStudio } from '@/lib/store';
import { cn } from '@/lib/utils';

// Busy markers survive the rewrite: sections are keyed by name and lines by name plus position,
// because write_lyrics gives replaced parts new ids.
interface LyricsBusy {
  all: boolean;
  sections: string[];
  lines: string[];
}

export const useLyricsBusy = create<LyricsBusy>()(() => ({ all: false, sections: [], lines: [] }));

const secKey = (name: string) => name.trim().toLowerCase();
const lineKey = (name: string, index: number) => `${secKey(name)}#${index}`;

export const isSectionBusy = (b: LyricsBusy, name: string) => b.all || b.sections.includes(secKey(name));
export const isLineBusy = (b: LyricsBusy, name: string, index: number) => isSectionBusy(b, name) || b.lines.includes(lineKey(name, index));

let watching = false;
let sawRun = false;

function watchRun() {
  if (watching) return;
  watching = true;
  useChat.subscribe((s, prev) => {
    if (s.running) sawRun = true;
    if (prev.running && !s.running) {
      sawRun = false;
      useLyricsBusy.setState({ all: false, sections: [], lines: [] });
    }
  });
}

/** Sends the instruction like every other AI button and marks the affected part until the run ends. */
function sendRewrite(text: string, mark: Partial<LyricsBusy>) {
  watchRun();
  const busyBefore = !!useChat.getState().running;
  useLyricsBusy.setState((s) => ({
    all: s.all || !!mark.all,
    sections: [...s.sections, ...(mark.sections ?? [])],
    lines: [...s.lines, ...(mark.lines ?? [])],
  }));
  sawRun = busyBefore;
  askAi(text, { kind: 'project' });
  if (busyBefore) toast.info('Die KI arbeitet gerade. Dein Auftrag geht als Nachtrag in den laufenden Auftrag.');
  // Without a key or login the request waits in the settings; nothing runs, so the marker goes.
  setTimeout(() => {
    if (!sawRun && !useChat.getState().running) useLyricsBusy.setState({ all: false, sections: [], lines: [] });
  }, 4000);
}

const q = (s: string) => `„${s}“`;

type Pov = '' | 'Ich' | 'Du' | 'Wir' | 'Erzähler';
type Lang = 'auto' | 'de' | 'en';

const POV_TEXT: Record<Exclude<Pov, ''>, string> = {
  Ich: 'Ich-Perspektive',
  Du: 'Du-Perspektive (direkte Anrede)',
  Wir: 'Wir-Perspektive (Gruppe, zum Mitsingen)',
  Erzähler: 'Erzähler in der dritten Person',
};

function povFromBrief(pov: string | undefined): Pov {
  if (!pov) return '';
  if (pov.startsWith('Wir')) return 'Wir';
  if (pov.includes('dritte Person')) return 'Erzähler';
  if (pov.startsWith('Du')) return 'Du';
  if (pov.startsWith('Ich')) return 'Ich';
  return '';
}

interface SongForm {
  theme: string;
  mood: string;
  pov: Pov;
  language: Lang;
  style: string;
  rhyme: string;
  newMelody: boolean;
  keepStructure: boolean;
}

function initialForm(lyrics: SongLyrics, brief: SongBrief | null | undefined): SongForm {
  const idea = brief?.lyricIdea;
  const lang = lyrics.language.toLowerCase();
  return {
    theme: lyrics.theme ?? (idea ? `${idea.topic}. Ort: ${idea.setting}` : ''),
    mood: idea?.tone ?? '',
    pov: povFromBrief(idea?.pov),
    language: lang.startsWith('de') ? 'de' : lang.startsWith('en') ? 'en' : 'auto',
    style: lyrics.style ?? '',
    rhyme: lyrics.rhymeScheme ?? '',
    newMelody: true,
    keepStructure: true,
  };
}

function structureText(lyrics: SongLyrics): string {
  return lyrics.sections.map((s) => {
    const bars = s.startBar ? `, Takt ${s.startBar}${s.bars ? ` bis ${s.startBar + s.bars - 1}` : ''}` : '';
    return `${s.name} (${s.lines.length} Zeilen${bars})`;
  }).join(', ');
}

function songPrompt(lyrics: SongLyrics, f: SongForm, free: boolean): string {
  const wishes = free ? [] : [
    f.theme.trim() && `Thema und Story: ${f.theme.trim()}`,
    f.mood.trim() && `Stimmung: ${f.mood.trim()}`,
    f.pov && `Perspektive: ${POV_TEXT[f.pov]}`,
    f.style.trim() && `Stil oder Vorbild: ${f.style.trim()} (ein Vorbild nur als Richtung für Flow, Bildsprache und Haltung, keine Zeilen übernehmen)`,
    f.rhyme.trim() && `Reimschema: ${f.rhyme.trim()}`,
  ].filter(Boolean) as string[];
  const lang = f.language === 'de' ? 'Sprache: Deutsch.' : f.language === 'en' ? 'Sprache: Englisch.' : 'Sprache: wähl sie passend zum Song.';
  const keepMelody = !f.newMelody && f.keepStructure && hasMelody(lyrics);
  return [
    free
      ? `Schreib den Songtext ${q(lyrics.title)} komplett neu, frei und mit einer eigenen, neuen Idee. Wiederhol nicht Thema und Bilder des bisherigen Texts.`
      : 'Schreib den Songtext komplett neu.',
    wishes.length ? `Meine Vorgaben:\n${wishes.map((w) => `- ${w}`).join('\n')}` : '',
    lang,
    'Lies zuerst mit get_lyrics den bisherigen Text und mit get_project Tempo, Tonart, Akkorde und Arrangement.',
    f.keepStructure
      ? `Behalte die Struktur: dieselben Teile in derselben Reihenfolge (${structureText(lyrics)}), mit denselben Starttakten und Längen, der Taktplatzierung der Zeilen und etwa derselben Zeilenzahl je Teil.`
      : 'Die Struktur darfst du neu anlegen, passend zum Arrangement in der Playlist.',
    `Der Titel darf sich ändern, wenn ${q(lyrics.title)} nicht mehr zum neuen Text passt.`,
    'Speichere mit write_lyrics (mode "replace", open_panel true) mit Taktnummern, Akkord-Hinweisen und Regie.',
    f.newMelody
      ? 'Gib jeder Zeile eine neue Gesangsmelodie je Silbe mit Ton und Länge und setz melody_track true.'
      : keepMelody
        ? 'Behalte die bestehende Gesangsmelodie: dieselben Töne und Rhythmen je Zeile, die neuen Silben kommen darauf. Jede neue Zeile hat so viele Silben, wie ihre Melodie Noten hat. Setz melody_track true.'
        : 'Schreib keine Gesangsmelodie (melody null) und setz melody_track false.',
    'Prüf danach mit review_lyrics, behebe alle Muss-Punkte (betroffene Teile mit mode "update_section" neu) und nenn mir kurz Titel, Idee und was du bewusst so gelassen hast.',
  ].filter(Boolean).join('\n');
}

export function sectionPrompt(lyrics: SongLyrics, sec: LyricSection, hint: string): string {
  const bars = sec.startBar ? `Takt ${sec.startBar}${sec.bars ? ` bis ${sec.startBar + sec.bars - 1}` : ''}, ` : '';
  const twins = lyrics.sections.filter((s) => secKey(s.name) === secKey(sec.name)).length;
  return [
    `Schreib im Songtext nur den Teil ${q(sec.name)} neu (${bars}${sec.lines.length} Zeilen).`,
    hint.trim() ? `Was anders sein soll: ${hint.trim()}` : 'Mach ihn stärker und singbarer, mit frischen, konkreten Bildern.',
    'Lies zuerst mit get_lyrics den ganzen Text, damit der Teil zum Rest passt: gleiche Geschichte, Perspektive und Sprache. Reime, Hook und Wiederholungen, die ihn mit anderen Teilen verbinden, bleiben verbunden.',
    `Behalte Name, Starttakt und Länge des Teils, die Taktplatzierung der Zeilen und etwa ${sec.lines.length} Zeilen. Alle anderen Teile bleiben unverändert.`,
    twins > 1 ? `Den Namen ${q(sec.name)} gibt es ${twins}-mal; mode "update_section" ersetzt den ersten davon. Sag mir, wenn die anderen gleich lauten sollen.` : '',
    `Speichere mit write_lyrics (mode "update_section", sections nur mit diesem Teil, title, language, style, theme und rhyme_scheme null, open_panel false), mit neuer Gesangsmelodie je Silbe für jede Zeile und melody_track true.`,
    `Prüf danach mit review_lyrics (section ${q(sec.name)}) und behebe die Muss-Punkte nur in diesem Teil. Nenn mir kurz, was du geändert hast.`,
  ].filter(Boolean).join('\n');
}

export function linePrompt(lyrics: SongLyrics, sec: LyricSection, index: number, hint: string): string {
  const ln = sec.lines[index - 1];
  const placed = resolveLineBars(lyrics).find((x) => x.line.id === ln.id);
  const syl = countSyllables(ln.text, lyrics.language);
  const prev = sec.lines[index - 2]?.text;
  const next = sec.lines[index]?.text;
  const neighbours = [prev && `davor ${q(prev)}`, next && `danach ${q(next)}`].filter(Boolean).join(', ');
  const where = [placed && `ab Takt ${placed.startBar}, ${placed.bars} ${placed.bars === 1 ? 'Takt' : 'Takte'} lang`, `${syl} Silben`].filter(Boolean).join(', ');
  return [
    `Schreib im Songtext nur Zeile ${index} im Teil ${q(sec.name)} neu: ${q(ln.text || '(leer)')} (${where}).`,
    hint.trim() ? `Was anders sein soll: ${hint.trim()}` : 'Mach sie stärker, konkreter und besser singbar.',
    `Lies zuerst mit get_lyrics den ganzen Text. Die neue Zeile passt in Sinn und Reim zu den Nachbarzeilen${neighbours ? ` (${neighbours})` : ''}, hat etwa gleich viele Silben (höchstens eine mehr oder weniger) und bleibt auf denselben Takten.`,
    `Speichere mit write_lyrics (mode "update_lines", sections nur mit ${q(sec.name)} und genau dieser einen Zeile mit index ${index}, bar und bars null, title, language, style, theme und rhyme_scheme null, open_panel false), mit neuer Gesangsmelodie je Silbe in der Länge der Zeile${ln.melody?.length ? ', in Tonlage und Rhythmus nah an der bisherigen Melodie' : ''}, und melody_track true. Alle anderen Zeilen bleiben unverändert.`,
    `Prüf danach mit review_lyrics (section ${q(sec.name)}) und behebe nur Muss-Punkte, die diese Zeile betreffen. Nenn mir kurz die neue Zeile.`,
  ].join('\n');
}

export function rewriteSection(lyrics: SongLyrics, sec: LyricSection, hint: string) {
  sendRewrite(sectionPrompt(lyrics, sec, hint), { sections: [secKey(sec.name)] });
}

export function rewriteLine(lyrics: SongLyrics, sec: LyricSection, index: number, hint: string) {
  sendRewrite(linePrompt(lyrics, sec, index, hint), { lines: [lineKey(sec.name, index)] });
}

/** Dialog for a full rewrite, prefilled from the current lyrics and the song brief's text idea. */
export function RewriteSongDialog({ lyrics, open, onOpenChange }: { lyrics: SongLyrics; open: boolean; onOpenChange: (open: boolean) => void }) {
  const brief = useStudio((s) => s.project.songBrief);
  const [form, setForm] = useState<SongForm>(() => initialForm(lyrics, brief));
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setForm(initialForm(lyrics, brief));
  }
  const set = <K extends keyof SongForm>(k: K, v: SongForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const submit = (free: boolean) => {
    sendRewrite(songPrompt(lyrics, form, free), { all: true });
    onOpenChange(false);
  };
  const keepsOldMelody = !form.newMelody && form.keepStructure && hasMelody(lyrics);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Songtext neu schreiben</DialogTitle>
          <DialogDescription className="text-[13px]">
            Alle Felder sind freiwillig. Die KI schreibt den ganzen Text neu und prüft ihn danach.
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-3 text-xs"
          onSubmit={(e) => { e.preventDefault(); submit(false); }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="rw-theme" className="text-xs">Worum geht es?</Label>
            <Textarea
              id="rw-theme"
              className="min-h-16 text-xs"
              placeholder="Thema, Story, ein Bild oder eine erste Zeile"
              value={form.theme}
              onChange={(e) => set('theme', e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="rw-mood" className="text-xs">Stimmung</Label>
              <Input id="rw-mood" className="h-7 text-xs" placeholder="z. B. trotzig, zärtlich" value={form.mood} onChange={(e) => set('mood', e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rw-style" className="text-xs">Stil oder Vorbild</Label>
              <Input id="rw-style" className="h-7 text-xs" placeholder="z. B. Rap, wie Cro" value={form.style} onChange={(e) => set('style', e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label className="text-xs">Perspektive</Label>
              <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={form.pov} onValueChange={(v) => set('pov', v as Pov)}>
                {(['Ich', 'Du', 'Wir', 'Erzähler'] as const).map((p) => (
                  <ToggleGroupItem key={p} value={p} className="h-7 px-2 text-xs">{p}</ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Sprache</Label>
              <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={form.language} onValueChange={(v) => { if (v) set('language', v as Lang); }}>
                <ToggleGroupItem value="de" className="h-7 px-2 text-xs">Deutsch</ToggleGroupItem>
                <ToggleGroupItem value="en" className="h-7 px-2 text-xs">Englisch</ToggleGroupItem>
                <ToggleGroupItem value="auto" className="h-7 px-2 text-xs">Automatisch</ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rw-rhyme" className="text-xs">Reimschema</Label>
            <Input id="rw-rhyme" className="h-7 text-xs" placeholder="z. B. Strophe ABAB, Chorus AABB" value={form.rhyme} onChange={(e) => set('rhyme', e.target.value)} />
          </div>
          <div className="grid gap-2 pt-1">
            <Label className="gap-2 text-xs font-normal">
              <Checkbox checked={form.newMelody} onCheckedChange={(v) => set('newMelody', v === true)} />
              Gesangsmelodie neu erzeugen
            </Label>
            {!form.newMelody && (
              <p className="pl-6 text-2xs text-muted-foreground">
                {keepsOldMelody ? 'Der neue Text kommt auf die bisherige Melodie.' : 'Der neue Text bekommt keine Melodie.'}
              </p>
            )}
            <Label className="gap-2 text-xs font-normal">
              <Checkbox checked={form.keepStructure} onCheckedChange={(v) => set('keepStructure', v === true)} />
              Struktur und Takte beibehalten
            </Label>
          </div>
          <DialogFooter className="gap-2 pt-1 sm:justify-between">
            <Button type="button" variant="ghost" size="sm" onClick={() => submit(true)}>
              Frei neu schreiben
            </Button>
            <Button type="submit" size="sm" className="gap-1">
              <WandSparklesIcon className="size-3.5" />Neu schreiben
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Small popover with one optional hint field. Stops events inside it so the clickable
 * teleprompter line under it does not jump the transport.
 */
export function RewritePopover({ title, placeholder, onSubmit, children, align = 'end' }: {
  title: string;
  placeholder: string;
  onSubmit: (hint: string) => void;
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState('');
  const go = () => {
    onSubmit(hint);
    setHint('');
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align={align}
        className="w-80"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); go(); }}>
          <Label htmlFor="rw-hint" className="text-xs font-semibold">{title}</Label>
          <Input
            id="rw-hint"
            autoFocus
            className="h-7 text-xs"
            placeholder={placeholder}
            value={hint}
            onChange={(e) => setHint(e.target.value)}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xs text-muted-foreground">Leer lassen geht auch.</span>
            <Button type="submit" size="xs" className="gap-1">
              <WandSparklesIcon className="size-3" />Neu schreiben
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** Icon trigger for RewritePopover; shown on hover or focus of the surrounding `group`. */
export function RewriteIconButton({ label, busy, className, onClick, onKeyDown, ...props }: { label: string; busy: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={busy}
      className={cn('opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100', className)}
      {...props}
      // The popover trigger's handlers arrive as props; the parent line must not see these events.
      onClick={(e) => { e.stopPropagation(); onClick?.(e); }}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => { e.stopPropagation(); onKeyDown?.(e); }}
    >
      <WandSparklesIcon className="size-3 text-primary" />
    </Button>
  );
}
