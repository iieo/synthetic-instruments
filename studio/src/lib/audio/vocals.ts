import { keyToPc } from '../beatgen/theory';
import { resolveLineBars, type SongLyrics } from '../music/lyrics';
import { MASTER_ID, type FxSlot, type Id, type KeyScale, type MixerTrack, type Project, type ProjectKey } from '../model/types';
import { useStudio } from '../store';
import { getFx } from './fx/registry';
import { isKeyScale, KEY_SCALE_STEPS } from './keys';

export { isKeyScale, KEY_NAMES, KEY_SCALE_NAMES, KEY_SCALE_STEPS, keyLabel } from './keys';

// ---------- keys ----------

/** "A", "F#", "Bb", also German "H", "Fis", "Es". Throws with a German message. */
export function parseKeyRoot(name: string): number {
  const s = name.trim();
  const de = /^([A-Ha-h])(is|es|s)$/i.exec(s);
  if (de) {
    const letter = de[1].toLowerCase() === 'h' ? 'B' : de[1].toUpperCase();
    return keyToPc(letter + (de[2].toLowerCase() === 'is' ? '#' : 'b'));
  }
  return keyToPc(s);
}

/** Autotune `scale` index per key scale (AUTOTUNE_SCALES in fx/builtin/autotune.ts); missing ones go through the custom note mask. */
const AUTOTUNE_SCALE_INDEX: Partial<Record<KeyScale, number>> = {
  chromatic: 0, major: 1, minor: 2, harmonicMinor: 3, melodicMinor: 4, pentatonicMajor: 5, pentatonicMinor: 6,
  blues: 7, dorian: 8, mixolydian: 9,
};
const CUSTOM_SCALE = 10;

/** key, scale and n0..n11 of the autotune effect for a project key; null = chromatic. */
export function autotuneKeyParams(key: ProjectKey | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  const idx = key ? AUTOTUNE_SCALE_INDEX[key.scale] : 0;
  out.key = key?.root ?? 0;
  out.scale = idx ?? CUSTOM_SCALE;
  const custom = key && idx === undefined ? new Set(KEY_SCALE_STEPS[key.scale].map((s) => (s + key.root) % 12)) : null;
  // n<i> is the absolute pitch class: 0 follows the scale, 1 forces on, 2 forces off.
  for (let i = 0; i < 12; i++) out[`n${i}`] = custom ? (custom.has(i) ? 1 : 0) : 0;
  return out;
}

// ---------- styles ----------

export type VocalStyle = 'natürlich' | 'pop' | 'hard-tune' | 'aus';

export interface VocalStyleInfo {
  id: VocalStyle;
  name: string;
  description: string;
  /** Autotune retune speed and humanize; null = no autotune. */
  tune: { speed: number; humanize: number } | null;
  /** Send level to the vocal FX bus. */
  send: number;
}

export const VOCAL_STYLES: VocalStyleInfo[] = [
  { id: 'natürlich', name: 'Natürlich', description: 'Sanftes Autotune mit langsamem Retune, die Stimme bleibt menschlich.', tune: { speed: 80, humanize: 60 }, send: 0.22 },
  { id: 'pop', name: 'Pop', description: 'Deutlich gerade Töne, Übergänge bleiben weich.', tune: { speed: 30, humanize: 25 }, send: 0.25 },
  { id: 'hard-tune', name: 'Hard-Tune', description: 'Sofortiger Retune wie bei T-Pain oder Trap, hörbarer Effekt.', tune: { speed: 0, humanize: 0 }, send: 0.18 },
  { id: 'aus', name: 'Ohne Autotune', description: 'Nur Aufbereitung: Gate, EQ, Kompressor und Hall.', tune: null, send: 0.22 },
];

export function parseVocalStyle(s: string): VocalStyle {
  const n = s.trim().toLowerCase().replace(/ue/g, 'ü');
  const alias: Record<string, VocalStyle> = {
    'natürlich': 'natürlich', natural: 'natürlich', sanft: 'natürlich', soft: 'natürlich', pop: 'pop', mittel: 'pop',
    'hard-tune': 'hard-tune', hardtune: 'hard-tune', hard: 'hard-tune', hart: 'hard-tune', trap: 'hard-tune', 't-pain': 'hard-tune',
    aus: 'aus', off: 'aus', ohne: 'aus', none: 'aus',
  };
  const v = alias[n];
  if (!v) throw new Error(`Unbekannter Stil "${s}". Erlaubt: ${VOCAL_STYLES.map((x) => x.id).join(', ')}`);
  return v;
}

/** Autotune strength 0..100 (100 = hard tune) as retune speed in ms and humanize in %. */
export function strengthToTune(strength: number): { speed: number; humanize: number } {
  const s = Math.max(0, Math.min(100, strength)) / 100;
  return { speed: Math.round(150 * (1 - s) ** 1.5), humanize: Math.round(80 * (1 - s)) };
}

/** Inverse of strengthToTune for display (from the retune speed). */
export function tuneToStrength(speed: number): number {
  return Math.round(100 * (1 - Math.min(1, Math.max(0, speed) / 150) ** (1 / 1.5)));
}

// ---------- tracks ----------

/** Extra param id on slots created here; a new setup replaces exactly these slots. */
export const VOCAL_MARK = 'vocalChain';
export const VOCAL_BUS_MARK = 'vocalBus';
export const VOCAL_COLOR = '#ec4899';
const BUS_NAME = 'Gesang FX';

const norm = (s: string) => s.trim().toLowerCase();

/** An insert nobody uses yet: default name, no effects, sends, routing or recordings. */
function isFreeInsert(p: Project, t: MixerTrack): boolean {
  if (t.id === MASTER_ID || !/^Insert \d+$/.test(t.name) || t.fx.length || t.sends.length || t.armed) return false;
  if (p.channels.some((c) => c.mixerTrack === t.id)) return false;
  if (p.playlist.clips.some((c) => c.kind === 'audio' && c.mixerTrack === t.id)) return false;
  return !p.mixer.tracks.some((o) => o.id !== t.id && (o.output === t.id || o.sends.some((s) => s.targetId === t.id)));
}

function claimMixerTrack(name: string, find: (t: MixerTrack) => boolean): { id: Id; created: boolean } {
  const st = useStudio.getState();
  const p = st.project;
  const existing = p.mixer.tracks.find((t) => t.id !== MASTER_ID && find(t));
  if (existing) return { id: existing.id, created: false };
  const free = p.mixer.tracks.find((t) => isFreeInsert(p, t));
  const id = free?.id ?? st.addMixerTrack(name);
  st.updateMixerTrack(id, { name, color: VOCAL_COLOR, output: MASTER_ID });
  return { id, created: true };
}

/** Splits a take that ran past the loop end into passes: [start, end) ticks and the offset into the audio. */
export function takePasses(start: number, total: number, range: [number, number] | null, minTicks: number): { start: number; length: number; offset: number }[] {
  if (!range || start >= range[1] || start + total <= range[1] || range[1] - range[0] <= 0) return [{ start, length: total, offset: 0 }];
  const out: { start: number; length: number; offset: number }[] = [];
  let offset = 0, s = start;
  while (offset < total) {
    const len = Math.min(range[1] - s, total - offset);
    // A last pass of a few ticks is only the Stop press after the loop jump.
    if (len >= minTicks || out.length === 0) out.push({ start: s, length: len, offset });
    offset += range[1] - s;
    s = range[0];
  }
  return out;
}

// ---------- take window ----------

export interface CaptureWindow {
  /** Context time the recorder starts. */
  captureFrom: number;
  /** Context time where the clip begins (song tick `tick`). */
  time: number;
  tick: number;
  /** Context time where the clip ends (punch out); null = at Stop. */
  until: number | null;
}

/**
 * What a take keeps. `start`: song tick `tick` sounds at context time `time`, the recorder may start at
 * `captureFrom` (count-in). With a punch range [from, to) only that range becomes the clip; null when
 * playback starts at or behind its end. `range` is the transport's loop: a punch never runs past its end.
 */
export function captureWindow(
  start: { time: number; tick: number; spt: number; captureFrom: number },
  punch: [number, number] | null,
  range: [number, number],
): CaptureWindow | null {
  if (!punch) return { captureFrom: start.captureFrom, time: start.time, tick: start.tick, until: null };
  const from = Math.max(punch[0], start.tick);
  const to = Math.min(punch[1], range[1]);
  if (from >= to) return null;
  const time = start.time + (from - start.tick) * start.spt;
  return { captureFrom: time, time, tick: from, until: start.time + (to - start.tick) * start.spt };
}

/**
 * Frames of the captured audio that belong to the clip: a sample captured at context time c is song
 * time c - latency, so everything before `time + latency` is skipped; a punch out cuts at `until`.
 */
export function takeSpan(firstFrame: number, totalFrames: number, time: number, latency: number, sr: number, until: number | null): { skip: number; frames: number } {
  const skip = Math.max(0, Math.round((time + latency) * sr) - firstFrame);
  let frames = totalFrames - skip;
  if (until !== null) frames = Math.min(frames, Math.round((until - time) * sr));
  return { skip, frames: Math.max(0, frames) };
}

/** Song parts from the lyrics as bar ranges [from, to) (1-based), for "record only this part". */
export function sectionBars(lyrics: SongLyrics | null | undefined): { name: string; from: number; to: number }[] {
  if (!lyrics) return [];
  const lines = resolveLineBars(lyrics);
  return lyrics.sections.flatMap((sec) => {
    const own = lines.filter((l) => l.section === sec);
    const from = sec.startBar && sec.startBar > 0 ? sec.startBar : own[0]?.startBar;
    if (!from) return [];
    const to = sec.bars && sec.bars > 0 ? from + sec.bars : Math.max(from + 1, ...own.map((l) => l.startBar + l.bars));
    return [{ name: sec.name, from, to }];
  });
}

/** "Takt 9 bis 17" for a tick range, German decimals. */
export function barRange(start: number, end: number, barTicks: number): string {
  const f = (t: number) => (Math.round((t / barTicks + 1) * 100) / 100).toLocaleString('de-DE');
  return `Takt ${f(start)} bis ${f(end)}`;
}

let recordTrackHint: Id | null = null;

/** Playlist track recordings go to: the one set up last, else one named like the armed mixer track. */
export function recordingPlaylistTrack(project: Project, armedMixerTrack: Id): Id | null {
  if (recordTrackHint && project.playlist.tracks.some((t) => t.id === recordTrackHint)) return recordTrackHint;
  const mt = project.mixer.tracks.find((t) => t.id === armedMixerTrack);
  if (!mt || mt.id === MASTER_ID) return null;
  return project.playlist.tracks.find((t) => norm(t.name) === norm(mt.name))?.id ?? null;
}

export function setRecordingPlaylistTrack(id: Id | null): void {
  recordTrackHint = id;
}

/**
 * Where a take goes, inside the caller's batch: the mixer track it plays into (master is replaced by a
 * mixer track "Aufnahme", armed) and its playlist track (found by recordingPlaylistTrack, else an empty
 * "Spur N" renamed, else a new track named like the mixer track).
 */
export function ensureRecordingTarget(mixerTrack: Id): { mixerTrack: Id; playlistTrack: Id } {
  const s = () => useStudio.getState();
  let mt = mixerTrack;
  if (mt === MASTER_ID || !s().project.mixer.tracks.some((t) => t.id === mt)) {
    mt = claimMixerTrack('Aufnahme', (t) => norm(t.name) === 'aufnahme').id;
    for (const t of s().project.mixer.tracks) if (t.armed && t.id !== mt) s().updateMixerTrack(t.id, { armed: false });
    s().updateMixerTrack(mt, { armed: true });
  }
  const found = recordingPlaylistTrack(s().project, mt);
  if (found) return { mixerTrack: mt, playlistTrack: found };
  const mixer = s().project.mixer.tracks.find((t) => t.id === mt)!;
  const pl = s().project.playlist;
  const empty = pl.tracks.find((t) => /^Spur \d+$/.test(t.name) && !pl.clips.some((c) => c.trackId === t.id));
  const id = empty?.id ?? s().addPlaylistTrack(mixer.name);
  s().updatePlaylistTrack(id, { name: mixer.name, color: mixer.color, mute: false });
  return { mixerTrack: mt, playlistTrack: id };
}

/** The mixer track with the vocal chain: armed, else named "Gesang", else any with a marked slot. */
export function findVocalTrack(project: Project, name = 'Gesang'): MixerTrack | undefined {
  const t = project.mixer.tracks;
  return t.find((x) => x.armed && x.id !== MASTER_ID && x.fx.some((f) => f.params[VOCAL_MARK] === 1))
    ?? t.find((x) => x.id !== MASTER_ID && norm(x.name) === norm(name))
    ?? t.find((x) => x.fx.some((f) => f.params[VOCAL_MARK] === 1));
}

export const autotuneSlot = (t: MixerTrack | undefined): FxSlot | undefined => t?.fx.find((f) => f.type === 'autotune');

/** Vocal or recorded audio lives here: vocal chain, autotune, a vocal name, armed, or audio clips routed to it. */
export function isVocalTrack(project: Project, t: MixerTrack): boolean {
  if (t.id === MASTER_ID) return false;
  if (t.armed || /gesang|vocal|stimme|vox/i.test(t.name)) return true;
  if (t.fx.some((f) => f.type === 'autotune' || f.params[VOCAL_MARK] === 1)) return true;
  return project.playlist.clips.some((c) => c.kind === 'audio' && c.mixerTrack === t.id);
}

// ---------- setup ----------

export interface SetupVocalOptions {
  style?: VocalStyle;
  /** undefined uses project.key; an explicit key also becomes project.key if the project had none. null = chromatic. */
  key?: ProjectKey | null;
  trackName?: string;
}

export interface SetupVocalResult {
  mixerTrackId: Id;
  playlistTrackId: Id;
  busId: Id | null;
  style: VocalStyle;
  key: ProjectKey | null;
  slots: { type: string; id: Id }[];
  created: string[];
}

const CHAIN = (style: VocalStyleInfo, key: ProjectKey | null): { type: string; params: Record<string, number>; enabled?: boolean }[] => [
  // Light expansion of the tail: room noise between phrases drops a little, like a soft gate.
  { type: 'transient', params: { attack: 10, sustain: -20, split: 120, drive: 0, output: 0 } },
  {
    type: 'eq',
    params: {
      b1On: 1, b1Type: 0, b1Freq: 90, b1Slope: 24,
      b2On: 0,
      b3On: 1, b3Type: 2, b3Freq: 300, b3Gain: -2, b3Q: 1,
      b4On: 0,
      b5On: 1, b5Type: 2, b5Freq: 4000, b5Gain: 2.5, b5Q: 0.8,
      b6On: 1, b6Type: 3, b6Freq: 10000, b6Gain: 1.5,
    },
  },
  ...(style.tune ? [{ type: 'autotune', params: { ...autotuneKeyParams(key), ...style.tune, formant: 1, h1: 0, h2: 0, h3: 0, dry: 100 } }] : []),
  { type: 'compressor', params: { threshold: -20, ratio: 3, attack: 8, release: 120, knee: 6, makeup: 3, scHpf: 100 } },
];

/**
 * One click vocal track, as ONE undo step: mixer track "Gesang" (reused, or a free insert, or new),
 * a playlist track of the same name as recording target, the track armed, a vocal chain
 * (soft gate, EQ with low cut and presence, autotune per style, compressor) and a send to a
 * "Gesang FX" bus with delay and reverb. A second call replaces only the slots it created.
 */
export function setupVocalTrack(opts: SetupVocalOptions = {}): SetupVocalResult {
  const st = useStudio.getState();
  const style = VOCAL_STYLES.find((s) => s.id === (opts.style ?? 'pop')) ?? VOCAL_STYLES[1];
  const name = opts.trackName?.trim() || 'Gesang';
  const created: string[] = [];
  const result = st.batch(`vocals:${name}`, (): SetupVocalResult => {
    const s = () => useStudio.getState();
    let key = opts.key === undefined ? s().project.key ?? null : opts.key;
    if (opts.key && !s().project.key) s().setProjectKey(opts.key);
    if (key && !isKeyScale(key.scale)) key = null;

    const mx = claimMixerTrack(name, (t) => norm(t.name) === norm(name));
    if (mx.created) created.push(`Mixer-Spur „${name}“`);
    for (const t of s().project.mixer.tracks) if (t.armed && t.id !== mx.id) s().updateMixerTrack(t.id, { armed: false });
    s().updateMixerTrack(mx.id, { armed: true, mute: false });

    const pl = s().project.playlist;
    let plId = pl.tracks.find((t) => norm(t.name) === norm(name))?.id;
    if (!plId) {
      const empty = pl.tracks.find((t) => /^Spur \d+$/.test(t.name) && !pl.clips.some((c) => c.trackId === t.id));
      plId = empty?.id ?? s().addPlaylistTrack(name);
      s().updatePlaylistTrack(plId, { name, color: VOCAL_COLOR, mute: false });
      created.push(`Playlist-Spur „${name}“`);
    }

    const track = s().project.mixer.tracks.find((t) => t.id === mx.id)!;
    for (const slot of track.fx) if (slot.params[VOCAL_MARK] === 1) s().removeFx(mx.id, slot.id);
    const slots: { type: string; id: Id }[] = [];
    for (const step of CHAIN(style, key)) {
      if (!getFx(step.type)) continue;
      const id = s().addFx(mx.id, step.type, { ...step.params, [VOCAL_MARK]: 1 });
      if (id) slots.push({ type: step.type, id });
    }

    let busId: Id | null = null;
    if (getFx('reverb')) {
      const bus = claimMixerTrack(BUS_NAME, (t) => norm(t.name) === norm(BUS_NAME) || t.fx.some((f) => f.params[VOCAL_BUS_MARK] === 1));
      busId = bus.id;
      if (bus.created) {
        created.push(`Bus „${BUS_NAME}“`);
        s().updateMixerTrack(bus.id, { volume: 0.8 });
        if (getFx('delay')) s().addFx(bus.id, 'delay', { sync: 4, feedback: 25, mode: 2, fbCut: 6000, fbLow: 300, dry: 100, wet: 22, [VOCAL_BUS_MARK]: 1 });
        s().addFx(bus.id, 'reverb', { size: 55, decay: 1.8, predelay: 25, damping: 7000, lowcut: 200, dry: 0, wet: 100, [VOCAL_BUS_MARK]: 1 });
      }
      s().setSend(mx.id, bus.id, style.send);
    }

    setRecordingPlaylistTrack(plId);
    return { mixerTrackId: mx.id, playlistTrackId: plId, busId, style: style.id, key, slots, created };
  });
  return result;
}

/**
 * Sets autotune on a track; adds the effect (after the EQ of a vocal chain, else at the end) when it
 * is missing. One undo step. `key` undefined keeps the slot's key, or uses project.key for a new slot.
 */
export function setAutotune(trackId: Id, opts: {
  tune?: { speed: number; humanize: number };
  key?: ProjectKey | null;
  harmonies?: number[];
  enabled?: boolean;
}): { slotId: Id; added: boolean } {
  const st = useStudio.getState();
  return st.batch(`autotune:${trackId}`, () => {
    const s = () => useStudio.getState();
    const track = s().project.mixer.tracks.find((t) => t.id === trackId);
    if (!track) throw new Error('Mixer-Spur gibt es nicht');
    let slot = autotuneSlot(track);
    let added = false;
    const params: Record<string, number> = {};
    if (opts.tune) Object.assign(params, opts.tune);
    if (opts.key !== undefined) Object.assign(params, autotuneKeyParams(opts.key));
    if (opts.harmonies) {
      const [h1 = 0, h2 = 0, h3 = 0] = opts.harmonies;
      Object.assign(params, { h1, h2, h3 });
    }
    if (!slot) {
      if (opts.key === undefined) Object.assign(params, autotuneKeyParams(s().project.key ?? null));
      const eqAt = track.fx.findIndex((f) => f.type === 'eq');
      const compAt = track.fx.findIndex((f) => f.type === 'compressor');
      const index = eqAt >= 0 ? eqAt + 1 : compAt >= 0 ? compAt : undefined;
      const marked = track.fx.some((f) => f.params[VOCAL_MARK] === 1);
      const id = s().addFx(trackId, 'autotune', { ...params, ...(marked ? { [VOCAL_MARK]: 1 } : {}) }, index);
      if (!id) throw new Error('Autotune konnte nicht angelegt werden');
      added = true;
      slot = s().project.mixer.tracks.find((t) => t.id === trackId)!.fx.find((f) => f.id === id)!;
    } else if (Object.keys(params).length) {
      s().setFxParams(trackId, slot.id, params, `autotune:${Date.now()}`);
    }
    if (opts.enabled !== undefined || added) s().updateFx(trackId, slot.id, { enabled: opts.enabled ?? true });
    else if (!slot.enabled && opts.tune) s().updateFx(trackId, slot.id, { enabled: true });
    return { slotId: slot.id, added };
  });
}
