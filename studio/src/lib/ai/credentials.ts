import { getStoredCredential, type ApiKeySource } from '../platform';

/** api-key: Anthropic API key (sk-ant-api…). setup-token: OAuth token from `claude setup-token`, billed to the Claude subscription. */
export type CredentialKind = 'api-key' | 'setup-token';

export interface Credential {
  kind: CredentialKind;
  value: string;
  source: ApiKeySource;
  /** With source 'env': the variable the value comes from. */
  envVar?: string;
}

export const SETUP_TOKEN_PATTERN = /^sk-ant-oat[0-9]{2}-[A-Za-z0-9_-]{20,}$/;
export const API_KEY_PATTERN = /^sk-ant-api[0-9]{2}-[A-Za-z0-9_-]{20,}$/;

/** Beta that makes the Messages API accept an OAuth bearer instead of `x-api-key`. */
export const OAUTH_BETA = 'oauth-2025-04-20';
/** With a setup token this has to be the first system block, verbatim. */
export const CLAUDE_CODE_IDENTITY = "You are Claude Code, Anthropic's official CLI for Claude.";

const PREFIX = 'sk-ant-';
// A wrapped terminal line puts real line breaks inside the token, so whitespace goes everywhere, not only at the edges.
const STRIPPABLE = /[\s\u200B-\u200D\uFEFF]+/g;
const QUOTES = /^["'`]+|["'`]+$/g;

/**
 * Cleans a pasted value: whitespace and line breaks, quotes, `export NAME=` and `Bearer`. With the
 * `sk-ant-` prefix exactly the run of token characters from there on is kept.
 */
export function normalizeCredential(raw: string): string {
  const collapsed = raw.replace(STRIPPABLE, '').replace(QUOTES, '');
  const at = collapsed.indexOf(PREFIX);
  if (at < 0) {
    return collapsed.replace(/^(?:export)?[A-Za-z_][A-Za-z0-9_]*=/, '').replace(/^Bearer/i, '').replace(QUOTES, '');
  }
  const rest = collapsed.slice(at);
  const end = rest.search(/[^A-Za-z0-9_-]/);
  return end < 0 ? rest : rest.slice(0, end);
}

/** Kind by prefix. Anything that is not a setup token counts as an API key, also older stored values. */
export function credentialKind(value: string): CredentialKind {
  return value.startsWith('sk-ant-oat') ? 'setup-token' : 'api-key';
}

/** German error for the settings field, or null when the (normalized) value fits the chosen kind. */
export function credentialProblem(raw: string, kind: CredentialKind): string | null {
  const v = normalizeCredential(raw);
  if (!v) return null;
  if (kind === 'setup-token') {
    if (API_KEY_PATTERN.test(v)) return 'Das ist ein API-Key. Wähl oben „API-Key“ oder füge das Setup-Token ein.';
    if (!v.startsWith('sk-ant-oat')) return 'Ein Setup-Token beginnt mit sk-ant-oat.';
    return SETUP_TOKEN_PATTERN.test(v) ? null : 'Das Setup-Token ist unvollständig. Kopier die ganze Zeile aus dem Terminal.';
  }
  if (SETUP_TOKEN_PATTERN.test(v) || v.startsWith('sk-ant-oat')) return 'Das ist ein Setup-Token. Wähl oben „Claude-Abo“.';
  if (!v.startsWith('sk-ant-api')) return 'Ein API-Key beginnt mit sk-ant-api.';
  return API_KEY_PATTERN.test(v) ? null : 'Der API-Key ist unvollständig.';
}

export function maskCredential(value: string): string {
  const head = value.startsWith('sk-ant-oat') || value.startsWith('sk-ant-api') ? value.slice(0, 13) : value.slice(0, 7);
  return `${head}…${value.slice(-4)}`;
}

export async function getCredential(): Promise<Credential | null> {
  const stored = await getStoredCredential();
  if (!stored) return null;
  const value = normalizeCredential(stored.value);
  if (!value) return null;
  return { kind: credentialKind(value), value, source: stored.source, ...(stored.envVar ? { envVar: stored.envVar } : {}) };
}
