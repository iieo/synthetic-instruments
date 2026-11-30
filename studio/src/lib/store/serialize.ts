import { createEmptyProject, emptyStep, newId } from '../model/defaults';
import { parseSongLyrics } from '../music/lyrics';
import { parseSongBrief } from '../music/seed';
import {
  KEY_SCALES, MASTER_ID, PROJECT_VERSION, type ProjectKey,
  type AudioAsset, type AutomationLane, type AutomationPoint, type Channel, type Clip, type FxSlot, type MixerSend,
  type MixerTrack, type Note, type Pattern, type PatternChannelData, type PlaylistTrack, type Project, type Step,
} from '../model/types';

export const PROJECT_FILE_EXT = 'synthproj';

export function serializeProject(project: Project): string {
  return JSON.stringify({ format: 'synth-studio', ...project }, null, 1);
}

type Raw = Record<string, unknown>;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null);
const objs = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(obj).filter((x): x is Raw => x !== null) : []);
const str = (v: unknown, def: string): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : def);
const id = (v: unknown, prefix: string): string => {
  const s = str(v, '');
  return s ? s : newId(prefix);
};
const num = (v: unknown, def: number, lo = -Infinity, hi = Infinity): number => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return def;
  const n = Number(v);
  return Number.isFinite(n) ? clamp(n, lo, hi) : def;
};
const int = (v: unknown, def: number, lo = -Infinity, hi = Infinity) => Math.round(num(v, def, lo, hi));
/** Optional number field: kept (clamped) if valid, removed otherwise. */
function optNum(o: Raw, key: string, lo: number, hi: number, round = false) {
  const n = num(o[key], NaN, lo, hi);
  if (Number.isNaN(n)) delete o[key];
  else o[key] = round ? Math.round(n) : n;
}
const numRecord = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(obj(v) ?? {})) {
    const n = num(x, NaN);
    if (!Number.isNaN(n)) out[k] = n;
  }
  return out;
};
const strRecord = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(obj(v) ?? {})) if (typeof x === 'string') out[k] = x;
  return out;
};
/** Drops entries whose id was already seen. */
const uniqueById = <T extends { id: string }>(list: T[]): T[] => {
  const seen = new Set<string>();
  return list.filter((x) => !seen.has(x.id) && !!seen.add(x.id));
};

function parseStep(s: Raw): Step {
  const out: Raw = { ...emptyStep(), ...s, on: s.on === true, velocity: num(s.velocity, 0.8, 0, 1) };
  optNum(out, 'pan', -1, 1);
  optNum(out, 'midi', 0, 127, true);
  optNum(out, 'fine', -100, 100);
  return out as unknown as Step;
}

function parseNote(n: Raw): Note {
  const out: Raw = {
    ...n,
    id: id(n.id, 'n'),
    start: int(n.start, 0, 0),
    length: int(n.length, 24, 1),
    midi: int(n.midi, 60, 0, 127),
    velocity: num(n.velocity, 0.8, 0, 1),
    pan: num(n.pan, 0, -1, 1),
  };
  if (out.pad !== undefined && typeof out.pad !== 'string') delete out.pad;
  for (const k of ['slide', 'mute']) if (out[k] !== undefined) out[k] = out[k] === true;
  optNum(out, 'fine', -100, 100);
  return out as unknown as Note;
}

function parsePattern(p: Raw, index: number, base: Pattern, channelIds: Set<string>): Pattern {
  // Split copies can be longer than MAX_PATTERN_STEPS (they keep their source's full length).
  const stepCount = int(p.stepCount, base.stepCount, 1, 8192);
  const data: Record<string, PatternChannelData> = {};
  for (const [chId, d] of Object.entries(obj(p.data) ?? {})) {
    const o = obj(d);
    if (!o || !channelIds.has(chId)) continue;
    const steps = objs(o.steps).slice(0, stepCount).map(parseStep);
    while (steps.length < stepCount) steps.push(emptyStep());
    data[chId] = { ...o, steps, notes: uniqueById(objs(o.notes).map(parseNote)) } as PatternChannelData;
  }
  const split = obj(p.splitOf);
  const splitOf = split && typeof split.pattern === 'string' && typeof split.channel === 'string' ? { pattern: split.pattern, channel: split.channel } : undefined;
  return {
    ...p,
    splitOf,
    id: id(p.id, 'pat'),
    name: str(p.name, `Pattern ${index + 1}`),
    color: str(p.color, base.color),
    stepCount,
    data,
  } as Pattern;
}

function parseChannel(c: Raw, mixerIds: Set<string>): Channel {
  const out: Raw = {
    ...c,
    id: id(c.id, 'ch'),
    name: str(c.name, str(c.instrumentId, 'Kanal')),
    color: str(c.color, '#64748b'),
    instrumentId: str(c.instrumentId, ''),
    options: strRecord(c.options),
    rootMidi: int(c.rootMidi, 60, 0, 127),
    volume: num(c.volume, 0.8, 0, 1.25),
    pan: num(c.pan, 0, -1, 1),
    mixerTrack: mixerIds.has(str(c.mixerTrack, '')) ? str(c.mixerTrack, '') : MASTER_ID,
    mute: c.mute === true,
    solo: c.solo === true,
    seed: num(c.seed, 1),
  };
  if (out.pad !== undefined && typeof out.pad !== 'string') delete out.pad;
  if (out.mono !== undefined) out.mono = out.mono === true;
  optNum(out, 'swing', 0, 1);
  optNum(out, 'cutGroup', 0, 64, true);
  return out as unknown as Channel;
}

function parseFx(f: Raw): FxSlot | null {
  if (typeof f.type !== 'string' || !f.type) return null;
  return { ...f, id: id(f.id, 'fx'), type: f.type, enabled: f.enabled !== false, mix: num(f.mix, 1, 0, 1), params: numRecord(f.params) } as FxSlot;
}

// Would routing from -> target create a loop? Same rule as the mixer slice.
function reaches(byId: Map<string, MixerTrack>, from: string, target: string, seen = new Set<string>()): boolean {
  if (from === target) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  const t = byId.get(from);
  if (!t || t.id === MASTER_ID) return false;
  return [t.output, ...t.sends.map((s) => s.targetId)].some((n) => reaches(byId, n, target, seen));
}

function parseMixer(raw: unknown, base: Project['mixer']): Project['mixer'] {
  const list = objs(obj(raw)?.tracks);
  if (list.length === 0) return base;
  const masterAt = list.findIndex((t) => t.id === MASTER_ID);
  if (masterAt < 0) list.unshift(base.tracks[0] as unknown as Raw);
  else list.unshift(...list.splice(masterAt, 1));
  const seen = new Set<string>();
  const pairs: [Raw, MixerTrack][] = [];
  list.forEach((t, i) => {
    const track = {
      ...t,
      id: id(t.id, 'mx'),
      name: str(t.name, i === 0 ? 'Master' : `Insert ${i}`),
      color: str(t.color, '#64748b'),
      volume: num(t.volume, 0.8, 0, 1.25),
      pan: num(t.pan, 0, -1, 1),
      mute: t.mute === true,
      solo: t.solo === true,
      output: MASTER_ID,
      sends: [],
      fx: uniqueById(objs(t.fx).map(parseFx).filter((f): f is FxSlot => f !== null)),
      ...(t.armed !== undefined ? { armed: t.armed === true } : {}),
    } as MixerTrack;
    if (seen.has(track.id)) return;
    seen.add(track.id);
    pairs.push([t, track]);
  });
  const byId = new Map(pairs.map(([, t]) => [t.id, t]));
  // Routing is added edge by edge. An edge that would close a loop or points to a missing track
  // falls back to master (output) or is dropped (send).
  for (const [r, t] of pairs) {
    if (t.id === MASTER_ID) continue;
    const out = str(r.output, MASTER_ID);
    if (byId.has(out) && !reaches(byId, out, t.id)) t.output = out;
    for (const s of objs(r.sends)) {
      const target = str(s.targetId, '');
      if (!byId.has(target) || t.sends.some((x) => x.targetId === target) || reaches(byId, target, t.id)) continue;
      t.sends.push({ ...s, targetId: target, amount: num(s.amount, 0, 0, 1) } as MixerSend);
    }
  }
  return { tracks: pairs.map(([, t]) => t) };
}

function parseClip(c: Raw, refs: { tracks: string[]; patterns: Set<string>; lanes: Set<string>; assets: Set<string>; mixer: Set<string> }): Clip | null {
  const common = {
    ...c,
    id: id(c.id, 'clip'),
    trackId: refs.tracks.includes(str(c.trackId, '')) ? str(c.trackId, '') : refs.tracks[0],
    start: int(c.start, 0, 0),
    length: int(c.length, 1, 1),
    offset: int(c.offset, 0, 0),
    ...(c.mute !== undefined ? { mute: c.mute === true } : {}),
  };
  const patternId = str(c.patternId, '');
  if (c.kind === 'pattern' && refs.patterns.has(patternId)) return { ...common, patternId } as Clip;
  const automationId = str(c.automationId, '');
  if (c.kind === 'automation' && refs.lanes.has(automationId)) return { ...common, automationId } as Clip;
  const assetId = str(c.assetId, '');
  if (c.kind === 'audio' && refs.assets.has(assetId)) {
    const mixerTrack = str(c.mixerTrack, MASTER_ID);
    return { ...common, assetId, gain: num(c.gain, 1, 0, 4), mixerTrack: refs.mixer.has(mixerTrack) ? mixerTrack : MASTER_ID } as Clip;
  }
  return null;
}

function parsePoint(p: Raw): AutomationPoint {
  const out: Raw = { ...p, tick: int(p.tick, 0, 0), value: num(p.value, 0) };
  if (out.curve !== 'linear' && out.curve !== 'hold') delete out.curve;
  return out as unknown as AutomationPoint;
}

function parseAssets(v: unknown): Record<string, AudioAsset> {
  const out: Record<string, AudioAsset> = {};
  for (const [key, x] of Object.entries(obj(v) ?? {})) {
    const a = obj(x);
    if (!a) continue;
    const asset: Raw = {
      ...a,
      id: key,
      name: str(a.name, key),
      sampleRate: num(a.sampleRate, 48000, 1),
      numChannels: int(a.numChannels, 1, 1, 32),
      frames: int(a.frames, 0, 0),
    };
    for (const k of ['wavBase64', 'path']) if (asset[k] !== undefined && typeof asset[k] !== 'string') delete asset[k];
    out[key] = asset as unknown as AudioAsset;
  }
  return out;
}

function parseKey(v: unknown): ProjectKey | null {
  const k = obj(v);
  const root = num(k?.root, NaN);
  if (!k || Number.isNaN(root) || !(KEY_SCALES as readonly unknown[]).includes(k.scale)) return null;
  return { root: ((Math.round(root) % 12) + 12) % 12, scale: k.scale as ProjectKey['scale'] };
}

function normalize(r: Raw): Project {
  const base = createEmptyProject();
  const mixer = parseMixer(r.mixer, base.mixer);
  const mixerIds = new Set(mixer.tracks.map((t) => t.id));
  const channels = uniqueById(objs(r.channels).map((c) => parseChannel(c, mixerIds)));
  const channelIds = new Set(channels.map((c) => c.id));
  let patterns = uniqueById(objs(r.patterns).map((p, i) => parsePattern(p, i, base.patterns[0], channelIds)));
  if (patterns.length === 0) patterns = base.patterns;
  const automations = uniqueById(objs(r.automations).map((a) => ({
    ...a,
    id: id(a.id, 'auto'),
    name: str(a.name, 'Automation'),
    target: str(a.target, ''),
    points: objs(a.points).map(parsePoint),
  }) as AutomationLane));
  const audioAssets = parseAssets(r.audioAssets);
  const pl = obj(r.playlist);
  let tracks = uniqueById(objs(pl?.tracks).map((t, i): PlaylistTrack => {
    const out: Raw = { ...t, id: id(t.id, 'trk'), name: str(t.name, `Spur ${i + 1}`), color: str(t.color, '#475569'), mute: t.mute === true };
    optNum(out, 'height', 16, 400, true);
    return out as unknown as PlaylistTrack;
  }));
  if (tracks.length === 0) tracks = base.playlist.tracks;
  const refs = {
    tracks: tracks.map((t) => t.id),
    patterns: new Set(patterns.map((p) => p.id)),
    lanes: new Set(automations.map((a) => a.id)),
    assets: new Set(Object.keys(audioAssets)),
    mixer: mixerIds,
  };
  const clips = uniqueById(objs(pl?.clips).map((c) => parseClip(c, refs)).filter((c): c is Clip => c !== null));
  const ts = obj(r.timeSig);
  const den = num(ts?.den, 4);
  return {
    id: id(r.id, 'prj'),
    version: PROJECT_VERSION,
    name: str(r.name, '').trim() || base.name,
    bpm: Math.round(num(r.bpm, base.bpm, 20, 400) * 100) / 100,
    timeSig: { num: int(ts?.num, 4, 1, 16), den: [2, 4, 8, 16].includes(den) ? den : 4 },
    swing: num(r.swing, 0, 0, 1),
    channels,
    patterns,
    playlist: { tracks, clips },
    mixer,
    automations,
    audioAssets,
    key: parseKey(r.key),
    songBrief: parseSongBrief(r.songBrief),
    lyrics: parseSongLyrics(r.lyrics),
  };
}

/**
 * Parses and repairs a project file. Throws with a German message if it isn't one.
 * Missing or broken fields are filled from an empty project or clamped to the store's limits,
 * so older and hand-edited files keep loading.
 */
export function parseProject(json: string | unknown): Project {
  let raw: unknown = json;
  if (typeof json === 'string') {
    try { raw = JSON.parse(json); } catch { throw new Error('Die Datei ist keine gültige Projektdatei (kein lesbares JSON).'); }
  }
  const r = obj(raw);
  if (!r) throw new Error('Keine gültige Projektdatei');
  const version = num(r.version, 0);
  if (version > PROJECT_VERSION) {
    throw new Error(`Projektversion ${version} ist neuer als diese App (${PROJECT_VERSION})`);
  }
  if (!Array.isArray(r.channels) || !Array.isArray(r.patterns)) throw new Error('Keine gültige Projektdatei');
  try {
    return normalize(r);
  } catch (e) {
    console.error('parseProject', e);
    throw new Error('Die Projektdatei ist beschädigt und lässt sich nicht laden.');
  }
}
