import { create } from 'zustand';
import { setApiKey, type ApiKeySource } from '../platform';
import { getCredential, maskCredential, normalizeCredential, type CredentialKind } from './credentials';

export type ModelId = 'claude-haiku-5-5' | 'claude-sonnet-5-5' | 'claude-opus-5-5';
export const MODELS: { id: ModelId; label: string; hint: string }[] = [
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', hint: 'am schnellsten und günstigsten, für kleine Handgriffe' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', hint: 'schnell und stark, gute Wahl für die meisten Aufträge' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5', hint: 'am gründlichsten, für ganze Songs und schwierige Aufgaben' },
];
export const DEFAULT_MODEL: ModelId = 'claude-opus-5-5';
/** @deprecated use useAiSettings.getState().model */
export const MODEL = DEFAULT_MODEL;
export const MAX_TOKENS = 32000;

export const modelLabel = (id: ModelId) => MODELS.find((m) => m.id === id)?.label ?? id;

export type Effort = 'low' | 'medium' | 'high';
export const EFFORTS: { id: Effort; label: string; hint: string }[] = [
  { id: 'low', label: 'Niedrig', hint: 'schnell, für kleine Handgriffe' },
  { id: 'medium', label: 'Mittel', hint: 'Standard' },
  { id: 'high', label: 'Hoch', hint: 'gründlicher, langsamer, teurer' },
];

/** auto: changing tools run at once. ask: every changing call waits for "Erlauben", except tools in alwaysAllow. */
export type ApprovalMode = 'auto' | 'ask';
export const APPROVAL_MODES: { id: ApprovalMode; label: string; hint: string }[] = [
  { id: 'auto', label: 'Automatisch', hint: 'Änderungen laufen sofort, jeder KI-Lauf lässt sich als Ganzes rückgängig machen' },
  { id: 'ask', label: 'Nachfragen', hint: 'jede Änderung wartet auf deine Freigabe' },
];

const MODEL_KEY = 'synth-studio:ai-model';
const EFFORT_KEY = 'synth-studio:ai-effort';
const APPROVAL_KEY = 'synth-studio:ai-approval';
const ALWAYS_KEY = 'synth-studio:ai-always-allow';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

function loadModel(): ModelId {
  const v = read(MODEL_KEY);
  return MODELS.some((m) => m.id === v) ? (v as ModelId) : DEFAULT_MODEL;
}

function loadEffort(): Effort {
  const v = read(EFFORT_KEY);
  return v === 'low' || v === 'medium' || v === 'high' ? v : 'medium';
}

function loadApproval(): ApprovalMode {
  return read(APPROVAL_KEY) === 'ask' ? 'ask' : 'auto';
}

function loadAlwaysAllow(): string[] {
  try {
    const v: unknown = JSON.parse(read(ALWAYS_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface AiSettings {
  model: ModelId;
  effort: Effort;
  approvalMode: ApprovalMode;
  /** Tool names that run without approval in 'ask' mode. */
  alwaysAllow: string[];
  /** An API key or a setup token is there. null = not checked yet. */
  hasKey: boolean | null;
  /** Masked value for display, e.g. "sk-ant-oat01-…abcd". */
  keyHint: string;
  keyKind: CredentialKind | null;
  /** 'env': from ANTHROPIC_API_KEY or CLAUDE_CODE_OAUTH_TOKEN (see keyEnvVar), deleting in the app has no effect. */
  keySource: ApiKeySource | null;
  keyEnvVar: string | null;
  setModel: (m: ModelId) => void;
  setEffort: (e: Effort) => void;
  setApprovalMode: (m: ApprovalMode) => void;
  allowTool: (name: string) => void;
  disallowTool: (name: string) => void;
  resetAlwaysAllow: () => void;
  refreshKey: () => Promise<void>;
  saveKey: (key: string) => Promise<void>;
}

const browser = typeof window !== 'undefined';

export const useAiSettings = create<AiSettings>()((set, get) => {
  const setAllow = (alwaysAllow: string[]) => {
    set({ alwaysAllow });
    write(ALWAYS_KEY, JSON.stringify(alwaysAllow));
  };
  return {
    model: browser ? loadModel() : DEFAULT_MODEL,
    effort: browser ? loadEffort() : 'medium',
    approvalMode: browser ? loadApproval() : 'auto',
    alwaysAllow: browser ? loadAlwaysAllow() : [],
    hasKey: null,
    keyHint: '',
    keyKind: null,
    keySource: null,
    keyEnvVar: null,
    setModel: (model) => {
      set({ model });
      write(MODEL_KEY, model);
    },
    setEffort: (effort) => {
      set({ effort });
      write(EFFORT_KEY, effort);
    },
    setApprovalMode: (approvalMode) => {
      set({ approvalMode });
      write(APPROVAL_KEY, approvalMode);
    },
    allowTool: (name) => { if (!get().alwaysAllow.includes(name)) setAllow([...get().alwaysAllow, name]); },
    disallowTool: (name) => setAllow(get().alwaysAllow.filter((n) => n !== name)),
    resetAlwaysAllow: () => setAllow([]),
    refreshKey: async () => {
      const c = await getCredential().catch(() => null);
      set({
        hasKey: !!c,
        keyHint: c ? maskCredential(c.value) : '',
        keyKind: c?.kind ?? null,
        keySource: c?.source ?? null,
        keyEnvVar: c?.envVar ?? null,
      });
    },
    saveKey: async (key) => {
      await setApiKey(normalizeCredential(key));
      await get().refreshKey();
    },
  };
});

/** Whether a call of this tool has to wait for the user's approval under the current settings. */
export function needsApproval(name: string, mutating: boolean): boolean {
  if (!mutating) return false;
  const s = useAiSettings.getState();
  return s.approvalMode === 'ask' && !s.alwaysAllow.includes(name);
}
