// Desktop (Tauri) vs. browser. Tauri modules are imported lazily so the browser build never loads them.

export const isTauri = (): boolean =>
  typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

/** Opens an http(s) address. Tauri: default browser. Browser: new tab. Other schemes are rejected. */
export async function openExternal(url: string): Promise<void> {
  const { protocol } = new URL(url);
  if (protocol !== 'https:' && protocol !== 'http:') throw new Error(`Nur http- und https-Adressen lassen sich öffnen: ${url}`);
  if (isTauri()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export interface FileFilter {
  name: string;
  extensions: string[];
}

/** Saves bytes or text. Tauri: save dialog. Browser: download. Returns the path/name, or null if cancelled. */
export async function saveFile(data: Uint8Array<ArrayBuffer> | string, suggestedName: string, filters: FileFilter[] = []): Promise<string | null> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile, writeTextFile } = await import('@tauri-apps/plugin-fs');
    const path = await save({ defaultPath: suggestedName, filters });
    if (!path) return null;
    if (typeof data === 'string') await writeTextFile(path, data);
    else await writeFile(path, data);
    return path;
  }
  const blob = new Blob([data], { type: typeof data === 'string' ? 'application/json' : 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return suggestedName;
}

export interface OpenedFile {
  name: string;
  /** Full path (Tauri only). */
  path?: string;
  text?: string;
  bytes?: Uint8Array<ArrayBuffer>;
}

/** Opens one file as text or bytes. Tauri: open dialog. Browser: file input. Null if cancelled. */
export async function openFile(as: 'text' | 'bytes', filters: FileFilter[] = []): Promise<OpenedFile | null> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { readFile, readTextFile } = await import('@tauri-apps/plugin-fs');
    const path = await open({ multiple: false, directory: false, filters });
    if (!path || Array.isArray(path)) return null;
    const name = path.split(/[\\/]/).pop() || path;
    return as === 'text' ? { name, path, text: await readTextFile(path) } : { name, path, bytes: (await readFile(path)) as Uint8Array<ArrayBuffer> };
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = filters.flatMap((f) => f.extensions.map((e) => `.${e}`)).join(',');
    let done = false;
    let attachTimer: ReturnType<typeof setTimeout> | null = null;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = (v: OpenedFile | null | Error) => {
      if (done) return;
      done = true;
      if (attachTimer !== null) { clearTimeout(attachTimer); attachTimer = null; }
      if (focusTimer !== null) { clearTimeout(focusTimer); focusTimer = null; }
      window.removeEventListener('focus', onFocus);
      if (v instanceof Error) reject(v);
      else resolve(v);
    };
    // Not every browser fires `cancel`. The window gets focus back when the picker closes; `change`
    // follows shortly after if a file was chosen, so only a still empty input counts as cancelled.
    const onFocus = () => {
      if (focusTimer !== null) clearTimeout(focusTimer);
      focusTimer = setTimeout(() => { focusTimer = null; if (!input.files?.length) finish(null); }, 500);
    };
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return finish(null);
      try {
        finish(as === 'text' ? { name: file.name, text: await file.text() } : { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
      } catch {
        finish(new Error(`Die Datei ${file.name} ließ sich nicht lesen.`));
      }
    };
    input.oncancel = () => finish(null);
    input.click();
    // Registered after click(): the picker opening blurs the window first.
    attachTimer = setTimeout(() => { attachTimer = null; if (!done) window.addEventListener('focus', onFocus); }, 0);
  });
}

const KEY_STORE = 'synth-studio:anthropic-key';

/** Where the credential comes from. 'env' (Tauri, ANTHROPIC_API_KEY or CLAUDE_CODE_OAUTH_TOKEN) can't be deleted from the app. */
export type ApiKeySource = 'file' | 'env' | 'local';

export interface StoredCredential {
  value: string;
  source: ApiKeySource;
  envVar?: string;
}

/**
 * Anthropic API key or Claude setup token, raw. Tauri: stored by the Rust side in the app config dir
 * (0600), env fallback ANTHROPIC_API_KEY, then CLAUDE_CODE_OAUTH_TOKEN. Browser: localStorage (dev
 * only, visible to any script on the page).
 */
export async function getStoredCredential(): Promise<StoredCredential | null> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const c = await invoke<{ value: string; source: 'file' | 'env'; envVar: string | null } | null>('get_credential');
    return c ? { value: c.value, source: c.source, ...(c.envVar ? { envVar: c.envVar } : {}) } : null;
  }
  try {
    const value = localStorage.getItem(KEY_STORE);
    return value ? { value, source: 'local' } : null;
  } catch { return null; }
}

/** Empty string deletes the stored key or token. */
export async function setApiKey(key: string): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_api_key', { key });
    return;
  }
  try {
    if (key.trim()) localStorage.setItem(KEY_STORE, key.trim());
    else localStorage.removeItem(KEY_STORE);
  } catch { /* storage blocked */ }
}

type NativeFetchEvent =
  | { kind: 'head'; status: number; headers: [string, string][] }
  | { kind: 'chunk'; data: number[] }
  | { kind: 'end' }
  | { kind: 'error'; message: string };

// Random start: after a webview reload the Rust side may still hold ids from before.
let nextFetchId = Math.floor(Math.random() * 2 ** 30);

const abortError = () => new DOMException('Der Aufruf wurde abgebrochen.', 'AbortError');

/**
 * `fetch` for the Anthropic API through the Rust side (Tauri only): no CORS, the response body
 * streams in chunks. Only https://api.anthropic.com/ is allowed there.
 */
export async function nativeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { Channel, invoke } = await import('@tauri-apps/api/core');
  const url = input instanceof Request ? input.url : String(input);
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  const headers = [...new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))];
  const body = init?.body != null
    ? (typeof init.body === 'string' ? init.body : await new Response(init.body).text())
    : (input instanceof Request && input.body ? await input.clone().text() : undefined);
  const signal = init?.signal ?? (input instanceof Request ? input.signal : null);
  if (signal?.aborted) throw abortError();
  const id = nextFetchId++;

  return new Promise<Response>((resolve, reject) => {
    let controller: ReadableStreamDefaultController<Uint8Array<ArrayBuffer>> | null = null;
    let head = false;
    let done = false;
    const cancel = () => { void invoke('anthropic_fetch_cancel', { id }).catch(() => {}); };
    const finish = () => { done = true; signal?.removeEventListener('abort', onAbort); };
    const fail = (err: unknown) => {
      if (done) return;
      finish();
      if (head) controller?.error(err);
      else reject(err);
    };
    const onAbort = () => { cancel(); fail(abortError()); };
    signal?.addEventListener('abort', onAbort, { once: true });

    const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
      start(c) { controller = c; },
      cancel() { if (!done) { finish(); cancel(); } },
    });
    const channel = new Channel<NativeFetchEvent>();
    channel.onmessage = (ev) => {
      if (done) return;
      if (ev.kind === 'head') {
        const empty = ev.status === 204 || ev.status === 304;
        try {
          const res = new Response(empty ? null : stream, { status: ev.status, headers: ev.headers });
          head = true;
          resolve(res);
        } catch (err) {
          cancel();
          fail(err);
        }
      } else if (ev.kind === 'chunk') {
        controller?.enqueue(new Uint8Array(ev.data));
      } else if (ev.kind === 'end') {
        finish();
        controller?.close();
      } else {
        fail(new TypeError(ev.message));
      }
    };
    invoke('anthropic_fetch', { id, url, method, headers, body, onEvent: channel }).catch((e) => fail(new TypeError(String(e))));
  });
}
