// Crash log (Tauri only): errors from the UI go to ~/Library/Logs/<identifier>/synth-studio.log,
// the current state goes to the Rust side as breadcrumbs. A crash of the WebKit process kills JS
// instantly, so whatever should explain it afterwards has to be on the Rust side already.

import { toast } from 'sonner';
import { useTransport } from './audio/Transport';
import { isTauri } from './platform';
import { useStudio } from './store';

type Level = 'error' | 'warn' | 'info';

const MAX_PER_MINUTE = 30;
const HEARTBEAT_MS = 60_000;

let sentThisMinute = 0;
let minuteStart = 0;

async function invokeQuiet(cmd: string, args?: Record<string, unknown>): Promise<unknown> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke(cmd, args);
  } catch {
    return null;
  }
}

const describe = (v: unknown): string => {
  if (v instanceof Error) return v.stack?.includes(v.message) ? v.stack : `${v.name}: ${v.message}\n${v.stack ?? ''}`;
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
};

export function logEvent(level: Level, message: string): void {
  if (!isTauri()) return;
  const now = Date.now();
  if (now - minuteStart > 60_000) { minuteStart = now; sentThisMinute = 0; }
  if (++sentThisMinute > MAX_PER_MINUTE) return;
  void invokeQuiet('log_event', { level, message });
}

export function breadcrumb(text: string): void {
  if (isTauri()) void invokeQuiet('log_breadcrumb', { text });
}

export async function revealLogs(): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('reveal_logs');
}

function stateSummary(): string {
  const t = useTransport.getState();
  const p = useStudio.getState().project;
  const transport = t.playing ? `spielt (${t.mode})` : t.preparing ? `bereitet vor (${t.mode})` : 'gestoppt';
  return [
    `Transport: ${transport}`,
    t.recording ? 'Aufnahme scharf' : null,
    t.render ? 'rendert vor' : null,
    `Projekt "${p.name || 'Unbenannt'}": ${p.channels.length} Kanäle, ${p.patterns.length} Patterns, ${Object.keys(p.audioAssets).length} Audio-Assets`,
  ].filter(Boolean).join(' | ');
}

/** Installs the error handlers, the breadcrumbs and the crash notice. Returns the cleanup. */
export function installCrashLogging(): () => void {
  if (!isTauri()) return () => {};

  const onError = (e: ErrorEvent) => logEvent('error', `Unbehandelter Fehler: ${e.error ? describe(e.error) : `${e.message} (${e.filename}:${e.lineno}:${e.colno})`}`);
  const onRejection = (e: PromiseRejectionEvent) => logEvent('error', `Unbehandelte Promise-Ablehnung: ${describe(e.reason)}`);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    logEvent('error', `console.error: ${args.map(describe).join(' ')}`);
    originalError.apply(console, args);
  };

  let last = '';
  const record = (force = false) => {
    const summary = stateSummary();
    if (!force && summary === last) return;
    last = summary;
    breadcrumb(summary);
  };
  record(true);
  const unsubTransport = useTransport.subscribe(() => record());
  const unsubStudio = useStudio.subscribe((s, prev) => { if (s.project !== prev.project) record(); });
  // Also when nothing changes, so the log shows how long the UI was still alive before a crash.
  const heartbeat = window.setInterval(() => record(true), HEARTBEAT_MS);

  void invokeQuiet('take_crash_notice').then((notice) => {
    const n = notice as { message: string; logFile: string | null } | null;
    if (!n) return;
    toast.warning(n.message, {
      description: n.logFile ? `Details im Crash-Log: ${n.logFile}` : undefined,
      duration: 20_000,
      action: { label: 'Log zeigen', onClick: () => void revealLogs().catch(() => {}) },
    });
  });

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    console.error = originalError;
    unsubTransport();
    unsubStudio();
    window.clearInterval(heartbeat);
  };
}
