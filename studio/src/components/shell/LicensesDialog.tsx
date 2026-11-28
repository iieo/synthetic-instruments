'use client';

import { ExternalLink, Library } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { getInstrument, loadAttributions, type Attributions, type LibraryAttribution } from '@/lib/engine/manifest';
import { openExternal } from '@/lib/platform';
import { cn } from '@/lib/utils';

export const useLicensesUi = create<{ open: boolean; focus: string | null; show: (libraryId?: string) => void; setOpen: (open: boolean) => void }>()((set) => ({
  open: false,
  focus: null,
  show: (libraryId) => set({ open: true, focus: libraryId ?? null }),
  setOpen: (open) => set(open ? { open } : { open, focus: null }),
}));

/** Opens "Lizenzen und Quellen", optionally scrolled to one library. */
export const openLicenses = (libraryId?: string) => useLicensesUi.getState().show(libraryId);

/** External link, opens in the default browser (desktop) or a new tab. If that fails, the address goes to the clipboard. */
export function OutLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn('inline-flex items-center gap-0.5 text-primary underline-offset-2 hover:underline', className)}
      onClick={(e) => {
        e.preventDefault();
        openExternal(href).catch(() =>
          navigator.clipboard?.writeText(href).then(
            () => toast.success('Link ließ sich nicht öffnen, Adresse kopiert', { description: href }),
            () => toast.error('Link ließ sich nicht öffnen', { description: href }),
          ),
        );
      }}
    >
      {children}
      <ExternalLink className="size-3 shrink-0" />
    </a>
  );
}

/** Every sample library behind the recorded instruments, with attribution, license and instruments. */
export default function LicensesDialog() {
  const open = useLicensesUi((s) => s.open);
  return (
    <Dialog open={open} onOpenChange={(o) => useLicensesUi.getState().setOpen(o)}>
      <DialogContent className="flex max-h-[min(720px,88vh)] flex-col gap-3 overflow-hidden sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle>Lizenzen und Quellen</DialogTitle>
          <DialogDescription className="text-[13px]">
            Die aufgenommenen Instrumente stammen aus freien Sample-Bibliotheken. Bei CC BY und MIT ist die Namensnennung Pflicht, sie steht bei jeder Bibliothek. Alle übrigen Instrumente sind im Code synthetisiert und enthalten keine Aufnahmen.
          </DialogDescription>
        </DialogHeader>
        {open && <Overview />}
      </DialogContent>
    </Dialog>
  );
}

function Overview() {
  const focus = useLicensesUi((s) => s.focus);
  const [data, setData] = useState<Attributions | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadAttributions().then(setData, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => {
    if (!data || !focus) return;
    const id = requestAnimationFrame(() => document.getElementById(`license-${focus}`)?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(id);
  }, [data, focus]);

  const groups = useMemo(() => {
    const out: { license: string; items: LibraryAttribution[] }[] = [];
    for (const l of data?.libraries ?? []) {
      const g = out.find((x) => x.license === l.licenseShort);
      if (g) g.items.push(l);
      else out.push({ license: l.licenseShort, items: [l] });
    }
    return out;
  }, [data]);

  if (error) return <p className="py-6 text-center text-xs text-muted-foreground">Die Lizenzangaben konnten nicht geladen werden: {error}</p>;
  if (!data) return <div className="flex flex-col gap-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;

  return (
    <ScrollArea className="min-h-0 flex-1 pr-3">
      <div className="flex flex-col gap-4 pb-1 text-xs">
        {groups.map((g) => (
          <section key={g.license} aria-label={g.license} className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold">
              {g.license}
              <span className="ml-1.5 font-normal text-muted-foreground">
                ({g.items[0].attributionRequired ? 'Namensnennung Pflicht' : 'Namensnennung freiwillig'})
              </span>
            </h3>
            {g.items.map((l) => <LibraryCard key={l.id} lib={l} focused={l.id === focus} />)}
          </section>
        ))}
        {!groups.length && <p className="py-6 text-center text-muted-foreground">Keine aufgenommenen Instrumente vorhanden.</p>}
        <p className="text-2xs text-muted-foreground">Alle Aufnahmen wurden verändert: {data.changes}. Stand: {data.generated}.</p>
      </div>
    </ScrollArea>
  );
}

function LibraryCard({ lib, focused }: { lib: LibraryAttribution; focused: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const [showText, setShowText] = useState(false);
  const toggleText = () => {
    setShowText((v) => !v);
    if (text === null) {
      fetch(`/engine/${lib.licenseFile}`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(setText, (e) => setText(`Lizenztext konnte nicht geladen werden: ${e instanceof Error ? e.message : String(e)}`));
    }
  };
  return (
    <article
      id={`license-${lib.id}`}
      className={cn('flex flex-col gap-1.5 rounded-md border border-border p-2.5', focused && 'border-primary/60 bg-accent/40')}
    >
      <header className="flex items-center gap-1.5">
        <Library className="size-3.5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate font-medium">{lib.name}</span>
        <Badge variant="secondary" className="text-2xs">{lib.licenseShort}</Badge>
      </header>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted-foreground">Urheber</dt><dd>{lib.author}</dd>
        {lib.copyright && <><dt className="text-muted-foreground">Copyright</dt><dd>{lib.copyright}</dd></>}
        <dt className="text-muted-foreground">Lizenz</dt><dd><OutLink href={lib.licenseUrl}>{lib.licenseName}</OutLink></dd>
        <dt className="text-muted-foreground">Quelle</dt>
        <dd className="flex flex-wrap gap-x-2">
          <OutLink href={lib.url}>Projektseite</OutLink>
          {lib.source !== lib.url && !lib.source.includes(' + ') && <OutLink href={lib.source}>{lib.sourceType === 'github' ? 'Repository' : 'Download'}</OutLink>}
        </dd>
        <dt className="text-muted-foreground">Instrumente</dt>
        <dd>{lib.instruments.map((i) => getInstrument(i.id)?.name ?? i.title).join(', ')}</dd>
      </dl>
      <p className={cn('rounded bg-muted/60 px-2 py-1.5 text-2xs leading-relaxed', !lib.attributionRequired && 'text-muted-foreground')}>
        <span className="font-medium text-foreground">Namensnennung{lib.attributionRequired ? '' : ' (freiwillig)'}: </span>
        {lib.attribution}
      </p>
      {lib.note && <p className="text-2xs text-muted-foreground">Hinweis: {lib.note}</p>}
      <div>
        <Button variant="ghost" size="sm" className="h-6 px-1.5 text-2xs" aria-expanded={showText} onClick={toggleText}>
          {showText ? 'Lizenztext ausblenden' : 'Lizenztext anzeigen'}
        </Button>
      </div>
      {showText && (
        <pre className="max-h-64 overflow-auto rounded bg-muted/60 p-2 font-mono text-2xs whitespace-pre-wrap">{text ?? 'Lade …'}</pre>
      )}
    </article>
  );
}
