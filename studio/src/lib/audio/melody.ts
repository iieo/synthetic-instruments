import { create } from 'zustand';
import { patternLengthTicks, secondsPerTick, ticksPerBeat } from '../model/time';
import type { Id } from '../model/types';
import { melodyTicks, type MelodyNote } from '../music/lyrics';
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
  const project = getProject();
  const lyrics = project.lyrics;
  const tpb = ticksPerBeat(project.timeSig);
  const notes = lyrics ? melodyTicks(lyrics, tpb, project.timeSig.num) : [];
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
    const patternId: Id = s().project.patterns.find((p) => p.name === MELODY_NAME)?.id ?? s().addPattern(MELODY_NAME);
    s().setNotes(patternId, channelId, notes.map((n) => ({ start: n.tick, length: n.length, midi: n.midi, velocity: 0.75, pan: 0 })));

    const p = s().project;
    const length = patternLengthTicks(p.patterns.find((x) => x.id === patternId)!, p.timeSig);
    const old = p.playlist.clips.filter((c) => c.kind === 'pattern' && c.patternId === patternId);
    const trackId = old[0]?.trackId ?? p.playlist.tracks.find((t) => t.name === MELODY_NAME)?.id ?? newTrack();
    if (old.length) s().removeClips(old.map((c) => c.id));
    s().placeClip({ kind: 'pattern', trackId, start: 0, length, patternId });
    return notes.length;
  });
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
  await ctx.resume();
  const spb = secondsPerTick(project.bpm) * ticksPerBeat(project.timeSig);
  const token = {};
  const pending = { token };
  current = { lineId, startTime: 0, stop: () => { pending.token = {}; } };
  useMelodyPreview.setState({ lineId, startTime: 0 });
  const bufs = await Promise.all(melody.map((n) => renders.render({
    instrumentId: ch?.instrumentId ?? MELODY_INSTRUMENT, options: ch?.options, seed: ch?.seed,
    midi: n.midi, velocity: 0.75, duration: n.beats * spb,
  }, 'high')));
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
