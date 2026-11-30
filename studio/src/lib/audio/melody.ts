import { create } from 'zustand';
import { patternLengthTicks, secondsPerTick, ticksPerBeat } from '../model/time';
import { MASTER_ID, type Id, type MixerTrack, type Project } from '../model/types';
import { hasMelody, melodyTicks, type MelodyNote } from '../music/lyrics';
import { getProject, useStudio } from '../store';
import { getEngine } from './engine';

/** Name of the channel, pattern and playlist track that carry the vocal guide melody. */
export const MELODY_NAME = 'Gesangsmelodie';
/** Synthetic singing voice: holds every note as long as written, range covers male and female voices. */
export const MELODY_INSTRUMENT = 'vox';
const MELODY_COLOR = '#e879f9';

export function melodyChannel() {
  return getProject().channels.find((c) => c.name === MELODY_NAME) ?? null;
}

/**
 * Writes the melody of all lyric lines into the "Gesangsmelodie" channel, pattern and playlist clip,
 * so it plays along in song mode and can be edited in the piano roll. Returns the number of notes.
 */
export function syncMelodyTrack(): number {
  const notes = desiredNotes(getProject());
  if (notes.length && guideState(getProject()).inSync) return notes.length;
  const st = useStudio.getState();
  return st.batch('lyrics:melody', () => {
    const s = () => useStudio.getState();
    let ch = melodyChannel();
    if (!notes.length) {
      if (ch) s().removeChannel(ch.id);
      const pat = s().project.patterns.find((p) => p.name === MELODY_NAME);
      if (pat) s().removePattern(pat.id);
      return 0;
    }
    const channelId: Id = ch?.id ?? s().addChannel({ instrumentId: MELODY_INSTRUMENT, name: MELODY_NAME, color: MELODY_COLOR });
    ch = s().project.channels.find((c) => c.id === channelId)!;
    // Only a guide still on the master gets its own insert; a routing the user chose stays.
    if (!ch.mixerTrack || ch.mixerTrack === MASTER_ID) s().updateChannel(channelId, { mixerTrack: claimInsert() });
    const patternId: Id = s().project.patterns.find((p) => p.name === MELODY_NAME)?.id ?? s().addPattern(MELODY_NAME);
    const beat = ticksPerBeat(getProject().timeSig);
    s().setNotes(patternId, channelId, notes.map((n, i) => ({ start: n.tick, length: n.length, midi: n.midi, velocity: guideVelocity(n, notes[i + 1], beat), pan: 0 })));

    const p = s().project;
    const length = patternLengthTicks(p.patterns.find((x) => x.id === patternId)!, p.timeSig);
    const old = p.playlist.clips.filter((c) => c.kind === 'pattern' && c.patternId === patternId);
    const trackId = old[0]?.trackId ?? p.playlist.tracks.find((t) => t.name === MELODY_NAME)?.id ?? newTrack();
    if (old.length) s().removeClips(old.map((c) => c.id));
    s().placeClip({ kind: 'pattern', trackId, start: 0, length, patternId });
    return notes.length;
  });
}

/** Sung phrasing instead of one flat level: stresses on the beat and on held notes, the phrase end falls off. */
function guideVelocity(n: { tick: number; length: number; lineId: string }, next: { lineId: string } | undefined, beat: number): number {
  let v = 0.7;
  if (n.tick % beat === 0) v += 0.06;
  if (n.length >= beat) v += 0.04;
  if (!next || next.lineId !== n.lineId) v -= 0.08;
  return Math.round(v * 100) / 100;
}

function desiredNotes(project: Project) {
  return project.lyrics ? melodyTicks(project.lyrics, ticksPerBeat(project.timeSig), project.timeSig.num) : [];
}

const notesKey = (notes: { tick?: number; start?: number; length: number; midi: number }[]) =>
  notes.map((n) => `${n.tick ?? n.start}:${n.length}:${n.midi}`).sort().join(',');

export interface MelodyGuideState {
  /** The lyrics carry a melody. */
  available: boolean;
  /** Channel, pattern and playlist clip exist. */
  exists: boolean;
  /** Exists and nothing on its way into the song is muted. */
  on: boolean;
  /** Notes and clip match the current lyrics melody. */
  inSync: boolean;
}

let cached: { project: Project; state: MelodyGuideState } | null = null;

/** State of the guide melody in the song; the same object for the same project, so it works as a store selector. */
export function guideState(project: Project): MelodyGuideState {
  if (cached?.project === project) return cached.state;
  const available = hasMelody(project.lyrics);
  const ch = project.channels.find((c) => c.name === MELODY_NAME);
  const pat = project.patterns.find((p) => p.name === MELODY_NAME);
  const clips = pat ? project.playlist.clips.filter((c) => c.kind === 'pattern' && c.patternId === pat.id) : [];
  const clip = clips[0];
  const exists = !!(ch && pat && clip);
  const track = clip && project.playlist.tracks.find((t) => t.id === clip.trackId);
  const on = exists && !ch.mute && !clip.mute && !track?.mute;
  const inSync = exists && clips.length === 1 && clip.start === 0
    && clip.length === patternLengthTicks(pat, project.timeSig)
    && notesKey(pat.data[ch.id]?.notes ?? []) === notesKey(desiredNotes(project));
  const state = { available, exists, on, inSync };
  cached = { project, state };
  return state;
}

export const useMelodyGuide = () => useStudio((s) => guideState(s.project));

/**
 * Switches the guide melody on or off in the song, as one undo step. On brings channel, pattern and
 * clip up to date with the lyrics, unmutes them and switches the transport to song mode.
 */
export function setMelodyGuide(on: boolean): void {
  const st = useStudio.getState();
  if (on && !guideState(st.project).available) return;
  st.batch(on ? 'lyrics:melody-on' : 'lyrics:melody-off', () => {
    const s = () => useStudio.getState();
    if (on && !guideState(getProject()).inSync) syncMelodyTrack();
    const p = getProject();
    const ch = melodyChannel();
    if (ch && ch.mute !== !on) s().updateChannel(ch.id, { mute: !on });
    if (!on) return;
    const pat = p.patterns.find((x) => x.name === MELODY_NAME);
    const clip = p.playlist.clips.find((c) => c.kind === 'pattern' && c.patternId === pat?.id);
    if (clip?.mute) s().updateClip(clip.id, { mute: false });
    const track = clip && p.playlist.tracks.find((t) => t.id === clip.trackId);
    if (track?.mute) s().updatePlaylistTrack(track.id, { mute: false });
  });
  if (on) getEngine().transport.setMode('song');
}

let autoSyncStarted = false;

/**
 * Keeps a switched-on guide clip in step with the lyrics melody. The resync joins the edit that
 * changed the melody instead of becoming its own undo step, so undo and redo never land on a state
 * that immediately resyncs and clears the redo stack. Only melody changes count, so piano roll edits
 * of the guide survive edits to the lyric text.
 */
export function startMelodyAutoSync(): void {
  if (autoSyncStarted) return;
  autoSyncStarted = true;
  let seq = useStudio.getState().loadSeq;
  let key = notesKey(desiredNotes(getProject()));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    const s = useStudio.getState();
    const next = notesKey(desiredNotes(s.project));
    if (s.loadSeq !== seq) { seq = s.loadSeq; key = next; return; }
    if (next === key) return;
    key = next;
    const g = guideState(s.project);
    if (!next || !g.on || g.inSync) return;
    const { past, future, lastLabel, lastAt } = s;
    syncMelodyTrack();
    useStudio.setState({ past, future, lastLabel, lastAt });
  };
  useStudio.subscribe((s, prev) => {
    if (s.project.lyrics === prev.project.lyrics && s.loadSeq === prev.loadSeq) return;
    clearTimeout(timer);
    timer = setTimeout(check, 400);
  });
}

/** An insert nobody uses yet: default name, no effects, sends, routing or recordings. */
function isFreeInsert(p: Project, t: MixerTrack): boolean {
  if (t.id === MASTER_ID || !/^Insert \d+$/.test(t.name) || t.fx.length || t.sends.length || t.armed) return false;
  if (p.channels.some((c) => c.mixerTrack === t.id)) return false;
  if (p.playlist.clips.some((c) => c.kind === 'audio' && c.mixerTrack === t.id)) return false;
  return !p.mixer.tracks.some((o) => o.id !== t.id && (o.output === t.id || o.sends.some((x) => x.targetId === t.id)));
}

/** A return bus with a reverb on it that other tracks already send to. */
function reverbReturn(p: Project): MixerTrack | null {
  return p.mixer.tracks.find((t) => t.id !== MASTER_ID && t.fx.some((f) => f.type === 'reverb' && f.enabled)
    && p.mixer.tracks.some((o) => o.sends.some((x) => x.targetId === t.id && x.amount > 0))) ?? null;
}

/** The "Gesangsmelodie" insert: an existing one of that name, a free insert or a new one, with a light reverb send. */
function claimInsert(): Id {
  const s = useStudio.getState();
  const p = s.project;
  const named = p.mixer.tracks.find((t) => t.id !== MASTER_ID && t.name === MELODY_NAME);
  if (named) return named.id;
  const id = p.mixer.tracks.find((t) => isFreeInsert(p, t))?.id ?? s.addMixerTrack(MELODY_NAME);
  useStudio.getState().updateMixerTrack(id, { name: MELODY_NAME, color: MELODY_COLOR, output: MASTER_ID });
  const rev = reverbReturn(useStudio.getState().project);
  if (rev) useStudio.getState().setSend(id, rev.id, 0.15);
  return id;
}

function newTrack(): Id {
  const s = useStudio.getState();
  // Reuse an empty track at the end instead of growing the playlist.
  const { tracks, clips } = s.project.playlist;
  const empty = [...tracks].reverse().find((t) => !clips.some((c) => c.trackId === t.id));
  const id = empty?.id ?? s.addPlaylistTrack(MELODY_NAME);
  useStudio.getState().updatePlaylistTrack(id, { name: MELODY_NAME, color: MELODY_COLOR });
  return id;
}

// ---------- preview of single lines ----------

interface Preview { lineId: string; startTime: number; stop: () => void }

/** The line whose melody is being previewed, with its start on the AudioContext clock. */
export const useMelodyPreview = create<{ lineId: string | null; startTime: number }>()(() => ({ lineId: null, startTime: 0 }));

let current: Preview | null = null;

export function stopMelodyPreview() {
  current?.stop();
  current = null;
  useMelodyPreview.setState({ lineId: null, startTime: 0 });
}

/** Plays the melody of one line once, with the instrument of the melody channel (or the default voice). */
export async function previewMelody(lineId: string, melody: MelodyNote[]): Promise<void> {
  stopMelodyPreview();
  if (!melody.length) return;
  const project = getProject();
  const ch = melodyChannel();
  const { ctx, renders, mixer } = getEngine();
  const token = {};
  const pending = { token };
  current = { lineId, startTime: 0, stop: () => { pending.token = {}; } };
  useMelodyPreview.setState({ lineId, startTime: 0 });
  const spb = secondsPerTick(project.bpm) * ticksPerBeat(project.timeSig);
  let bufs: AudioBuffer[];
  try {
    await ctx.resume();
    if (pending.token !== token) return;
    bufs = await Promise.all(melody.map((n) => renders.render({
      instrumentId: ch?.instrumentId ?? MELODY_INSTRUMENT, options: ch?.options, seed: ch?.seed,
      midi: n.midi, velocity: 0.75, duration: n.beats * spb,
    }, 'high')));
  } catch (e) {
    if (pending.token === token) stopMelodyPreview();
    throw e;
  }
  if (pending.token !== token) return;
  // A muted guide channel only stops it playing along with the song; the preview stays audible.
  const out = (ch && !ch.mute && mixer.channelInput(ch.id)) || mixer.trackInput('master')!;
  const t0 = ctx.currentTime + 0.05;
  const nodes = bufs.map((buffer, i) => {
    const src = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx);
    src.connect(gain).connect(out);
    src.start(t0 + melody[i].beat * spb);
    return { src, gain };
  });
  const end = Math.max(...melody.map((n) => n.beat + n.beats)) * spb;
  const timer = setTimeout(() => { if (current?.lineId === lineId) stopMelodyPreview(); }, (end + 0.3) * 1000);
  current = {
    lineId, startTime: t0,
    stop: () => {
      clearTimeout(timer);
      const now = ctx.currentTime;
      for (const { src, gain } of nodes) {
        gain.gain.setTargetAtTime(0, now, 0.01);
        try { src.stop(now + 0.08); } catch { /* not started */ }
      }
    },
  };
  useMelodyPreview.setState({ lineId, startTime: t0 });
}
