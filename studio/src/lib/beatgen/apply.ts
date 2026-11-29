// applyBeatPlan: writes a BeatPlan into the project as ONE undo step.
import { getFx, listFx, resolveFxParams } from '../audio/fx/registry';
import type { FxDefinition } from '../audio/fx/registry';
import { getInstrument, getManifest, rangeFor, resolveOptions } from '../engine/manifest';
import { ticksPerBar } from '../model/time';
import { MASTER_ID } from '../model/types';
import type { Id } from '../model/types';
import { useStudio } from '../store';
import { useSession } from '../store/session';
import { GENRE_PROFILES } from './genres';
import { keyToPc } from './theory';
import type { ApplyOptions, ApplyResult, BeatPlan, MixSuggestion, PlanChannel, SectionId } from './types';

type Group = NonNullable<PlanChannel['mixGroup']>;

const GROUP_NAMES: Record<Group, string> = { kick: 'Kick', drums: 'Drums', bass: 'Bass', music: 'Musik' };
const GROUP_COLORS: Record<Group, string> = { kick: '#ef4444', drums: '#f59e0b', bass: '#3b82f6', music: '#a855f7' };

// The mixer team registers effects in parallel; accept common alternative type names.
const FX_ALIASES: Record<string, string[]> = {
  reverb: ['reverb', 'plate', 'hall', 'room'],
  delay: ['delay', 'echo', 'pingpong', 'ping-pong'],
  compressor: ['compressor', 'comp', 'glue'],
  limiter: ['limiter', 'maximizer'],
  distortion: ['distortion', 'saturator', 'saturation', 'drive', 'overdrive', 'waveshaper'],
  chorus: ['chorus', 'ensemble'],
  filter: ['filter'],
  eq: ['eq', 'equalizer', 'parametric-eq'],
};

const resolveFx = (type: string): FxDefinition | undefined =>
  getFx(type) ?? (FX_ALIASES[type] ?? []).map((t) => getFx(t)).find(Boolean);

const sameOptions = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/**
 * Applies a plan: channels (one per drum pad, like FL), one pattern per section, tempo, optionally the
 * arrangement in the playlist and mixer inserts with effects. Everything is one undo step.
 * Needs a loaded manifest (await loadManifest() first).
 */
export function applyBeatPlan(plan: BeatPlan, opts: ApplyOptions = {}): ApplyResult {
  if (!getManifest()) throw new Error('Das Instrument-Manifest ist nicht geladen. Erst loadManifest() abwarten.');
  const mode = opts.mode ?? 'pattern';
  const reuse = opts.reuseChannels ?? true;
  const notes: string[] = [];
  const s = () => useStudio.getState();

  const result = s().batch('beatgen', (): ApplyResult => {
    if (opts.setTempo ?? true) {
      s().setBpm(plan.bpm);
      s().setSwing(plan.swing);
      s().setTimeSig(plan.timeSig.num, plan.timeSig.den);
    }
    try { s().setProjectKey({ root: keyToPc(plan.key), scale: plan.scale }); } catch { /* unknown key name: keep the old key */ }

    // Channels
    const channelIds: Record<string, Id> = {};
    const padOf: Record<string, string | undefined> = {};
    const claimed = new Set<Id>();
    let reused = 0;
    for (const ch of plan.channels) {
      const inst = getInstrument(ch.instrumentId);
      if (!inst || !inst.available) { notes.push(`${ch.name}: ${ch.instrumentId} fehlt, übersprungen.`); continue; }
      const pads = inst.pads ?? [];
      const pad = pads.length ? (pads.some((p) => p.id === ch.pad) ? ch.pad : pads[0].id) : undefined;
      const options = resolveOptions(inst, pad, ch.options);
      let id = reuse
        ? s().project.channels.find((c) => !claimed.has(c.id) && c.instrumentId === inst.id && c.pad === pad && (pad !== undefined || sameOptions(c.options, options)))?.id
        : undefined;
      if (id) reused++;
      else {
        const [lo, hi] = rangeFor(inst, options);
        id = s().addChannel({
          instrumentId: inst.id, name: ch.name, pad, options, color: ch.color,
          rootMidi: Math.max(lo, Math.min(hi, Math.round(ch.rootMidi))),
        });
        s().updateChannel(id, {
          volume: Math.max(0, Math.min(1.25, ch.volume)), pan: Math.max(-1, Math.min(1, ch.pan)),
          ...(ch.mono ? { mono: true } : {}), ...(ch.cutGroup ? { cutGroup: ch.cutGroup } : {}),
        });
      }
      claimed.add(id);
      channelIds[ch.key] = id;
      padOf[ch.key] = pad;
    }

    // Patterns
    const patternIds: Partial<Record<SectionId, Id>> = {};
    for (const p of plan.patterns) {
      const pid = s().addPattern(p.name);
      s().setPatternStepCount(pid, p.stepCount);
      for (const [key, d] of Object.entries(p.data)) {
        const cid = channelIds[key];
        if (!cid) continue;
        if (d.steps) s().setSteps(pid, cid, d.steps);
        if (d.notes?.length) {
          const pad = padOf[key];
          s().setNotes(pid, cid, pad ? d.notes.map((n) => ({ ...n, pad })) : d.notes);
        }
      }
      patternIds[p.section] = pid;
    }

    // Playlist
    let clipIds: Id[] = [];
    let songStartBar = 0;
    if (mode === 'song' && plan.arrangement.length) {
      const project = s().project;
      const bar = ticksPerBar(project.timeSig);
      const end = project.playlist.clips.reduce((m, c) => Math.max(m, c.start + c.length), 0);
      const start = opts.startBar !== undefined ? Math.max(0, Math.round(opts.startBar)) * bar : Math.ceil(end / bar) * bar;
      songStartBar = start / bar;
      const total = plan.arrangement.reduce((sum, a) => sum + a.bars, 0) * bar;
      const free = project.playlist.tracks.find((t) =>
        !project.playlist.clips.some((c) => c.trackId === t.id && c.start < start + total && c.start + c.length > start));
      // Placed on a free track first, then split: every instrument ends up on its own track.
      const trackId = free?.id ?? s().addPlaylistTrack(GENRE_PROFILES[plan.genre]?.name ?? plan.genre);
      let t = start;
      for (const a of plan.arrangement) {
        const pid = patternIds[a.section];
        if (pid) clipIds.push(s().placeClip({ kind: 'pattern', trackId, patternId: pid, start: t, length: a.bars * bar }));
        t += a.bars * bar;
      }
      const split = s().splitClipsByChannel(clipIds).clips;
      const moved = new Set(split.map((c) => c.sourceClipId));
      clipIds = [...clipIds.filter((id) => !moved.has(id)), ...split.map((c) => c.clipId)];
    }

    const mixLine = (opts.mixer ?? true) ? applyMix(plan.mix, plan.channels, channelIds, notes) : '';

    const added = Object.keys(channelIds).length - reused;
    const summary = [
      `${plan.summary.split('.')[0]}.`,
      `${added} neue Channels${reused ? `, ${reused} wiederverwendet` : ''}, ${plan.patterns.length} ${plan.patterns.length === 1 ? 'Pattern' : 'Patterns'}.`,
      mode === 'song' ? `${clipIds.length} Clips in der Playlist ab Takt ${songStartBar + 1}.` : '',
      mixLine,
      ...notes,
    ].filter(Boolean).join(' ');
    return { patternIds, channelIds, clipIds, summary };
  });

  const main = result.patternIds.drop ?? Object.values(result.patternIds)[0];
  if (main) useSession.getState().setCurrentPattern(main);
  return result;
}

/** Routes groups to inserts, adds suggested effects and the sidechain. Returns a short German line. */
function applyMix(mix: MixSuggestion, channels: PlanChannel[], channelIds: Record<string, Id>, notes: string[]): string {
  const s = () => useStudio.getState();
  const inserts: Partial<Record<Group, { id: Id; fresh: boolean }>> = {};
  const skipped = new Set<string>();
  const used: string[] = [];

  for (const g of ['kick', 'drums', 'bass', 'music'] as Group[]) {
    const members = channels.filter((c) => c.mixGroup === g && channelIds[c.key]);
    if (!members.length) continue;
    const project = s().project;
    const tracks = project.mixer.tracks;
    const name = GROUP_NAMES[g];
    let ins: { id: Id; fresh: boolean } | undefined;
    const named = tracks.find((t) => t.id !== MASTER_ID && t.name === name);
    if (named) ins = { id: named.id, fresh: false };
    else {
      const free = tracks.find((t) =>
        t.id !== MASTER_ID && /^Insert \d+$/.test(t.name) && !t.fx.length &&
        !project.channels.some((c) => c.mixerTrack === t.id) &&
        !tracks.some((o) => o.id !== t.id && (o.output === t.id || o.sends.some((x) => x.targetId === t.id))) &&
        !project.playlist.clips.some((c) => c.kind === 'audio' && c.mixerTrack === t.id));
      const id = free ? free.id : s().addMixerTrack(name);
      s().updateMixerTrack(id, { name, color: GROUP_COLORS[g], ...(mix.volumes?.[g] !== undefined ? { volume: mix.volumes[g] } : {}) });
      ins = { id, fresh: true };
    }
    inserts[g] = ins;
    used.push(name);
    for (const c of members) {
      const cid = channelIds[c.key];
      if (s().project.channels.find((x) => x.id === cid)?.mixerTrack === MASTER_ID) s().updateChannel(cid, { mixerTrack: ins.id });
    }
    if (!ins.fresh) continue;
    for (const f of mix.fx.filter((x) => x.group === g)) addSuggestedFx(ins.id, f, skipped);
  }

  const master = s().project.mixer.tracks.find((t) => t.id === MASTER_ID);
  for (const f of mix.fx.filter((x) => x.group === 'master')) {
    const def = resolveFx(f.type);
    if (def && master?.fx.some((x) => x.type === def.type)) continue;
    addSuggestedFx(MASTER_ID, f, skipped);
  }

  let sc = '';
  if (mix.sidechain) {
    const source = inserts.kick ?? inserts.drums;
    const def = listFx().find((d) => d.sidechain);
    if (!def) notes.push('Sidechain übersprungen, weil noch kein Effekt mit Sidechain-Eingang registriert ist.');
    else if (source) {
      for (const g of ['bass', 'music'] as Group[]) {
        const target = inserts[g];
        if (!target || !target.fresh) continue;
        s().addFx(target.id, def.type);
        s().setSidechain(source.id, target.id, true);
      }
      sc = ` Sidechain mit ${def.name} von ${source === inserts.kick ? 'Kick' : 'Drums'}.`;
    }
  }
  if (skipped.size) notes.push(`Nicht verfügbare Effekte übersprungen: ${[...skipped].join(', ')}.`);
  return used.length ? `Mixer: ${used.join(', ')} auf eigenen Inserts.${sc}` : '';
}

function addSuggestedFx(trackId: Id, f: MixSuggestion['fx'][number], skipped: Set<string>) {
  const def = resolveFx(f.type);
  if (!def) { skipped.add(f.type); return; }
  const params = f.params ? resolveFxParams(def, f.params) : undefined;
  const slot = useStudio.getState().addFx(trackId, def.type, params);
  if (slot && f.mix !== undefined) useStudio.getState().updateFx(trackId, slot, { mix: Math.max(0, Math.min(1, f.mix)) });
}
