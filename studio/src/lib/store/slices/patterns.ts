import type { Draft } from 'immer';
import { createPattern, emptyChannelData, emptyStep, newId } from '../../model/defaults';
import { MAX_PATTERN_STEPS, type Id, type Note, type Pattern, type Project, type Step } from '../../model/types';
import { applyNoteOp as runNoteOp, stampChord as chordStamp, type ChordStampOptions, type NoteLike, type NoteOp } from '../../music/ops';
import { fillSteps as fill, rotateSteps as rotate } from '../../music/steps';
import type { Commit, GetFn } from '../history';
import type { StudioState } from '../index';

export type NoteInput = Omit<Note, 'id' | 'pan' | 'velocity'> & Partial<Pick<Note, 'pan' | 'velocity'>>;

export type NotePatch = Partial<Omit<Note, 'id'>> & { id: Id };

export interface NoteEdit {
  remove?: Id[];
  update?: NotePatch[];
  add?: NoteInput[];
}

export interface PatternsSlice {
  /** Returns the new pattern id. */
  addPattern: (name?: string) => Id;
  removePattern: (id: Id) => void;
  renamePattern: (id: Id, name: string) => void;
  clonePattern: (id: Id) => Id | null;
  setPatternStepCount: (id: Id, stepCount: number) => void;
  /** `true`/`false` switch a step, an object patches it (velocity, pan, midi). */
  setStep: (patternId: Id, channelId: Id, index: number, value: boolean | Partial<Step>) => void;
  toggleStep: (patternId: Id, channelId: Id, index: number) => void;
  /** Replaces all steps of a channel in a pattern (beat generator, AI). Shorter arrays are padded. */
  setSteps: (patternId: Id, channelId: Id, steps: (boolean | Partial<Step>)[]) => void;
  clearChannelInPattern: (patternId: Id, channelId: Id) => void;
  /** Returns the new note id. */
  addNote: (patternId: Id, channelId: Id, note: NoteInput) => Id;
  updateNote: (patternId: Id, channelId: Id, noteId: Id, patch: Partial<Omit<Note, 'id'>>) => void;
  removeNote: (patternId: Id, channelId: Id, noteId: Id) => void;
  /** Replaces all notes of a channel in a pattern. Returns the new note ids. */
  setNotes: (patternId: Id, channelId: Id, notes: NoteInput[]) => Id[];
  /** Name and color of a pattern. */
  updatePattern: (id: Id, patch: Partial<Pick<Pattern, 'name' | 'color'>>) => void;
  movePattern: (id: Id, toIndex: number) => void;
  /** Removes, updates and adds notes in one undo step (piano roll gestures). Returns the ids of added notes. */
  editNotes: (patternId: Id, channelId: Id, edit: NoteEdit) => Id[];
  addNotes: (patternId: Id, channelId: Id, notes: NoteInput[]) => Id[];
  updateNotes: (patternId: Id, channelId: Id, patches: NotePatch[]) => void;
  removeNotes: (patternId: Id, channelId: Id, noteIds: Id[]) => void;
  /**
   * Runs a note operation (quantize, arpeggiate, strum ... see src/lib/music/ops.ts) on the given notes,
   * or on all notes of the channel. Returns the ids of the resulting notes.
   */
  applyNoteOp: (patternId: Id, channelId: Id, op: NoteOp, noteIds?: Id[]) => Id[];
  /** Writes a chord (src/lib/music/theory.ts CHORDS). Returns the new note ids. */
  stampChord: (patternId: Id, channelId: Id, rootMidi: number, chordId: string, opts: ChordStampOptions) => Id[];
  /** Switches on every `every`-th step from `offset`, others off (FL fill). */
  fillSteps: (patternId: Id, channelId: Id, every: number, offset?: number) => void;
  rotateSteps: (patternId: Id, channelId: Id, by: number) => void;
}

function channelData(p: Draft<Project>, patternId: Id, channelId: Id) {
  const pat = p.patterns.find((x) => x.id === patternId);
  if (!pat || !p.channels.some((c) => c.id === channelId)) return null;
  return (pat.data[channelId] ??= emptyChannelData(pat.stepCount));
}

const toStep = (v: boolean | Partial<Step>, old: Step = emptyStep()): Step =>
  typeof v === 'boolean' ? { ...old, on: v } : { ...old, ...v, velocity: Math.max(0, Math.min(1, v.velocity ?? old.velocity)) };

const toNote = (n: NoteInput): Note => ({
  ...n,
  id: newId('n'),
  start: Math.max(0, Math.round(n.start)),
  length: Math.max(1, Math.round(n.length)),
  midi: Math.max(0, Math.min(127, Math.round(n.midi))),
  velocity: Math.max(0, Math.min(1, n.velocity ?? 0.8)),
  pan: Math.max(-1, Math.min(1, n.pan ?? 0)),
});

export const patternsSlice = (commit: Commit, get: GetFn<StudioState>): PatternsSlice => ({
  addPattern: (name) => {
    const pat = createPattern({}, get().project.patterns.length);
    if (name) pat.name = name;
    commit(`addPattern:${pat.id}`, (p) => { p.patterns.push(pat); });
    return pat.id;
  },
  removePattern: (id) => commit(`removePattern:${id}`, (p) => {
    if (p.patterns.length <= 1) return;
    p.patterns = p.patterns.filter((x) => x.id !== id);
    for (const x of p.patterns) if (x.splitOf?.pattern === id) delete x.splitOf;
    p.playlist.clips = p.playlist.clips.filter((c) => !(c.kind === 'pattern' && c.patternId === id));
  }),
  renamePattern: (id, name) => commit(`renamePattern:${id}`, (p) => {
    const pat = p.patterns.find((x) => x.id === id);
    if (pat) pat.name = name;
  }),
  clonePattern: (id) => {
    const src = get().project.patterns.find((x) => x.id === id);
    if (!src) return null;
    const copy: Pattern = { ...structuredClone(src), id: newId('pat'), name: `${src.name} 2` };
    delete copy.splitOf;
    for (const d of Object.values(copy.data)) for (const n of d.notes) n.id = newId('n');
    commit(`clonePattern:${copy.id}`, (p) => { p.patterns.push(copy); });
    return copy.id;
  },
  setPatternStepCount: (id, stepCount) => commit(`setPatternStepCount:${id}`, (p) => {
    const pat = p.patterns.find((x) => x.id === id);
    if (!pat) return;
    pat.stepCount = Math.max(1, Math.min(MAX_PATTERN_STEPS, Math.round(stepCount)));
    for (const d of Object.values(pat.data)) {
      while (d.steps.length < pat.stepCount) d.steps.push(emptyStep());
      d.steps.length = pat.stepCount;
    }
  }),
  setStep: (patternId, channelId, index, value) => commit(`setStep:${patternId}:${channelId}:${index}`, (p) => {
    const d = channelData(p, patternId, channelId);
    if (!d || index < 0 || index >= d.steps.length) return;
    d.steps[index] = toStep(value, d.steps[index]);
  }),
  toggleStep: (patternId, channelId, index) => commit(`toggleStep:${patternId}:${channelId}:${index}:${Date.now()}`, (p) => {
    const d = channelData(p, patternId, channelId);
    if (!d || index < 0 || index >= d.steps.length) return;
    d.steps[index] = { ...d.steps[index], on: !d.steps[index].on };
  }),
  setSteps: (patternId, channelId, steps) => commit(`setSteps:${patternId}:${channelId}`, (p) => {
    const d = channelData(p, patternId, channelId);
    if (!d) return;
    d.steps = d.steps.map((old, i) => (i < steps.length ? toStep(steps[i], emptyStep()) : emptyStep()));
  }),
  clearChannelInPattern: (patternId, channelId) => commit(`clearChannelInPattern:${patternId}:${channelId}`, (p) => {
    const pat = p.patterns.find((x) => x.id === patternId);
    if (pat && pat.data[channelId]) pat.data[channelId] = emptyChannelData(pat.stepCount);
  }),
  addNote: (patternId, channelId, note) => {
    const n = toNote(note);
    commit(`addNote:${n.id}`, (p) => { channelData(p, patternId, channelId)?.notes.push(n); });
    return n.id;
  },
  updateNote: (patternId, channelId, noteId, patch) => commit(`updateNote:${noteId}:${Object.keys(patch).sort().join(',')}`, (p) => {
    const n = channelData(p, patternId, channelId)?.notes.find((x) => x.id === noteId);
    if (n) Object.assign(n, patch);
  }),
  removeNote: (patternId, channelId, noteId) => commit(`removeNote:${noteId}`, (p) => {
    const d = channelData(p, patternId, channelId);
    if (d) d.notes = d.notes.filter((x) => x.id !== noteId);
  }),
  updatePattern: (id, patch) => commit(`updatePattern:${id}:${Object.keys(patch).sort().join(',')}`, (p) => {
    const pat = p.patterns.find((x) => x.id === id);
    if (!pat) return;
    if (patch.name !== undefined) pat.name = patch.name;
    if (patch.color !== undefined) pat.color = patch.color;
  }),
  movePattern: (id, toIndex) => commit(`movePattern:${id}`, (p) => {
    const i = p.patterns.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [pat] = p.patterns.splice(i, 1);
    p.patterns.splice(Math.max(0, Math.min(p.patterns.length, toIndex)), 0, pat);
  }),
  fillSteps: (patternId, channelId, every, offset = 0) => commit(`fillSteps:${patternId}:${channelId}:${Date.now()}`, (p) => {
    const d = channelData(p, patternId, channelId);
    if (d) d.steps = fill(d.steps as Step[], every, offset);
  }),
  rotateSteps: (patternId, channelId, by) => commit(`rotateSteps:${patternId}:${channelId}:${Date.now()}`, (p) => {
    const d = channelData(p, patternId, channelId);
    if (d) d.steps = rotate(d.steps as Step[], by);
  }),
  ...noteEditSlice(commit, get),
  setNotes: (patternId, channelId, notes) => {
    const list = notes.map(toNote);
    commit(`setNotes:${patternId}:${channelId}:${Date.now()}`, (p) => {
      const d = channelData(p, patternId, channelId);
      if (d) d.notes = list;
    });
    return list.map((n) => n.id);
  },
});

function applyEdit(p: Draft<Project>, patternId: Id, channelId: Id, edit: NoteEdit, added: Note[]) {
  const d = channelData(p, patternId, channelId);
  if (!d) return;
  if (edit.remove?.length) {
    const rm = new Set(edit.remove);
    d.notes = d.notes.filter((n) => !rm.has(n.id));
  }
  if (edit.update?.length) {
    const byId = new Map(edit.update.map((u) => [u.id, u]));
    for (const n of d.notes) {
      const u = byId.get(n.id);
      if (!u) continue;
      Object.assign(n, u, {
        id: n.id,
        start: Math.max(0, Math.round(u.start ?? n.start)),
        length: Math.max(1, Math.round(u.length ?? n.length)),
        midi: Math.max(0, Math.min(127, Math.round(u.midi ?? n.midi))),
        velocity: Math.max(0, Math.min(1, u.velocity ?? n.velocity)),
        pan: Math.max(-1, Math.min(1, u.pan ?? n.pan)),
      });
    }
  }
  d.notes.push(...added);
}

const asInput = (n: NoteLike): NoteInput => { const { id: _id, ...rest } = n; return rest; };

export const noteEditSlice = (commit: Commit, get: GetFn<StudioState>) => {
  const editNotes = (patternId: Id, channelId: Id, edit: NoteEdit): Id[] => {
    const added = (edit.add ?? []).map(toNote);
    commit(`editNotes:${patternId}:${channelId}:${Date.now()}`, (p) => applyEdit(p, patternId, channelId, edit, added));
    return added.map((n) => n.id);
  };
  const current = (patternId: Id, channelId: Id) =>
    get().project.patterns.find((x) => x.id === patternId)?.data[channelId]?.notes ?? [];

  const slice: Pick<PatternsSlice, 'editNotes' | 'addNotes' | 'updateNotes' | 'removeNotes' | 'applyNoteOp' | 'stampChord'> = {
    editNotes,
    addNotes: (patternId, channelId, notes) => editNotes(patternId, channelId, { add: notes }),
    updateNotes: (patternId, channelId, patches) => { editNotes(patternId, channelId, { update: patches }); },
    removeNotes: (patternId, channelId, noteIds) => { editNotes(patternId, channelId, { remove: noteIds }); },
    applyNoteOp: (patternId, channelId, op, noteIds) => {
      const all = current(patternId, channelId);
      const sel = noteIds ? all.filter((n) => noteIds.includes(n.id)) : all;
      if (!sel.length) return [];
      const result = runNoteOp(sel, op);
      const kept = new Set(result.filter((n) => n.id).map((n) => n.id!));
      const ids = editNotes(patternId, channelId, {
        remove: sel.filter((n) => !kept.has(n.id)).map((n) => n.id),
        update: result.filter((n) => n.id).map((n) => ({ ...n, id: n.id! })),
        add: result.filter((n) => !n.id).map(asInput),
      });
      return [...kept, ...ids];
    },
    stampChord: (patternId, channelId, rootMidi, chordId, opts) =>
      editNotes(patternId, channelId, { add: chordStamp(rootMidi, chordId, opts).map(asInput) }),
  };
  return slice;
};
