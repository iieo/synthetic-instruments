/**
 * Keyboard shortcut registry: the one source for key handling, Kbd hints in tooltips and menus,
 * the command line and the shortcut overview. Global entries run the command with the same id
 * (shell/commands.tsx) from the handler in AppShell; editor entries are handled by the focused
 * editor with `matches(e, id)`.
 */

export type ShortcutScope = 'global' | 'pianoRoll' | 'playlist' | 'channelRack' | 'mixer';

export const SHORTCUT_GROUPS = [
  'Datei', 'Bearbeiten', 'Wiedergabe', 'Ansicht', 'KI', 'Hilfe', 'Piano Roll', 'Playlist', 'Channel Rack', 'Mixer',
] as const;
export type ShortcutGroup = (typeof SHORTCUT_GROUPS)[number];

export interface KeyCombo {
  /** KeyboardEvent.key, lower case for letters ('s', 'F5', 'Delete', 'ArrowUp', ' ', '/', '+'). */
  key: string;
  /** Cmd on macOS, Ctrl elsewhere. */
  mod?: boolean;
  /** The real Control key on every platform (Cmd+M minimises on macOS). */
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  /** Also matches with any Shift state; symbols like '?' and '/' need Shift on some layouts. */
  anyShift?: boolean;
}

export interface Shortcut {
  id: string;
  label: string;
  group: ShortcutGroup;
  scope: ShortcutScope;
  keys: KeyCombo[];
  /** Fires while a text field has focus. */
  whileTyping?: boolean;
  /** Extra text in the overview. */
  note?: string;
  /** Listed only, handled by the editor's pointer code or a menu (e.g. mouse gestures). */
  display?: string;
}

const mod = (key: string, more: Omit<KeyCombo, 'key' | 'mod'> = {}): KeyCombo => ({ key, mod: true, ...more });
const k = (key: string, more: Omit<KeyCombo, 'key'> = {}): KeyCombo => ({ key, ...more });
const DEL = [k('Delete'), k('Backspace')];

export const SHORTCUTS: Shortcut[] = [
  { id: 'file:new', label: 'Neues Projekt', group: 'Datei', scope: 'global', keys: [mod('n')], note: 'Im Browser belegt Chrome dieses Kürzel selbst.' },
  { id: 'file:open', label: 'Projekt öffnen', group: 'Datei', scope: 'global', keys: [mod('o')] },
  { id: 'file:save', label: 'Projekt speichern', group: 'Datei', scope: 'global', keys: [mod('s')], whileTyping: true },
  { id: 'file:saveAs', label: 'Speichern unter', group: 'Datei', scope: 'global', keys: [mod('s', { shift: true })], whileTyping: true },
  { id: 'file:wav', label: 'Als WAV exportieren', group: 'Datei', scope: 'global', keys: [mod('e')] },

  { id: 'undo', label: 'Rückgängig', group: 'Bearbeiten', scope: 'global', keys: [mod('z')] },
  { id: 'redo', label: 'Wiederholen', group: 'Bearbeiten', scope: 'global', keys: [mod('z', { shift: true }), mod('y')] },

  { id: 'play', label: 'Abspielen / Anhalten', group: 'Wiedergabe', scope: 'global', keys: [k(' ')], note: 'Wirkt überall außer in Textfeldern.' },
  { id: 'stop', label: 'Stopp und zum Anfang', group: 'Wiedergabe', scope: 'global', keys: [k('Home')] },
  { id: 'record', label: 'Aufnahme scharf schalten', group: 'Wiedergabe', scope: 'global', keys: [k('r')] },
  { id: 'metronome', label: 'Metronom ein/aus', group: 'Wiedergabe', scope: 'global', keys: [k('m', { ctrl: true })] },
  { id: 'mode:toggle', label: 'Pattern / Song umschalten', group: 'Wiedergabe', scope: 'global', keys: [k('l')] },

  { id: 'view:playlist', label: 'Playlist', group: 'Ansicht', scope: 'global', keys: [k('F5')] },
  { id: 'view:channelRack', label: 'Channel Rack', group: 'Ansicht', scope: 'global', keys: [k('F6')] },
  { id: 'view:pianoRoll', label: 'Piano Roll', group: 'Ansicht', scope: 'global', keys: [k('F7')] },
  { id: 'view:lyrics', label: 'Songtext & Teleprompter', group: 'Ansicht', scope: 'global', keys: [k('F10')] },
  { id: 'view:mixer', label: 'Mixer ein/aus', group: 'Ansicht', scope: 'global', keys: [k('F9')] },
  { id: 'view:zoomIn', label: 'Editor vergrößern', group: 'Ansicht', scope: 'global', keys: [mod('+', { anyShift: true }), mod('=', { anyShift: true })], note: 'Im fokussierten Editor, nicht die Seite.' },
  { id: 'view:zoomOut', label: 'Editor verkleinern', group: 'Ansicht', scope: 'global', keys: [mod('-')] },
  { id: 'view:zoomReset', label: 'Editor-Zoom zurücksetzen', group: 'Ansicht', scope: 'global', keys: [mod('0')] },

  { id: 'ai:sidebar', label: 'KI-Seitenleiste ein/aus', group: 'KI', scope: 'global', keys: [k('F8')] },
  { id: 'ai:command', label: 'Kommandozeile', group: 'KI', scope: 'global', keys: [mod('k')], whileTyping: true },
  { id: 'ai:focus', label: 'Nachricht an die KI schreiben', group: 'KI', scope: 'global', keys: [mod('l')] },
  { id: 'ai:inline', label: 'KI an der Auswahl', group: 'KI', scope: 'global', keys: [mod('i')] },

  { id: 'help:shortcuts', label: 'Tastenkürzel anzeigen', group: 'Hilfe', scope: 'global', keys: [mod('/', { anyShift: true }), k('?', { anyShift: true })] },

  { id: 'pr:selectAll', label: 'Alle Noten auswählen', group: 'Piano Roll', scope: 'pianoRoll', keys: [mod('a')] },
  { id: 'pr:copy', label: 'Kopieren', group: 'Piano Roll', scope: 'pianoRoll', keys: [mod('c')] },
  { id: 'pr:cut', label: 'Ausschneiden', group: 'Piano Roll', scope: 'pianoRoll', keys: [mod('x')] },
  { id: 'pr:paste', label: 'Einfügen', group: 'Piano Roll', scope: 'pianoRoll', keys: [mod('v')], note: 'An der Abspielposition, nach der Auswahl oder am Klick ins Lineal.' },
  { id: 'pr:duplicate', label: 'Duplizieren', group: 'Piano Roll', scope: 'pianoRoll', keys: [mod('d'), mod('b')] },
  { id: 'pr:delete', label: 'Auswahl löschen', group: 'Piano Roll', scope: 'pianoRoll', keys: DEL },
  { id: 'pr:deselect', label: 'Auswahl aufheben', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('Escape')] },
  { id: 'pr:quantize', label: 'Quantisieren', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('q', { ctrl: true })] },
  { id: 'pr:transpose', label: 'Transponieren', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('ArrowUp'), k('ArrowDown')], note: 'Umschalt: eine Oktave' },
  { id: 'pr:octave', label: 'Oktave transponieren', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('ArrowUp', { shift: true }), k('ArrowDown', { shift: true })] },
  { id: 'pr:shift', label: 'Verschieben um ein Raster', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('ArrowLeft'), k('ArrowRight')] },
  { id: 'pr:shiftBar', label: 'Verschieben um einen Takt', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('ArrowLeft', { shift: true }), k('ArrowRight', { shift: true })] },
  { id: 'pr:slide', label: 'Slide umschalten', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('s')] },
  { id: 'pr:mute', label: 'Auswahl stumm', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('m', { alt: true })] },
  { id: 'pr:tool:draw', label: 'Werkzeug Stift', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('p')] },
  { id: 'pr:tool:paint', label: 'Werkzeug Pinsel', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('b')] },
  { id: 'pr:tool:select', label: 'Werkzeug Auswahl', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('e')] },
  { id: 'pr:tool:delete', label: 'Werkzeug Löschen', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('d')] },
  { id: 'pr:tool:mute', label: 'Werkzeug Stumm', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('t')] },
  { id: 'pr:tool:slice', label: 'Werkzeug Schneiden', group: 'Piano Roll', scope: 'pianoRoll', keys: [k('c')] },
  { id: 'pr:menu', label: 'Kontextmenü an der Note', group: 'Piano Roll', scope: 'pianoRoll', keys: [], display: 'Rechtsklick', note: 'Rechtsklick und Ziehen löscht wie bisher.' },
  { id: 'pr:ai', label: 'KI-Menü', group: 'Piano Roll', scope: 'pianoRoll', keys: [], display: 'Alt+Rechtsklick' },

  { id: 'pl:selectAll', label: 'Alle Clips auswählen', group: 'Playlist', scope: 'playlist', keys: [mod('a')] },
  { id: 'pl:copy', label: 'Kopieren', group: 'Playlist', scope: 'playlist', keys: [mod('c')] },
  { id: 'pl:cut', label: 'Ausschneiden', group: 'Playlist', scope: 'playlist', keys: [mod('x')] },
  { id: 'pl:paste', label: 'Einfügen', group: 'Playlist', scope: 'playlist', keys: [mod('v')], note: 'An der Abspielposition oder nach der Auswahl.' },
  { id: 'pl:duplicate', label: 'Duplizieren', group: 'Playlist', scope: 'playlist', keys: [mod('d'), mod('b')] },
  { id: 'pl:delete', label: 'Auswahl löschen', group: 'Playlist', scope: 'playlist', keys: DEL },
  { id: 'pl:deselect', label: 'Auswahl aufheben', group: 'Playlist', scope: 'playlist', keys: [k('Escape')] },
  { id: 'pl:mute', label: 'Auswahl stumm', group: 'Playlist', scope: 'playlist', keys: [k('m')] },
  { id: 'pl:shift', label: 'Verschieben um ein Raster', group: 'Playlist', scope: 'playlist', keys: [k('ArrowLeft'), k('ArrowRight')] },
  { id: 'pl:shiftBar', label: 'Verschieben um einen Takt', group: 'Playlist', scope: 'playlist', keys: [k('ArrowLeft', { shift: true }), k('ArrowRight', { shift: true })] },
  { id: 'pl:track', label: 'Auf die Spur darüber / darunter', group: 'Playlist', scope: 'playlist', keys: [k('ArrowUp'), k('ArrowDown')] },
  { id: 'pl:tool:draw', label: 'Werkzeug Zeichnen', group: 'Playlist', scope: 'playlist', keys: [k('p')] },
  { id: 'pl:tool:select', label: 'Werkzeug Auswahl', group: 'Playlist', scope: 'playlist', keys: [k('e')] },
  { id: 'pl:tool:mute', label: 'Werkzeug Stumm', group: 'Playlist', scope: 'playlist', keys: [k('t')] },
  { id: 'pl:tool:delete', label: 'Werkzeug Löschen', group: 'Playlist', scope: 'playlist', keys: [k('d')] },
  { id: 'pl:menu', label: 'Kontextmenü an Clip, Fläche oder Lineal', group: 'Playlist', scope: 'playlist', keys: [], display: 'Rechtsklick' },

  { id: 'cr:select', label: 'Channel darüber / darunter wählen', group: 'Channel Rack', scope: 'channelRack', keys: [k('ArrowUp'), k('ArrowDown')] },
  { id: 'cr:move', label: 'Channel verschieben', group: 'Channel Rack', scope: 'channelRack', keys: [k('ArrowUp', { alt: true }), k('ArrowDown', { alt: true })] },
  { id: 'cr:rotate', label: 'Steps rotieren', group: 'Channel Rack', scope: 'channelRack', keys: [k('ArrowLeft', { shift: true }), k('ArrowRight', { shift: true })] },
  { id: 'cr:clear', label: 'Steps leeren', group: 'Channel Rack', scope: 'channelRack', keys: [k('Delete', { alt: true }), k('Backspace', { alt: true })] },
  { id: 'cr:clone', label: 'Channel klonen', group: 'Channel Rack', scope: 'channelRack', keys: [mod('d')] },
  { id: 'cr:delete', label: 'Channel löschen', group: 'Channel Rack', scope: 'channelRack', keys: DEL, note: 'Mit Rückfrage.' },
  { id: 'cr:pianoRoll', label: 'In Piano Roll öffnen', group: 'Channel Rack', scope: 'channelRack', keys: [k('Enter')] },

  { id: 'mx:select', label: 'Spur links / rechts wählen', group: 'Mixer', scope: 'mixer', keys: [k('ArrowLeft'), k('ArrowRight')] },
  { id: 'mx:mute', label: 'Gewählte Spur stumm', group: 'Mixer', scope: 'mixer', keys: [k('m')] },
  { id: 'mx:solo', label: 'Gewählte Spur solo', group: 'Mixer', scope: 'mixer', keys: [k('s')] },
];

const byId = new Map(SHORTCUTS.map((s) => [s.id, s]));
export const getShortcut = (id: string) => byId.get(id);

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const NAMES_MAC: Record<string, string> = {
  ' ': 'Leertaste', Delete: '⌦', Backspace: '⌫', Escape: 'Esc', Enter: '↩', Home: 'Pos1',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};
const NAMES_PC: Record<string, string> = {
  ' ': 'Leertaste', Delete: 'Entf', Backspace: 'Rück', Escape: 'Esc', Enter: 'Eingabe', Home: 'Pos1',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};

/** Display text of one combination, e.g. "⌘⇧S" on macOS, "Strg+Umschalt+S" elsewhere. */
export function formatCombo(c: KeyCombo): string {
  const mac = isMac();
  const name = (mac ? NAMES_MAC : NAMES_PC)[c.key] ?? (c.key.length === 1 ? c.key.toUpperCase() : c.key);
  if (mac) return `${c.ctrl ? '⌃' : ''}${c.alt ? '⌥' : ''}${c.shift ? '⇧' : ''}${c.mod ? '⌘' : ''}${name}`;
  const parts = [c.mod || c.ctrl ? 'Strg' : '', c.alt ? 'Alt' : '', c.shift ? 'Umschalt' : '', name].filter(Boolean);
  return parts.join('+');
}

/** Display text of a shortcut (first combination), or '' if unknown. */
export function kbd(id: string): string {
  const s = byId.get(id);
  if (!s) return '';
  return s.keys[0] ? formatCombo(s.keys[0]) : s.display ?? '';
}

/** All combinations of a shortcut, for the overview. */
export function kbdAll(id: string): string[] {
  const s = byId.get(id);
  if (!s) return [];
  return s.keys.length ? s.keys.map(formatCombo) : s.display ? [s.display] : [];
}

type KeyEventLike = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>;

function comboMatches(c: KeyCombo, e: KeyEventLike): boolean {
  const mac = isMac();
  const modDown = mac ? e.metaKey : e.ctrlKey;
  const ctrlDown = e.ctrlKey;
  if (c.ctrl) {
    if (!ctrlDown || (mac && e.metaKey)) return false;
  } else if (c.mod) {
    if (!modDown || (mac && e.ctrlKey)) return false;
  } else if (e.metaKey || e.ctrlKey) return false;
  if (!!c.alt !== e.altKey) return false;
  if (!c.anyShift && !!c.shift !== e.shiftKey) return false;
  const want = c.key.length === 1 ? c.key.toLowerCase() : c.key;
  const got = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (got === want) return true;
  // Alt (macOS Option) changes e.key into a special character; fall back to the physical key.
  if (e.altKey) {
    if (/^[a-z]$/.test(want)) return e.code === `Key${want.toUpperCase()}`;
    if (/^[0-9]$/.test(want)) return e.code === `Digit${want}`;
  }
  return false;
}

/** Whether a key event matches the shortcut `id`. */
export function matches(e: KeyEventLike, id: string): boolean {
  const s = byId.get(id);
  return !!s && s.keys.some((c) => comboMatches(c, e));
}

/** First shortcut of `scope` that matches the event. */
export function findShortcut(e: KeyEventLike, scope: ShortcutScope): Shortcut | undefined {
  return SHORTCUTS.find((s) => s.scope === scope && s.keys.some((c) => comboMatches(c, e)));
}

const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file', 'image']);

/** A field that takes typed text: there, keys type instead of triggering shortcuts. */
export function isTextInput(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable || t.tagName === 'TEXTAREA') return true;
  if (t instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(t.type);
  return false;
}

/** Editors register their zoom here; Cmd/Ctrl +, - and 0 call the focused (or last active) editor. */
type Zoom = (dir: 1 | -1 | 0) => void;
const zoomHandlers = new Map<string, Zoom>();
export function registerEditorZoom(editor: string, fn: Zoom): () => void {
  zoomHandlers.set(editor, fn);
  return () => { if (zoomHandlers.get(editor) === fn) zoomHandlers.delete(editor); };
}
export function zoomEditor(editor: string | null | undefined, dir: 1 | -1 | 0): boolean {
  const fn = editor ? zoomHandlers.get(editor) : undefined;
  if (!fn) return false;
  fn(dir);
  return true;
}

/** Id of the editor that holds the keyboard focus (its root carries `data-editor`). */
export function focusedEditor(): string | null {
  const el = typeof document !== 'undefined' ? document.activeElement : null;
  return (el instanceof HTMLElement && el.closest<HTMLElement>('[data-editor]')?.dataset.editor) || null;
}
