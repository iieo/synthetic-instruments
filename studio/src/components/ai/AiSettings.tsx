'use client';

import { CheckIcon, CopyIcon, ExternalLinkIcon, KeyRoundIcon, PlugZapIcon, SendIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { testConnection } from '@/lib/ai/agent';
import { askAi } from '@/lib/ai/ask';
import { credentialProblem, type CredentialKind } from '@/lib/ai/credentials';
import { APPROVAL_MODES, EFFORTS, MODELS, useAiSettings, type ApprovalMode, type Effort, type ModelId } from '@/lib/ai/settings';
import { useAiUi } from '@/lib/ai/ui';
import { isTauri } from '@/lib/platform';
import CreativeSettings from './CreativeSettings';
import { usePanelState } from './panelState';

const KEY_URL = 'https://console.anthropic.com/settings/keys';
const SETUP_COMMAND = 'claude setup-token';

const KIND_LABEL: Record<CredentialKind, string> = { 'api-key': 'API-Key', 'setup-token': 'Setup-Token' };

/** Login (API key or setup token), thinking depth and approval mode. Opened with openAiSettings() (panelState.ts). */
export default function AiSettings() {
  const open = usePanelState((s) => s.settingsOpen);
  const close = () => {
    usePanelState.getState().setSettingsOpen(false);
    useAiUi.getState().setPendingAsk(null);
    void useAiSettings.getState().refreshKey();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="gap-4 text-[13px] sm:max-w-md">
        {open && <Body onClose={close} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const {
    effort, setEffort, approvalMode, setApprovalMode, alwaysAllow, resetAlwaysAllow,
    hasKey, keyHint, keyKind, keySource, keyEnvVar, saveKey, refreshKey,
  } = useAiSettings();
  const pending = useAiUi((s) => s.pendingAsk);
  const [copied, setCopied] = useState(false);
  const [commandCopied, setCommandCopied] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<CredentialKind | null>(() => usePanelState.getState().settingsKind);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const mode: CredentialKind = chosen ?? keyKind ?? 'api-key';
  const token = mode === 'setup-token';
  const problem = draft.trim() ? credentialProblem(draft, mode) : null;

  useEffect(() => { void refreshKey(); }, [refreshKey]);

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      setTest(await testConnection(draft.trim() && !problem ? draft : undefined));
    } finally {
      setTesting(false);
    }
  };

  const copyCommand = () => {
    void navigator.clipboard?.writeText(SETUP_COMMAND).then(() => {
      setCommandCopied(true);
      setTimeout(() => setCommandCopied(false), 1500);
    }, () => setCommandCopied(false));
  };

  const store = async (key: string) => {
    setBusy(true);
    setError(null);
    try {
      await saveKey(key);
      setDraft('');
      setTest(null);
      const p = useAiUi.getState().pendingAsk;
      if (key.trim() && p && useAiSettings.getState().hasKey) {
        onClose();
        askAi(p.text, p.scope);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // No opener plugin in the desktop app: there the address goes to the clipboard instead.
  const openKeyPage = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!isTauri()) { window.open(KEY_URL, '_blank', 'noopener,noreferrer'); return; }
    void navigator.clipboard?.writeText(KEY_URL).then(() => setCopied(true), () => setCopied(false));
  };

  const effortHint = EFFORTS.find((x) => x.id === effort)?.hint;
  const model = useAiSettings((s) => s.model);
  const setModel = useAiSettings((s) => s.setModel);
  const modelHint = MODELS.find((x) => x.id === model)?.hint;
  const modeHint = APPROVAL_MODES.find((x) => x.id === approvalMode)?.hint;

  return (
    <>
      <DialogHeader>
        <DialogTitle>KI-Einstellungen</DialogTitle>
        <DialogDescription className="text-xs">Der Assistent arbeitet mit Claude von Anthropic. Melde dich mit einem API-Key oder mit dem Setup-Token deines Claude-Abos an.</DialogDescription>
      </DialogHeader>

      {pending && (
        <Alert className="border-primary/50 bg-primary/5">
          <SendIcon className="text-primary" />
          <AlertDescription className="text-xs text-foreground">
            Dein Auftrag wird nach dem Speichern gesendet: „{pending.text.length > 120 ? `${pending.text.slice(0, 120)} …` : pending.text}“
          </AlertDescription>
        </Alert>
      )}

      <section className="space-y-2">
        <Label className="text-xs">Anmeldung</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          value={mode}
          onValueChange={(v) => { if (v) { setChosen(v as CredentialKind); setTest(null); } }}
        >
          <ToggleGroupItem value="api-key" className="px-3 text-xs">API-Key</ToggleGroupItem>
          <ToggleGroupItem value="setup-token" className="px-3 text-xs">Claude-Abo (Setup-Token)</ToggleGroupItem>
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">
          {hasKey && keyKind
            ? <>
              Angemeldet mit {KIND_LABEL[keyKind]} <span className="font-mono text-foreground">{keyHint}</span>,{' '}
              {keySource === 'env' ? <>aus der Umgebungsvariable <span className="font-mono">{keyEnvVar}</span></> : keySource === 'file' ? 'in der Desktop-App gespeichert' : 'im Browser gespeichert'}.
            </>
            : 'Noch nicht angemeldet.'}
        </p>

        {token && (
          <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
            <li>Claude Code installieren und mit deinem Claude-Konto anmelden.</li>
            <li>
              <span className="inline-flex flex-wrap items-center gap-1">
                Im Terminal ausführen:
                <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-foreground select-text">{SETUP_COMMAND}</code>
                <Button type="button" variant="ghost" size="icon-xs" aria-label="Befehl kopieren" onClick={copyCommand}>
                  {commandCopied ? <CheckIcon /> : <CopyIcon />}
                </Button>
              </span>
            </li>
            <li>Das ausgegebene Token (sk-ant-oat…) hier einfügen.</li>
          </ol>
        )}

        <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (draft.trim() && !problem) void store(draft); }}>
          <Input
            id="ai-key"
            type="password"
            autoFocus={!hasKey}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore
            aria-label={token ? 'Setup-Token' : 'Anthropic-API-Key'}
            aria-invalid={!!problem}
            placeholder={token ? 'sk-ant-oat01-…' : 'sk-ant-api03-…'}
            className="h-7 bg-field font-mono text-xs md:text-xs"
            value={draft}
            onChange={(e) => { setDraft(e.target.value); setTest(null); }}
          />
          <Button type="submit" size="sm" disabled={busy || !draft.trim() || !!problem}>Speichern</Button>
        </form>
        {problem && <p className="text-xs text-destructive">{problem}</p>}
        {hasKey && keyKind && keyKind !== mode && keySource !== 'env' && !problem && (
          <p className="text-xs text-muted-foreground">Beim Speichern ersetzt {token ? 'das Setup-Token den gespeicherten API-Key' : 'der API-Key das gespeicherte Setup-Token'}.</p>
        )}
        {hasKey && keySource === 'env' && (
          <p className="text-xs text-muted-foreground">
            Der Wert kommt aus <span className="font-mono">{keyEnvVar}</span> und lässt sich hier nicht entfernen. Ein hier gespeicherter Wert hat Vorrang.
          </p>
        )}
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {!token && (
            <Button asChild variant="link" size="xs" className="h-auto px-0 text-xs">
              <a href={KEY_URL} onClick={openKeyPage}>
                <KeyRoundIcon />Key bei Anthropic holen<ExternalLinkIcon />
              </a>
            </Button>
          )}
          <Button
            variant="link"
            size="xs"
            className="h-auto px-0 text-xs"
            disabled={testing || (!hasKey && (!draft.trim() || !!problem))}
            onClick={() => void runTest()}
          >
            {testing ? <Spinner /> : <PlugZapIcon />}Verbindung testen
          </Button>
          {hasKey && keySource !== 'env' && keyKind && (
            <Button variant="link" size="xs" className="h-auto px-0 text-xs text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => void store('')}>
              {keyKind === 'setup-token' ? 'Token entfernen' : 'Key entfernen'}
            </Button>
          )}
        </div>
        {test && <p role="status" className={test.ok ? 'text-xs text-success' : 'text-xs text-destructive'}>{test.text}</p>}
        {copied && <p className="text-xs text-muted-foreground">Adresse kopiert. Füge sie im Browser ein: <span className="font-mono select-text">console.anthropic.com</span></p>}
        {token && (
          <p className="text-xs text-muted-foreground">
            Das Setup-Token nutzt dein Claude-Abo statt API-Guthaben. Anthropic lehnt solche Anfragen aus anderen Apps teils ab. Dann hilft nur ein API-Key.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {token ? 'Das Token' : 'Der Key'} bleibt auf diesem Rechner: in der Desktop-App in einer geschützten Datei, im Browser im lokalen Speicher.
        </p>
      </section>

      <Separator />

      <section className="space-y-1.5">
        <Label className="text-xs">Modell</Label>
        <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={model} onValueChange={(v) => { if (v) setModel(v as ModelId); }}>
          {MODELS.map((m) => <ToggleGroupItem key={m.id} value={m.id} className="px-3 text-xs">{m.label}</ToggleGroupItem>)}
        </ToggleGroup>
        {modelHint && <p className="text-xs text-muted-foreground">{modelHint[0].toUpperCase() + modelHint.slice(1)}.</p>}
      </section>

      <section className="space-y-1.5">
        <Label className="text-xs">Denktiefe</Label>
        <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={effort} onValueChange={(v) => { if (v) setEffort(v as Effort); }}>
          {EFFORTS.map((e) => <ToggleGroupItem key={e.id} value={e.id} className="px-3 text-xs">{e.label}</ToggleGroupItem>)}
        </ToggleGroup>
        {effortHint && <p className="text-xs text-muted-foreground">{effortHint[0].toUpperCase() + effortHint.slice(1)}.</p>}
      </section>

      <section className="space-y-1.5">
        <Label className="text-xs">Freigabe</Label>
        <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={approvalMode} onValueChange={(v) => { if (v) setApprovalMode(v as ApprovalMode); }}>
          <ToggleGroupItem value="auto" className="px-3 text-xs">Auto</ToggleGroupItem>
          <ToggleGroupItem value="ask" className="px-3 text-xs">Fragen</ToggleGroupItem>
        </ToggleGroup>
        {modeHint && <p className="text-xs text-muted-foreground">{modeHint[0].toUpperCase() + modeHint.slice(1)}.</p>}
        {alwaysAllow.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            Ohne Nachfrage: {alwaysAllow.length} {alwaysAllow.length === 1 ? 'Werkzeug' : 'Werkzeuge'}
            <Button variant="link" size="xs" className="h-auto px-0 text-xs" onClick={resetAlwaysAllow}>Zurücksetzen</Button>
          </p>
        )}
      </section>

      <CreativeSettings />

      <DialogFooter>
        <Button size="sm" variant="outline" onClick={onClose}>Fertig</Button>
      </DialogFooter>
    </>
  );
}
