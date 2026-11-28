import {
  MASTER_ID, PROJECT_VERSION, TICKS_PER_STEP,
  type Channel, type MixerTrack, type Pattern, type PatternChannelData, type PlaylistTrack, type Project, type Step,
} from './types';

export const newId = (prefix = 'id'): string =>
  `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;

export const PALETTE = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#f97316', '#6366f1'];
export const colorAt = (i: number) => PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];

export const emptyStep = (): Step => ({ on: false, velocity: 0.8 });
export const emptySteps = (n: number): Step[] => Array.from({ length: n }, emptyStep);
export const emptyChannelData = (stepCount: number): PatternChannelData => ({ steps: emptySteps(stepCount), notes: [] });

export function createChannel(partial: Partial<Channel> & { instrumentId: string }, index = 0): Channel {
  return {
    id: newId('ch'),
    name: partial.instrumentId,
    color: colorAt(index),
    options: {},
    rootMidi: 60,
    volume: 0.8,
    pan: 0,
    mixerTrack: MASTER_ID,
    mute: false,
    solo: false,
    seed: 1,
    ...partial,
  };
}

export function createPattern(partial: Partial<Pattern> = {}, index = 0): Pattern {
  return { id: newId('pat'), name: `Pattern ${index + 1}`, color: colorAt(index + 3), stepCount: 16, data: {}, ...partial };
}

export function createMixerTrack(partial: Partial<MixerTrack> = {}, index = 1): MixerTrack {
  return {
    id: newId('mx'), name: `Insert ${index}`, color: '#64748b',
    volume: 0.8, pan: 0, mute: false, solo: false, output: MASTER_ID, sends: [], fx: [], ...partial,
  };
}

export function createPlaylistTrack(index: number): PlaylistTrack {
  return { id: newId('trk'), name: `Spur ${index + 1}`, color: '#475569', mute: false };
}

export const INSERT_COUNT = 8;

export function createEmptyProject(): Project {
  const pattern = createPattern({}, 0);
  return {
    id: newId('prj'),
    version: PROJECT_VERSION,
    name: 'Neues Projekt',
    bpm: 120,
    timeSig: { num: 4, den: 4 },
    swing: 0,
    channels: [],
    patterns: [pattern],
    playlist: { tracks: Array.from({ length: 8 }, (_, i) => createPlaylistTrack(i)), clips: [] },
    mixer: {
      tracks: [
        createMixerTrack({ id: MASTER_ID, name: 'Master', color: '#e2e8f0', output: MASTER_ID }, 0),
        ...Array.from({ length: INSERT_COUNT }, (_, i) => createMixerTrack({}, i + 1)),
      ],
    },
    automations: [],
    audioAssets: {},
    key: null,
  };
}

/** Starter project: a short beat, so pressing Play makes sound right away. */
export function createDemoProject(): Project {
  const p = createEmptyProject();
  const pat = p.patterns[0];
  const add = (c: Partial<Channel> & { instrumentId: string; name: string }, onSteps: number[], vel = 0.8) => {
    const ch = createChannel(c, p.channels.length);
    p.channels.push(ch);
    const data = emptyChannelData(pat.stepCount);
    for (const s of onSteps) data.steps[s] = { on: true, velocity: vel };
    pat.data[ch.id] = data;
  };
  add({ instrumentId: 'drums', pad: 'kick', name: 'Kick' }, [0, 4, 8, 12], 0.9);
  add({ instrumentId: 'drum-machine', pad: 'clap', name: 'Clap' }, [4, 12]);
  add({ instrumentId: 'drum-machine', pad: 'hatClosed', name: 'Hi-Hat' }, [2, 6, 10, 14], 0.7);
  add({ instrumentId: 'drums', pad: 'snare', name: 'Snare' }, []);
  p.playlist.clips.push({
    id: newId('clip'), kind: 'pattern', trackId: p.playlist.tracks[0].id, patternId: pat.id,
    start: 0, length: pat.stepCount * TICKS_PER_STEP, offset: 0,
  });
  return p;
}
