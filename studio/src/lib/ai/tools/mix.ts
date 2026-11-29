import { applyMasteringChain, MASTERING_MARK, MASTERING_STYLES, type MasteringStyle } from '../../audio/fx/presets';
import { getFx, listFx, resolveFxParams, type FxDefinition } from '../../audio/fx/registry';
import { patternLengthTicks, ticksPerBar } from '../../model/time';
import { MASTER_ID, type MixerTrack, type Project } from '../../model/types';
import { getProject, useStudio } from '../../store';
import { findChannel, findMixerTrack, findPattern, MAX_ARRANGE_ACTIONS, MAX_SONG_BARS, mixerLabel, round, toDb, trackName } from '../notation';
import { arr, bool, int, nullable, num, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

// ---------- playlist ----------

type ArrangeAction = {
  action: 'place' | 'remove' | 'clear';
  pattern: string | null; clip_id: string | null; track: number | null; start_bar: number | null; bars: number | null;
};

function freeTrack(p: Project, start: number, end: number): number {
  const i = p.playlist.tracks.findIndex((t) => !p.playlist.clips.some((c) => c.trackId === t.id && c.start < end && c.start + c.length > start));
  return i < 0 ? p.playlist.tracks.length : i;
}

const arrange = defineTool<{ actions: ArrangeAction[] }>({
  name: 'arrange',
  description: 'Bearbeitet die Playlist (Song-Modus) in Takten. place setzt ein Pattern (start_bar 1-basiert, null: hinter den letzten Clip; bars null: Patternlänge; ist der Clip länger als das Pattern, wiederholt es sich; jeder Clip endet bis Takt 1000). Jedes Instrument des Patterns landet dabei automatisch auf seiner eigenen Spur, benannt wie der Channel, als Pattern "<Pattern> · <Channel>" mit nur diesem Channel; der Klang bleibt gleich. track gilt nur für leere Patterns (1-basiert, null: erste freie Spur). remove entfernt einen Clip per clip_id. clear entfernt alle Clips, oder nur die eines Patterns samt seiner Instrument-Clips, wenn pattern gesetzt ist. Aktionen laufen der Reihe nach.',
  mutating: true,
  schema: obj({
    actions: arr(obj({
      action: oneOf(['place', 'remove', 'clear']),
      pattern: nullable(str('Pattern-ID oder Name')),
      clip_id: nullable(str()),
      track: nullable(int('Playlist-Spur, 1-basiert, nur für leere Patterns; sonst null')),
      start_bar: nullable(num('Starttakt, 1-basiert')),
      bars: nullable(num('Länge in Takten')),
    })),
  }),
  describe: (i) => i.actions.map((a) => (a.action === 'place'
    ? `Setze ${a.pattern ?? '?'} ab Takt ${a.start_bar ?? 'Ende'}${a.bars !== null ? `, ${a.bars} Takte` : ''}${a.track !== null ? `, Spur ${a.track}` : ''}`
    : a.action === 'remove' ? `Entferne Clip ${a.clip_id}` : `Leere Playlist${a.pattern ? ` (nur ${a.pattern})` : ''}`)),
  run: ({ actions }) => {
    if (actions.length > MAX_ARRANGE_ACTIONS) throw new Error(`Höchstens ${MAX_ARRANGE_ACTIONS} Aktionen pro Aufruf`);
    const out: string[] = [];
    const a = useStudio.getState();
    for (const act of actions) {
      const p = getProject();
      const bar = ticksPerBar(p.timeSig);
      if (act.action === 'place') {
        if (!act.pattern) throw new Error('place braucht pattern');
        const pat = findPattern(p, act.pattern);
        if (act.start_bar !== null && act.start_bar < 1) throw new Error('start_bar beginnt bei 1');
        if (act.bars !== null && act.bars <= 0) throw new Error('bars muss größer als 0 sein');
        const songEnd = p.playlist.clips.reduce((m, c) => Math.max(m, c.start + c.length), 0);
        const start = act.start_bar !== null ? Math.round((act.start_bar - 1) * bar) : Math.ceil(songEnd / bar) * bar;
        const length = act.bars !== null ? Math.round(act.bars * bar) : patternLengthTicks(pat, p.timeSig);
        if (length < 1) throw new Error('bars ist zu klein für einen Clip');
        if (start + length > MAX_SONG_BARS * bar) {
          throw new Error(`Der Clip reicht bis Takt ${round((start + length) / bar, 2)}. Der Song darf höchstens ${MAX_SONG_BARS} Takte lang sein`);
        }
        let ti = act.track !== null ? act.track - 1 : freeTrack(p, start, start + length);
        if (ti < 0 || ti > 63) throw new Error('track liegt zwischen 1 und 64');
        while (ti >= getProject().playlist.tracks.length) a.addPlaylistTrack();
        const trackId = getProject().playlist.tracks[ti].id;
        const id = a.placeClip({ kind: 'pattern', patternId: pat.id, trackId, start, length });
        const split = a.splitClipsByChannel([id]);
        const range = `Takt ${round(start / bar + 1, 3)} bis ${round((start + length) / bar + 1, 3)}`;
        if (!split.clips.length) {
          out.push(`Clip ${id}: "${pat.name}" (leer) Spur ${ti + 1}, ${range}`);
          continue;
        }
        const np = getProject();
        const parts = split.clips.map((c) => {
          const ch = np.channels.find((x) => x.id === c.channelId);
          return `Clip ${c.clipId} ${ch?.name ?? '?'} Spur ${np.playlist.tracks.findIndex((t) => t.id === c.trackId) + 1}`;
        });
        out.push(`"${pat.name}" ${range}: ${parts.join('; ')}`);
      } else if (act.action === 'remove') {
        const c = p.playlist.clips.find((x) => x.id === act.clip_id);
        if (!c) throw new Error(`Clip "${act.clip_id}" gibt es nicht`);
        a.removeClip(c.id);
        out.push(`Clip ${c.id} entfernt`);
      } else {
        const target = act.pattern ? findPattern(p, act.pattern) : null;
        const ids = target ? new Set(p.patterns.filter((x) => x.id === target.id || x.name.startsWith(`${target.name} · `)).map((x) => x.id)) : null;
        const clips = p.playlist.clips.filter((c) => !ids || (c.kind === 'pattern' && ids.has(c.patternId)));
        for (const c of clips) a.removeClip(c.id);
        out.push(`${clips.length} Clips entfernt`);
      }
    }
    return out.join('\n');
  },
  summary: (_i, r) => {
    const lines = r.split('\n');
    const placed = lines.filter((l) => !l.endsWith('entfernt')).reduce((n, l) => n + (l.match(/Clip \S+ /g)?.length ?? 0), 0);
    const removed = lines.filter((l) => l.endsWith(' entfernt') && l.startsWith('Clip ')).length
      + lines.reduce((n, l) => n + Number(/^(\d+) Clips entfernt/.exec(l)?.[1] ?? 0), 0);
    return `Playlist: ${[placed && `${placed} ${placed === 1 ? 'Clip' : 'Clips'} gesetzt`, removed && `${removed} entfernt`].filter(Boolean).join(', ') || 'bearbeitet'}`;
  },
});

const splitByInstrument = defineTool<{ clip_ids: string[] | null }>({
  name: 'split_by_instrument',
  description: 'Teilt Pattern-Clips der Playlist nach Instrumenten auf: jeder Channel bekommt eine eigene Spur (benannt und gefärbt wie der Channel) und darauf einen Clip mit einem Pattern "<Pattern> · <Channel>", das nur diesen Channel enthält, an derselben Stelle mit gleicher Länge, Versatz und Stummschaltung. Der Klang bleibt gleich. Nötig nur für ältere Arrangements, arrange macht das beim Setzen selbst. clip_ids null: alle Pattern-Clips.',
  mutating: true,
  schema: obj({ clip_ids: nullable(arr(str('Clip-ID'), 'nur diese Clips, null: alle')) }),
  describe: (i) => [i.clip_ids ? `${i.clip_ids.length} Clips nach Instrumenten aufteilen` : 'Alle Pattern-Clips nach Instrumenten aufteilen'],
  run: ({ clip_ids }) => {
    const p = getProject();
    for (const id of clip_ids ?? []) if (!p.playlist.clips.some((c) => c.id === id)) throw new Error(`Clip "${id}" gibt es nicht`);
    const r = useStudio.getState().splitClipsByChannel(clip_ids ?? undefined);
    if (!r.sources) return 'Keine Pattern-Clips mit Inhalt gefunden, nichts geändert.';
    const np = getProject();
    const bar = ticksPerBar(np.timeSig);
    const perTrack = new Map<string, number>();
    for (const c of r.clips) perTrack.set(c.trackId, (perTrack.get(c.trackId) ?? 0) + 1);
    const tracks = [...perTrack].map(([id, n]) => {
      const i = np.playlist.tracks.findIndex((t) => t.id === id);
      return `Spur ${i + 1} "${np.playlist.tracks[i]?.name}": ${n} ${n === 1 ? 'Clip' : 'Clips'}`;
    });
    const end = r.clips.reduce((m, c) => Math.max(m, ...np.playlist.clips.filter((x) => x.id === c.clipId).map((x) => x.start + x.length)), 0);
    return [
      `${r.sources} Clips auf ${r.clips.length} Instrument-Clips verteilt, ${r.newPatterns} neue Patterns, ${r.newTracks} neue Spuren, bis Takt ${round(end / bar + 1, 2)}.`,
      ...tracks,
    ].join('\n');
  },
  summary: (_i, r) => (r.startsWith('Keine') ? 'Nichts aufzuteilen' : `Playlist nach Instrumenten aufgeteilt (${r.split('\n').length - 1} Spuren)`),
});

// ---------- mixer ----------

type TrackChange = { track: string; name: string | null; volume: number | null; pan: number | null; mute: boolean | null; solo: boolean | null; output: string | null };
type MixerIn = { track_changes: TrackChange[]; routes: { channel: string; track: string }[]; sends: { from: string; to: string; amount: number }[] };

const trackLine = (p: Project, t: MixerTrack) =>
  `${mixerLabel(p, t.id)} "${t.name}": vol ${round(t.volume)} (${toDb(t.volume)}), pan ${round(t.pan)}${t.mute ? ', stumm' : ''}${t.solo ? ', solo' : ''}${t.id !== MASTER_ID ? `, → ${mixerLabel(p, t.output)}` : ''}`;

const mixer = defineTool<MixerIn>({
  name: 'mixer',
  description: 'Mixer-Änderungen in einem Aufruf: track_changes (Volume 0 bis 1.25 linear, 0.8 ist Standard; Pan -1 bis 1; Mute, Solo, Name, Ausgang einer Insert-Spur), routes (Channel auf Insert-Spur oder master leiten) und sends (Send-Pegel 0 bis 1 von einer Spur zu einer anderen, 0 entfernt). Spuren als "master" oder Insert-Nummer wie "3". Leere Listen für Teile, die sich nicht ändern sollen. Felder mit null bleiben unverändert.',
  mutating: true,
  schema: obj({
    track_changes: arr(obj({
      track: str('master oder Insert-Nummer'),
      name: nullable(str()),
      volume: nullable(num()),
      pan: nullable(num()),
      mute: nullable(bool()),
      solo: nullable(bool()),
      output: nullable(str('Ziel-Spur des Ausgangs, nur bei Inserts')),
    })),
    routes: arr(obj({ channel: str('Channel-ID oder Name'), track: str('master oder Insert-Nummer') })),
    sends: arr(obj({ from: str('Insert-Nummer'), to: str('Ziel: master oder Insert-Nummer'), amount: num('0 bis 1, 0 entfernt den Send') })),
  }),
  describe: (i) => [
    ...i.track_changes.map((c) => `Spur ${c.track}: ${[
      c.name && `Name ${c.name}`, c.volume !== null && `Vol ${c.volume}`, c.pan !== null && `Pan ${c.pan}`,
      c.mute !== null && (c.mute ? 'stumm' : 'laut'), c.solo !== null && (c.solo ? 'Solo' : 'kein Solo'), c.output && `Ausgang ${c.output}`,
    ].filter(Boolean).join(', ')}`),
    ...i.routes.map((r) => `Channel ${r.channel} → ${r.track}`),
    ...i.sends.map((s) => `Send ${s.from} → ${s.to}: ${s.amount}`),
  ],
  run: ({ track_changes, routes, sends }) => {
    const p = getProject();
    const a = useStudio.getState();
    // Resolve everything first, so a bad reference changes nothing.
    const changes = track_changes.map((c) => {
      if (c.volume !== null && (c.volume < 0 || c.volume > 1.25)) throw new Error('Volume liegt zwischen 0 und 1.25');
      if (c.pan !== null && (c.pan < -1 || c.pan > 1)) throw new Error('Pan liegt zwischen -1 und 1');
      const t = findMixerTrack(p, c.track);
      const out = c.output !== null ? findMixerTrack(p, c.output) : null;
      if (out && t.id === MASTER_ID) throw new Error('Der Master hat keinen einstellbaren Ausgang');
      return { t, c, out };
    });
    const rs = routes.map((r) => ({ ch: findChannel(p, r.channel), t: findMixerTrack(p, r.track) }));
    const ss = sends.map((s) => {
      if (s.amount < 0 || s.amount > 1) throw new Error('Send-Pegel liegt zwischen 0 und 1');
      const from = findMixerTrack(p, s.from);
      if (from.id === MASTER_ID) throw new Error('Der Master hat keine Sends');
      return { from, to: findMixerTrack(p, s.to), amount: s.amount };
    });
    const notes: string[] = [];
    for (const { t, c, out } of changes) {
      const patch: Partial<MixerTrack> = {};
      if (c.name !== null) patch.name = c.name;
      if (c.volume !== null) patch.volume = c.volume;
      if (c.pan !== null) patch.pan = c.pan;
      if (c.mute !== null) patch.mute = c.mute;
      if (c.solo !== null) patch.solo = c.solo;
      if (out) patch.output = out.id;
      a.updateMixerTrack(t.id, patch);
      if (out && getProject().mixer.tracks.find((x) => x.id === t.id)!.output !== out.id) notes.push(`Ausgang ${mixerLabel(p, t.id)} → ${mixerLabel(p, out.id)} abgelehnt (Schleife)`);
    }
    for (const { ch, t } of rs) a.updateChannel(ch.id, { mixerTrack: t.id });
    for (const { from, to, amount } of ss) {
      a.setSend(from.id, to.id, amount);
      const has = getProject().mixer.tracks.find((x) => x.id === from.id)!.sends.some((x) => x.targetId === to.id);
      if (amount > 0 && !has) notes.push(`Send ${mixerLabel(p, from.id)} → ${mixerLabel(p, to.id)} abgelehnt (Schleife oder gleiche Spur)`);
    }
    const np = getProject();
    const touched = new Set([...changes.map((x) => x.t.id), ...rs.map((x) => x.t.id), ...ss.map((x) => x.from.id)]);
    return [
      ...np.mixer.tracks.filter((t) => touched.has(t.id)).map((t) => trackLine(np, t)
        + (t.sends.length ? `, Sends ${t.sends.map((s) => `${mixerLabel(np, s.targetId)} ${round(s.amount)}`).join(', ')}` : '')),
      ...rs.map(({ ch, t }) => `Channel ${ch.name} → ${mixerLabel(np, t.id)}`),
      ...notes,
    ].join('\n') || 'Nichts geändert.';
  },
  summary: (i) => `Mixer: ${[
    i.track_changes.length && i.track_changes.map((c) => trackName(c.track)).join(', '),
    i.routes.length && `${i.routes.length} ${i.routes.length === 1 ? 'Routing' : 'Routings'}`,
    i.sends.length && `${i.sends.length} ${i.sends.length === 1 ? 'Send' : 'Sends'}`,
  ].filter(Boolean).join(', ')} geändert`,
});

// ---------- effects ----------

type ParamPair = { id: string; value: number };

function checkParams(def: FxDefinition, pairs: ParamPair[]): { values: Record<string, number>; notes: string[] } {
  const values: Record<string, number> = {};
  const notes: string[] = [];
  for (const { id, value } of pairs) {
    const spec = def.params.find((ps) => ps.id === id);
    if (!spec) throw new Error(`${def.type} hat keinen Parameter "${id}". Parameter: ${def.params.map((ps) => ps.id).join(', ')}`);
    if (spec.choices && !spec.choices.some((c) => c.value === value)) {
      throw new Error(`${id} erlaubt nur ${spec.choices.map((c) => `${c.value} (${c.label})`).join(', ')}`);
    }
    const clamped = resolveFxParams(def, { [id]: value })[id];
    if (clamped !== value) notes.push(`${id} auf ${clamped} begrenzt (${spec.min} bis ${spec.max})`);
    values[id] = clamped;
  }
  return { values, notes };
}

function requireFx(type: string): FxDefinition {
  const def = getFx(type);
  if (!def) throw new Error(`Effekt "${type}" gibt es nicht. Verfügbar: ${listFx().map((d) => d.type).join(', ')}`);
  return def;
}

const fxParamsArg = (d: string) => arr(obj({ id: str('Parameter-ID'), value: num() }), d);
const fmtParams = (ps: ParamPair[] | null) => (ps?.length ? ps.map((x) => `${x.id}=${x.value}`).join(', ') : '');

type AddFxIn = { track: string; type: string; params: ParamPair[] | null; mix: number | null; position: number | null };

const addEffect = defineTool<AddFxIn>({
  name: 'add_effect',
  description: 'Fügt einer Mixer-Spur einen Effekt hinzu. Typen und Parameter mit list_effects nachsehen; Werte außerhalb des Bereichs werden begrenzt. mix ist Dry/Wet 0 bis 1. position 0-basiert in der Effektkette, null hängt hinten an. Liefert die Slot-ID.',
  mutating: true,
  schema: obj({
    track: str('master oder Insert-Nummer'),
    type: str('Effekttyp aus list_effects'),
    params: nullable(fxParamsArg('Startwerte, null: Standardwerte')),
    mix: nullable(num()),
    position: nullable(int()),
  }),
  describe: (i) => [`Effekt ${i.type} auf Spur ${i.track}`, fmtParams(i.params) && `Parameter: ${fmtParams(i.params)}`, i.mix !== null && `Mix ${i.mix}`].filter((x): x is string => !!x),
  run: (i) => {
    const p = getProject();
    const t = findMixerTrack(p, i.track);
    const def = requireFx(i.type);
    const { values, notes } = checkParams(def, i.params ?? []);
    if (i.mix !== null && (i.mix < 0 || i.mix > 1)) throw new Error('mix liegt zwischen 0 und 1');
    const a = useStudio.getState();
    const slot = a.addFx(t.id, def.type, values, i.position ?? undefined);
    if (!slot) throw new Error(`Effekt ${def.type} konnte nicht angelegt werden`);
    if (i.mix !== null) a.updateFx(t.id, slot, { mix: i.mix });
    const s = getProject().mixer.tracks.find((x) => x.id === t.id)!.fx.find((f) => f.id === slot)!;
    return [`${def.name} (${slot}) auf ${mixerLabel(p, t.id)}: ${JSON.stringify(s.params)}, mix ${s.mix}`, ...notes].join('\n');
  },
  summary: (i) => `Effekt ${getFx(i.type)?.name ?? i.type} auf ${trackName(i.track)} eingefügt`,
});

type SetFxIn = { track: string; slot_id: string; params: ParamPair[]; enabled: boolean | null; mix: number | null; remove: boolean };

const setEffectParams = defineTool<SetFxIn>({
  name: 'set_effect_params',
  description: 'Ändert Parameter, An/Aus oder Dry/Wet eines Effekts auf einer Mixer-Spur, oder entfernt ihn (remove true). Slot-IDs stehen in get_project.',
  mutating: true,
  schema: obj({
    track: str('master oder Insert-Nummer'),
    slot_id: str('Effekt-Slot-ID'),
    params: fxParamsArg('Neue Werte, leer lassen, wenn sich nichts ändert'),
    enabled: nullable(bool()),
    mix: nullable(num()),
    remove: bool('true entfernt den Effekt'),
  }),
  describe: (i) => (i.remove ? [`Effekt ${i.slot_id} auf Spur ${i.track} entfernen`] : [
    `Effekt ${i.slot_id} auf Spur ${i.track}`,
    fmtParams(i.params) && `Parameter: ${fmtParams(i.params)}`,
    i.enabled !== null && (i.enabled ? 'einschalten' : 'ausschalten'),
    i.mix !== null && `Mix ${i.mix}`,
  ].filter((x): x is string => !!x)),
  run: (i) => {
    const p = getProject();
    const t = findMixerTrack(p, i.track);
    const slot = t.fx.find((f) => f.id === i.slot_id);
    if (!slot) throw new Error(`Slot "${i.slot_id}" gibt es auf ${mixerLabel(p, t.id)} nicht. Slots: ${t.fx.map((f) => `${f.id} (${f.type})`).join(', ') || 'keine'}`);
    const a = useStudio.getState();
    if (i.remove) {
      a.removeFx(t.id, slot.id);
      return `Effekt ${slot.id} (${slot.type}) von ${mixerLabel(p, t.id)} entfernt.`;
    }
    const def = requireFx(slot.type);
    const { values, notes } = checkParams(def, i.params);
    if (i.mix !== null && (i.mix < 0 || i.mix > 1)) throw new Error('mix liegt zwischen 0 und 1');
    for (const [id, v] of Object.entries(values)) a.setFxParam(t.id, slot.id, id, v);
    const patch: { enabled?: boolean; mix?: number } = {};
    if (i.enabled !== null) patch.enabled = i.enabled;
    if (i.mix !== null) patch.mix = i.mix;
    if (Object.keys(patch).length) a.updateFx(t.id, slot.id, patch);
    const s = getProject().mixer.tracks.find((x) => x.id === t.id)!.fx.find((f) => f.id === slot.id)!;
    return [`${def.name} (${s.id}) auf ${mixerLabel(p, t.id)}: ${JSON.stringify(s.params)}, ${s.enabled ? 'an' : 'aus'}, mix ${s.mix}`, ...notes].join('\n');
  },
  summary: (i, r) => (i.remove
    ? `Effekt ${/\(([^)]+)\) von/.exec(r)?.[1] ?? i.slot_id} von ${trackName(i.track)} entfernt`
    : `${r.split(' (')[0]} auf ${trackName(i.track)} eingestellt`),
});

// ---------- mastering ----------

type MasterIn = { style: MasteringStyle; track: string | null };

const master = defineTool<MasterIn>({
  name: 'master',
  description: `Legt eine Mastering-Kette an das Ende der Effekte einer Spur, standardmäßig des Master-Tracks: EQ mit Low-Cut, Glue-Kompressor, leichte Sättigung und Limiter auf -1 dB. Nimm es, wenn der Mix fertig ist oder der Nutzer den Song lauter oder fertig klingen lassen will. Stile: ${MASTERING_STYLES.map((m) => `${m.id} (${m.name})`).join(', ')}; loud macht am meisten Pegel. Ein erneuter Aufruf ersetzt nur die Slots der eigenen Kette, andere Effekte bleiben. track null: master. Liefert die angelegten Slots.`,
  mutating: true,
  schema: obj({
    style: oneOf(MASTERING_STYLES.map((m) => m.id)),
    track: nullable(str('master oder Insert-Nummer, null: master')),
  }),
  describe: (i) => [`Mastering ${MASTERING_STYLES.find((m) => m.id === i.style)?.name ?? i.style} auf Spur ${i.track ?? 'master'}`],
  run: (i) => {
    const p = getProject();
    const t = findMixerTrack(p, i.track ?? 'master');
    const replaced = t.fx.filter((f) => f.params[MASTERING_MARK] === 1).length;
    const ids = applyMasteringChain(i.style, t.id);
    if (!ids.length) throw new Error('Mastering-Kette konnte nicht angelegt werden');
    const fx = getProject().mixer.tracks.find((x) => x.id === t.id)!.fx;
    const slots = ids.map((id) => `${fx.find((f) => f.id === id)?.type ?? '?'} (${id})`).join(', ');
    return `Mastering ${i.style} auf ${mixerLabel(p, t.id)}: ${slots}${replaced ? `. ${replaced} alte Slots ersetzt` : ''}`;
  },
  summary: (i) => `Mastering „${MASTERING_STYLES.find((m) => m.id === i.style)?.name ?? i.style}“ auf ${trackName(i.track ?? 'master')}`,
});

export const MIX_TOOLS = [arrange, splitByInstrument, mixer, addEffect, setEffectParams, master];
