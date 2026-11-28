// generateBeat: spec + seed -> BeatPlan. Pure and deterministic, no store, DOM or audio access.
import { TICKS_PER_STEP } from '../model/types';
import type { Step } from '../model/types';
import type { NoteInput } from '../store/slices/patterns';
import { getManifest, rangeFor, resolveOptions } from '../engine/manifest';
import type { EngineManifest, InstrumentInfo } from '../engine/manifest';
import { DEFAULT_LABELS, FX_SOURCES, GENRE_PROFILES, LANE_FALLBACK, ROLE_FALLBACK } from './genres';
import type { BassPart, ChordPart, DrumLane, GenreProfile, LaneKey, MelodyPart, Src } from './genres';
import { chance, deriveSeed, mulberry32, pick, pickWeighted, randInt, rngFor } from './rng';
import type { Rng } from './rng';
import {
  SCALE_STEPS, SCALES, diatonicChord, fitRange, harmonyScale, isMinorish, keyToPc, nearestOctave, pc,
  romanDegree, scaleNotesIn, useFlats, voiceChord,
} from './theory';
import type { Chord } from './theory';
import type {
  ArrangementEntry, BeatPlan, BeatSpec, PlanChannel, PlanPattern, ScaleId, SectionId, TrackRole,
} from './types';

const STEPS_PER_BAR = 16;
const BAR = STEPS_PER_BAR * TICKS_PER_STEP;

const COLORS: Record<string, string> = {
  kick: '#ef4444', snare: '#f97316', clap: '#f59e0b', rim: '#eab308', ghost: '#eab308', hat: '#facc15', hatO: '#fde047',
  ride: '#a3e635', shaker: '#84cc16', perc: '#14b8a6', conga: '#14b8a6', metal: '#64748b', crash: '#fbbf24',
  riser: '#ec4899', impact: '#ec4899', bass: '#3b82f6', chords: '#a855f7', melody: '#22c55e',
};

interface Picked { src: Src; inst: InstrumentInfo; pad?: string; options: Record<string, string> }

interface Span { start: number; end: number; chord: Chord }

interface DrumHit { tick: number; velocity: number }

interface LaneState {
  lane: DrumLane;
  picked: Picked;
  template: string;
  /** Random numbers per (bar parity, step) that decide optional and ghost hits. */
  dice: number[][];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

// ---------- Manifest validation ----------

function validSource(insts: Map<string, InstrumentInfo>, s: Src): Picked | null {
  const inst = insts.get(s.id);
  if (!inst || !inst.available) return null;
  const pads = inst.pads ?? [];
  let pad: string | undefined;
  if (pads.length) {
    pad = s.pad ?? pads[0].id;
    if (!pads.some((p) => p.id === pad)) return null;
  } else if (s.pad) return null;
  for (const [key, val] of Object.entries(s.options ?? {})) {
    const o = inst.options?.find((x) => x.key === key);
    if (!o || !o.values.some((v) => v.id === val)) return null;
  }
  return { src: s, inst, pad, options: resolveOptions(inst, pad, s.options ?? {}) };
}

function choose(rng: Rng, insts: Map<string, InstrumentInfo>, srcs: Src[], fallback: Src[]): Picked | null {
  const ok = srcs.map((s) => validSource(insts, s)).filter((p): p is Picked => !!p);
  const r = rng(); // always consume, so availability does not shift later random choices
  if (ok.length) return pickWeighted(() => r, ok, (p) => p.src.w ?? 1);
  for (const s of fallback) {
    const p = validSource(insts, s);
    if (p) return p;
  }
  return null;
}

// ---------- Rhythm templates ----------

interface RHit { step: number; len: number; ch: string }

/** Pitched template: x/X/o start a note, '-' holds it. Steps relative to the template start. */
function parseTemplate(t: string): RHit[] {
  const out: RHit[] = [];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '-' && out.length && out[out.length - 1].step + out[out.length - 1].len === i) out[out.length - 1].len++;
    else if (c !== '.' && c !== '-') out.push({ step: i, len: 1, ch: c });
  }
  return out;
}

/** Template hits for `bars` bars, optional 'o' hits decided by `keep`. Result in ticks. */
function rhythmEvents(template: string, bars: number, keep: (bar: number, step: number, ch: string) => boolean) {
  const tbars = Math.max(1, Math.floor(template.length / STEPS_PER_BAR));
  const hits = parseTemplate(template);
  const out: { start: number; end: number; accent: boolean }[] = [];
  for (let b = 0; b < bars; b++) {
    const tb = b % tbars;
    for (const h of hits) {
      if (h.step < tb * STEPS_PER_BAR || h.step >= (tb + 1) * STEPS_PER_BAR) continue;
      const step = h.step - tb * STEPS_PER_BAR;
      if ((h.ch === 'o' || h.ch === 'g') && !keep(b, step, h.ch)) continue;
      const start = b * BAR + step * TICKS_PER_STEP;
      const len = Math.min(h.len, STEPS_PER_BAR * tbars - h.step);
      out.push({ start, end: start + len * TICKS_PER_STEP, accent: h.ch === 'X' });
    }
  }
  return out;
}

/** Cuts events at chord boundaries, so a held note re-strikes on the new chord. */
function splitAtSpans<T extends { start: number; end: number }>(events: T[], spans: Span[]): T[] {
  const out: T[] = [];
  for (const e of events) {
    let s = e.start;
    for (const sp of spans) {
      if (sp.start > s && sp.start < e.end) {
        out.push({ ...e, start: s, end: sp.start });
        s = sp.start;
      }
    }
    out.push({ ...e, start: s, end: e.end });
  }
  return out.sort((a, b) => a.start - b.start);
}

const spanAt = (spans: Span[], tick: number) => spans.find((s) => tick >= s.start && tick < s.end) ?? spans[spans.length - 1];

// ---------- Harmony ----------

function chooseProgression(rng: Rng, profile: GenreProfile, keyPc: number, scale: ScaleId, size: number, flats: boolean): Chord[] {
  const fam = isMinorish(scale) ? 'minor' : 'major';
  const lists = profile.progressions[fam].length ? profile.progressions[fam] : profile.progressions[fam === 'minor' ? 'major' : 'minor'];
  const progs = lists.map((p) => p.map((r) => diatonicChord(keyPc, scale, romanDegree(r), size, flats)));
  const clean = progs.filter((p) => p.every((c) => c.quality === 'maj' || c.quality === 'min'));
  if (clean.length) return pick(rng, clean);
  // Exotic scale (e.g. lydian, harmonic minor): replace dim/aug chords with the tonic.
  const tonic = diatonicChord(keyPc, scale, 0, size, flats);
  return pick(rng, progs).map((c) => (c.quality === 'maj' || c.quality === 'min' ? c : tonic));
}

function buildSpans(prog: Chord[], bars: number, chordBars: number): Span[] {
  const span = bars >= 4 ? BAR * Math.min(chordBars, bars) : BAR / 2;
  const total = bars * BAR;
  const out: Span[] = [];
  for (let i = 0, t = 0; t < total; i++, t += span) out.push({ start: t, end: Math.min(total, t + span), chord: prog[i % prog.length] });
  return out;
}

// ---------- Sections ----------

const SECTION_PARTS: Record<SectionId, { drums: boolean; bass: boolean; chords: boolean; melody: 'full' | 'thin' | false }> = {
  intro: { drums: true, bass: false, chords: true, melody: false },
  verse: { drums: true, bass: true, chords: true, melody: 'thin' },
  build: { drums: true, bass: false, chords: true, melody: false },
  drop: { drums: true, bass: true, chords: true, melody: 'full' },
  break: { drums: false, bass: false, chords: true, melody: 'full' },
  outro: { drums: true, bass: false, chords: true, melody: false },
};

function laneActive(key: LaneKey, section: SectionId, fourOnFloor: boolean): boolean {
  switch (section) {
    case 'drop': return true;
    case 'verse': return key !== 'hatO' && key !== 'crash';
    case 'build': return key === 'kick' || key === 'hat' || key === 'snare' || key === 'clap';
    case 'intro':
    case 'outro': return ['hat', 'shaker', 'perc', 'ride', 'conga'].includes(key) || (fourOnFloor && key === 'kick');
    case 'break': return false;
  }
}

// ---------- Drums ----------

function drumHits(st: LaneState, section: SectionId, bars: number, cx: number, seed: number): DrumHit[] {
  const { lane } = st;
  const scale = section === 'drop' ? 1 : section === 'verse' ? 0.6 : 0.5;
  const pO = (0.15 + 0.7 * cx) * scale;
  const pG = (0.1 + 0.8 * cx) * scale;
  const hum = rngFor(seed, `hum:${lane.key}:${section}`);
  const events = rhythmEvents(st.template, bars, (b, step, ch) => st.dice[b % 2][step] < (ch === 'g' ? pG : pO));
  const tbars = Math.max(1, Math.floor(st.template.length / STEPS_PER_BAR));
  return events.map((e) => {
    const step = Math.round((e.start % (BAR * tbars)) / TICKS_PER_STEP);
    const ch = st.template[step] ?? 'x';
    const base = ch === 'X' ? 0.98 : ch === 'x' ? 0.82 : ch === 'o' ? 0.68 : 0.32;
    return { tick: e.start, velocity: round2(clamp(base + (hum() - 0.5) * (ch === 'X' ? 0.04 : 0.1), 0.1, 1)) };
  });
}

function fillHits(bars: number, cx: number): DrumHit[] {
  const steps = cx < 0.4 ? [12, 14, 15] : cx < 0.75 ? [12, 13, 14, 15] : [8, 10, 12, 13, 14, 15];
  return steps.map((s, i) => ({ tick: (bars - 1) * BAR + s * TICKS_PER_STEP, velocity: round2(0.55 + (0.4 * i) / (steps.length - 1)) }));
}

function snareRoll(bars: number): DrumHit[] {
  const out: DrumHit[] = [];
  const total = bars * STEPS_PER_BAR;
  for (let s = 0; s < total; s++) {
    const bar = Math.floor(s / STEPS_PER_BAR);
    const pos = s / total;
    const every = bars === 1 ? (s < 8 ? 2 : 1) : bar === bars - 1 ? 1 : pos >= 0.5 ? 2 : 4;
    if (s % every === 0) out.push({ tick: s * TICKS_PER_STEP, velocity: round2(0.35 + 0.6 * pos) });
  }
  return out;
}

interface Roll { from: number; to: number; notes: { start: number; length: number; velocity: number }[] }

/** Trap hat rolls: 1/32, 1/64 and triplets, as piano roll notes replacing the steps they cover. */
function hatRolls(rng: Rng, bars: number, cx: number, section: SectionId): Roll[] {
  const out: Roll[] = [];
  const base = (0.06 + 0.32 * cx) * (section === 'verse' ? 0.6 : 1);
  for (let b = 0; b < bars; b++) {
    for (let beat = 0; beat < 4; beat++) {
      const p = base * (beat === 3 ? 1.6 : beat === 1 ? 1 : 0.6);
      if (!chance(rng, p)) continue;
      const type = pickWeighted(rng, ['r32', 'trip16', 'trip8', 'r64'] as const, (t) =>
        t === 'r32' ? 3 : t === 'trip16' ? 1 + cx : t === 'trip8' ? 1.5 - cx : cx > 0.7 ? 1 : 0);
      const beatTick = b * BAR + beat * 4 * TICKS_PER_STEP;
      const up = chance(rng, 0.6);
      const make = (from: number, count: number, len: number): Roll => ({
        from, to: from + count * len,
        notes: Array.from({ length: count }, (_, i) => {
          const t = count > 1 ? i / (count - 1) : 1;
          return { start: from + i * len, length: len, velocity: round2(0.4 + 0.35 * (up ? t : 1 - t)) };
        }),
      });
      if (type === 'r32') out.push(make(beatTick + 2 * TICKS_PER_STEP, 4, TICKS_PER_STEP / 2));
      else if (type === 'trip16') out.push(make(beatTick, 6, (4 * TICKS_PER_STEP) / 6));
      else if (type === 'trip8') out.push(make(beatTick, 3, (4 * TICKS_PER_STEP) / 3));
      else out.push(make(beatTick + 3 * TICKS_PER_STEP, 4, TICKS_PER_STEP / 4));
    }
  }
  return out;
}

function toSteps(hits: DrumHit[], stepCount: number): (boolean | Partial<Step>)[] {
  const steps: (boolean | Partial<Step>)[] = Array.from({ length: stepCount }, () => false);
  for (const h of hits) {
    const i = Math.round(h.tick / TICKS_PER_STEP);
    if (i >= 0 && i < stepCount) steps[i] = { on: true, velocity: h.velocity };
  }
  return steps;
}

// ---------- Bass ----------

interface PartCtx {
  spans: Span[];
  bars: number;
  cx: number;
  keyPc: number;
  scale: ScaleId;
  range: [number, number];
}

function bassNotes(ctx: PartCtx, part: BassPart, seed: number, template: string, kickTicks: number[] | null): NoteInput[] {
  const { spans, bars, cx, range: [lo, hi] } = ctx;
  const rng = mulberry32(seed);
  const total = bars * BAR;
  let events: { start: number; end: number; accent: boolean }[];
  if (part.style === '808' && kickTicks) {
    const starts = [...new Set([...kickTicks, ...spans.map((s) => s.start)])].filter((t) => t < total).sort((a, b) => a - b);
    events = starts.map((s, i) => ({ start: s, end: Math.min(starts[i + 1] ?? total, s + BAR), accent: false }));
  } else {
    events = rhythmEvents(template, bars, () => chance(rng, 0.2 + 0.6 * cx));
  }
  events = splitAtSpans(events, spans);
  const rootAt = (c: Chord) => fitRange(nearestOctave(c.rootPc, part.center), lo, hi);
  const up = (m: number) => (m + 12 <= hi ? m + 12 : m);
  const harmony = harmonyScale(ctx.scale);
  const out: NoteInput[] = [];
  spans.forEach((sp, si) => {
    const inSpan = events.filter((e) => e.start >= sp.start && e.start < sp.end);
    const root = rootAt(sp.chord);
    const next = spans[(si + 1) % spans.length].chord;
    inSpan.forEach((e, k) => {
      let midi = root;
      const r = rng();
      if (k > 0) {
        if (part.octaves === 'alt') midi = k % 2 === 1 ? up(root) : root;
        else if (part.octaves === 'some' && r < 0.05 + 0.25 * cx) midi = up(root);
        else if (part.fifths && r < 0.15 + 0.4 * cx) midi = fitRange(root + pc(sp.chord.pcs[2] - sp.chord.rootPc), lo, hi);
        const last = k === inSpan.length - 1;
        if (part.approach && last && next.rootPc !== sp.chord.rootPc && e.start >= sp.end - BAR / 4 && chance(rng, 0.3 + 0.5 * cx)) {
          const target = rootAt(next);
          const near = scaleNotesIn(ctx.keyPc, harmony, lo, hi).filter((m) => Math.abs(m - target) <= 2 && m !== target);
          if (near.length) midi = near.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
        }
      }
      const length = Math.max(TICKS_PER_STEP / 2, e.end - e.start - (part.style === '808' ? 0 : 4));
      out.push({ start: e.start, length, midi, velocity: round2(k === 0 ? 0.9 : 0.78 + (rng() - 0.5) * 0.08) });
    });
  });
  return out;
}

// ---------- Chords ----------

function chordNotes(ctx: PartCtx, part: ChordPart, seed: number, template: string, section: SectionId): NoteInput[] {
  const { spans, bars, cx, range: [instLo, instHi] } = ctx;
  const rng = mulberry32(seed);
  let lo = Math.max(instLo, part.center - 14);
  let hi = Math.min(instHi, part.center + 14);
  if (hi - lo < 12) { lo = instLo; hi = instHi; }
  let prev: number[] | undefined;
  const voicings = spans.map((sp) => (prev = voiceChord(sp.chord.pcs, part.center, lo, hi, prev)));
  const arp = part.arp && section !== 'break';
  const tmpl = section === 'break' ? 'x---------------' : template;
  const events = splitAtSpans(rhythmEvents(tmpl, bars, () => chance(rng, 0.2 + 0.6 * cx)), spans);
  const vel = section === 'intro' || section === 'outro' ? 0.55 : 0.72;
  const out: NoteInput[] = [];
  let arpIndex = 0;
  for (const e of events) {
    const si = spans.findIndex((s) => e.start >= s.start && e.start < s.end);
    const v = voicings[Math.max(0, si)];
    const velocity = round2(clamp(vel + (e.accent ? 0.1 : 0) + (rng() - 0.5) * 0.06, 0.1, 1));
    if (arp) {
      const top = v[v.length - 1] + 12 <= instHi ? [v[0] + 12] : [];
      const seq = [...v, ...top, ...v.slice(1).reverse()];
      out.push({ start: e.start, length: Math.max(12, e.end - e.start - 2), midi: seq[arpIndex++ % seq.length], velocity });
    } else {
      for (const midi of v) out.push({ start: e.start, length: Math.max(12, e.end - e.start - 2), midi, velocity });
    }
  }
  return out;
}

// ---------- Melody ----------

function melodyNotes(ctx: PartCtx, part: MelodyPart, seed: number, templates: string[], mode: 'full' | 'thin'): NoteInput[] {
  const { spans, bars, cx, keyPc, scale, range: [instLo, instHi] } = ctx;
  let lo = Math.max(instLo, part.center - 10);
  let hi = Math.min(instHi, part.center + 12);
  if (hi - lo < 12) { lo = Math.max(instLo, Math.min(lo, hi - 12)); hi = Math.min(instHi, lo + 19); }
  const notes = scaleNotesIn(keyPc, scale, lo, hi);
  if (!notes.length) return [];
  const motifRng = mulberry32(seed);
  const motifs = Array.from({ length: part.motifBars }, (_, i) => {
    const t = templates[i % templates.length];
    const keepO = Array.from({ length: STEPS_PER_BAR }, () => motifRng());
    return rhythmEvents(t.slice(0, STEPS_PER_BAR), 1, (_b, step) => keepO[step] < 0.25 + 0.6 * cx);
  });
  const anchorIdx = Math.floor(notes.length * (0.35 + 0.3 * motifRng()));
  const idxOf = (m: number) => notes.indexOf(m);
  const chordTones = (c: Chord) => notes.filter((m) => c.pcs.includes(pc(m)));
  const nearestOf = (cands: number[], target: number) =>
    cands.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a), cands[0]);

  const out: NoteInput[] = [];
  for (let b = 0; b < bars; b++) {
    const mb = b % part.motifBars;
    const role = b === bars - 1 && bars >= 4 && cx > 0.4 ? 'end' : part.motifBars === 2 ? (mb === 0 ? 'call' : 'resp') : b % 2 ? 'resp' : 'call';
    if (mode === 'thin' && (role === 'resp' || role === 'end')) continue;
    const first = mulberry32(deriveSeed(seed, `bar${mb}`));
    const second = mulberry32(deriveSeed(seed, `bar${mb}:${role}`));
    const hits = motifs[mb];
    let prev = notes[anchorIdx];
    hits.forEach((h, i) => {
      const r = h.start >= BAR / 2 ? second : first;
      const tick = b * BAR + h.start;
      const chord = spanAt(spans, tick).chord;
      const step = Math.round(h.start / TICKS_PER_STEP);
      const strong = i === 0 || step % 8 === 0 || (step % 4 === 0 && h.end - h.start >= 2 * TICKS_PER_STEP);
      const centerPull = idxOf(prev) > notes.length * 0.7 ? -1 : idxOf(prev) < notes.length * 0.3 ? 1 : 0;
      const move = pickWeighted(r, [-3, -2, -1, 0, 1, 2, 3, 4], (m) =>
        (m === 0 ? 1 : Math.abs(m) === 1 ? 4 : Math.abs(m) === 2 ? 2.5 : 0.8) * (Math.sign(m) === centerPull ? 1.8 : 1));
      let idx = idxOf(prev) + move;
      if (idx < 0) idx = -idx;
      if (idx >= notes.length) idx = Math.max(0, 2 * (notes.length - 1) - idx);
      let midi = notes[clamp(idx, 0, notes.length - 1)];
      const tones = chordTones(chord);
      const lastOfPhrase = i === hits.length - 1 && (role === 'resp' || role === 'end');
      if (lastOfPhrase && tones.length) {
        const roots = tones.filter((m) => pc(m) === chord.rootPc);
        midi = nearestOf(roots.length ? roots : tones, midi);
      } else if (strong && tones.length) {
        midi = nearestOf(tones, midi);
      }
      prev = midi;
      const velocity = round2(clamp((strong ? 0.85 : 0.72) + (r() - 0.5) * 0.08, 0.1, 1));
      out.push({ start: tick, length: Math.max(12, h.end - h.start - 3), midi, velocity });
    });
  }
  return out;
}

// ---------- Plan ----------

const scaleName = (s: ScaleId) => SCALES.find((x) => x.id === s)?.name ?? s;

/**
 * Generates a beat plan from a spec. Deterministic: the same spec and seed give the same plan.
 * Needs the instrument manifest (loadManifest() in the app, or pass one in Node).
 */
export function generateBeat(spec: BeatSpec, seed: number, manifest: EngineManifest | null = getManifest()): BeatPlan {
  if (!manifest) throw new Error('Das Instrument-Manifest ist nicht geladen. Erst loadManifest() abwarten oder ein Manifest übergeben.');
  const found = Object.hasOwn(GENRE_PROFILES, spec.genre) ? GENRE_PROFILES[spec.genre] : undefined;
  if (!found) throw new Error(`Unbekanntes Genre: ${spec.genre}`);
  const profile = found;
  const insts = new Map(manifest.instruments.map((i) => [i.id, i]));
  const notes: string[] = [];

  seed = Math.floor(Math.abs(seed)) >>> 0;
  const main = rngFor(seed, 'main');
  const key = spec.key ?? profile.defaultKey;
  const keyPc = keyToPc(key);
  const scale: ScaleId = spec.scale && Object.hasOwn(SCALE_STEPS, spec.scale) ? spec.scale : profile.defaultScale;
  const flats = useFlats(key, scale);
  const bpmDefault = randInt(main, profile.bpmRange[0], profile.bpmRange[1]);
  const bpm = clamp(Math.round(spec.bpm ?? bpmDefault), 20, 400);
  const swing = round2(Math.round((profile.swing[0] + main() * (profile.swing[1] - profile.swing[0])) * 20) / 20);
  const cx = clamp(spec.complexity ?? 0.5, 0, 1);
  const bars = [1, 2, 4, 8].reduce((a, b) => (Math.abs(b - (spec.bars ?? 4)) < Math.abs(a - (spec.bars ?? 4)) ? b : a));
  const sections = spec.sections ?? false;
  const parts: Record<TrackRole, boolean> = { drums: true, bass: true, chords: true, melody: true, ...spec.parts };
  const roleSeed = (r: TrackRole) => (spec.partSeeds?.[r] ?? deriveSeed(seed, r)) >>> 0;

  // Harmony comes from the chord seed; bass and melody follow it.
  const chordRng = rngFor(roleSeed('chords'), 'chords');
  const prog = chooseProgression(chordRng, profile, keyPc, scale, profile.chords.size, flats);
  const spans = buildSpans(prog, bars, profile.chordBars ?? 1);
  const chordTemplate = pick(chordRng, profile.chords.rhythms);
  const chordPick = choosePart(chordRng, 'chords');

  const bassRng = rngFor(roleSeed('bass'), 'bass');
  const bassTemplate = profile.bass.rhythms.length ? pick(bassRng, profile.bass.rhythms) : '';
  const bassPick = choosePart(bassRng, 'bass');

  const melRng = rngFor(roleSeed('melody'), 'melody');
  const melTemplates = [pick(melRng, profile.melody.rhythms), pick(melRng, profile.melody.rhythms)];
  const melPick = choosePart(melRng, 'melody');

  function choosePart(rng: Rng, role: 'bass' | 'chords' | 'melody'): Picked | null {
    const want = spec.instruments?.[role];
    if (want) {
      const p = validSource(insts, { id: want.instrumentId, options: want.options });
      rng();
      if (p && !p.inst.pads?.length && p.inst.pitched !== false) return p;
      notes.push(`${want.instrumentId} passt nicht als ${roleLabel(role)}, nehme die Genre-Auswahl.`);
    }
    const part = profile[role];
    const p = choose(rng, insts, part.src, ROLE_FALLBACK[role]);
    if (p && !part.src.includes(p.src)) notes.push(`${roleLabel(role)}: Ersatzinstrument ${p.inst.name}.`);
    return p;
  }

  // Drum lanes are always resolved: the 808 follows the kick even without drums.
  const drumRng = rngFor(roleSeed('drums'), 'drums');
  const lanes: LaneState[] = [];
  for (const lane of profile.drums) {
    const template = pick(drumRng, lane.bars);
    const dice = [0, 1].map(() => Array.from({ length: STEPS_PER_BAR }, () => drumRng()));
    const picked = choose(drumRng, insts, lane.src, LANE_FALLBACK[lane.key]);
    if (!picked) { notes.push(`${lane.name}: kein passendes Instrument im Manifest.`); continue; }
    if (cx < (lane.minCx ?? 0)) continue;
    if (lane.key === 'crash' && !sections) continue;
    lanes.push({ lane, picked, template, dice });
  }
  const drumSeed = roleSeed('drums');

  // ---------- Channels ----------
  const channels: PlanChannel[] = [];
  const sidechain = !!profile.mix.sidechain;
  const rootIn = (inst: InstrumentInfo, options: Record<string, string>, center: number) => {
    const [lo, hi] = rangeFor(inst, options);
    return fitRange(nearestOctave(keyPc, center), lo, hi);
  };
  const padRoot = (inst: InstrumentInfo, options: Record<string, string>) => {
    const [lo, hi] = rangeFor(inst, options);
    return clamp(60, lo, hi);
  };

  if (parts.drums) {
    for (const { lane, picked } of lanes) {
      const pitched = !picked.pad && picked.inst.pitched !== false;
      channels.push({
        key: lane.key, role: 'drums', name: lane.name, instrumentId: picked.inst.id, pad: picked.pad, options: picked.options,
        rootMidi: lane.pitchedCenter !== undefined ? rootIn(picked.inst, picked.options, lane.pitchedCenter)
          : pitched ? rootIn(picked.inst, picked.options, lane.root ?? 60) : padRoot(picked.inst, picked.options),
        volume: lane.vol ?? 0.8, pan: lane.pan ?? 0, color: COLORS[lane.key],
        mixGroup: lane.key === 'kick' && sidechain ? 'kick' : 'drums',
        mono: lane.pitchedCenter !== undefined ? true : undefined,
        cutGroup: lane.cut,
      });
    }
    if (sections && profile.risers) {
      for (const fx of ['riser', 'impact'] as const) {
        const p = validSource(insts, FX_SOURCES[fx]);
        if (!p) continue;
        channels.push({
          key: fx, role: 'drums', name: fx === 'riser' ? 'Riser' : 'Impact', instrumentId: p.inst.id, pad: p.pad, options: p.options,
          rootMidi: padRoot(p.inst, p.options), volume: fx === 'riser' ? 0.55 : 0.7, pan: 0, color: COLORS[fx], mixGroup: 'music',
        });
      }
    }
  }
  const pitchedChannel = (role: 'bass' | 'chords' | 'melody', p: Picked | null, name: string, part: { center: number; vol?: number; pan?: number }) => {
    if (!parts[role]) return;
    if (!p) { notes.push(`${roleLabel(role)}: kein Instrument verfügbar.`); return; }
    channels.push({
      key: role, role, name, instrumentId: p.inst.id, pad: p.pad, options: p.options,
      rootMidi: rootIn(p.inst, p.options, part.center), volume: part.vol ?? 0.7, pan: part.pan ?? 0, color: COLORS[role],
      mixGroup: role === 'bass' ? 'bass' : 'music', mono: role === 'bass' ? true : undefined,
    });
  };
  pitchedChannel('bass', bassPick, profile.bass.style === '808' && bassPick?.inst.id === 'sub808' ? '808' : 'Bass', profile.bass);
  pitchedChannel('chords', chordPick, 'Akkorde', profile.chords);
  pitchedChannel('melody', melPick, 'Melodie', profile.melody);
  const byKey = new Map(channels.map((c) => [c.key, c]));

  // ---------- Patterns ----------
  const arrangement: ArrangementEntry[] = sections ? profile.arrangement.map((a) => ({ ...a })) : [{ section: 'drop', bars: Math.max(8, bars) }];
  const sectionList = [...new Set(arrangement.map((a) => a.section))];
  const labels = { ...DEFAULT_LABELS, ...profile.labels };
  const stepCount = bars * STEPS_PER_BAR;
  const kickLane = lanes.find((l) => l.lane.key === 'kick');
  const rollLane = lanes.find((l) => l.lane.fill) ?? lanes.find((l) => l.lane.key === 'snare' || l.lane.key === 'clap');

  const ctxFor = (p: Picked): PartCtx => ({ spans, bars, cx, keyPc, scale, range: rangeFor(p.inst, p.options) });

  const patterns: PlanPattern[] = sectionList.map((section) => {
    const data: PlanPattern['data'] = {};
    const use = SECTION_PARTS[section];
    let kickTicks: number[] = [];

    for (const st of lanes) {
      const { lane } = st;
      if (!laneActive(lane.key, section, profile.fourOnFloor)) continue;
      let hits: DrumHit[];
      if (lane.key === 'crash') hits = section === 'drop' ? [{ tick: 0, velocity: 0.85 }] : [];
      else if (section === 'build' && st === rollLane) hits = snareRoll(bars);
      else {
        hits = drumHits(st, section, bars, cx, drumSeed);
        if (section === 'build' && lane.key === 'kick') hits = hits.filter((h) => h.tick < (bars === 1 ? BAR / 2 : (bars - 1) * BAR));
        if (lane.fill && (section === 'drop' || section === 'verse') && chance(rngFor(drumSeed, `fill:${section}`), (0.25 + 0.6 * cx) * (section === 'verse' ? 0.5 : 1))) {
          const fill = fillHits(bars, cx);
          hits = [...hits.filter((h) => h.tick < fill[0].tick), ...fill];
        }
      }
      if (lane.key === 'kick') kickTicks = hits.map((h) => h.tick);
      const ch = byKey.get(lane.key);
      if (!ch || !hits.length) continue;
      if (lane.pitchedCenter !== undefined) {
        const [lo, hi] = rangeFor(st.picked.inst, st.picked.options);
        data[lane.key] = {
          notes: hits.map((h, i) => {
            const next = hits[i + 1]?.tick ?? bars * BAR;
            return {
              start: h.tick, length: Math.max(TICKS_PER_STEP, Math.min(next - h.tick, 4 * TICKS_PER_STEP) - 18),
              midi: fitRange(nearestOctave(spanAt(spans, h.tick).chord.rootPc, lane.pitchedCenter!), lo, hi), velocity: h.velocity,
            };
          }),
        };
        continue;
      }
      const entry: { steps?: (boolean | Partial<Step>)[]; notes?: NoteInput[] } = {};
      if (lane.rolls && (section === 'drop' || section === 'verse')) {
        const rolls = hatRolls(rngFor(drumSeed, `rolls:${section}`), bars, cx, section);
        hits = hits.filter((h) => !rolls.some((r) => h.tick >= r.from && h.tick < r.to));
        entry.notes = rolls.flatMap((r) => r.notes.map((n) => ({ ...n, midi: ch.rootMidi, pad: ch.pad })));
      }
      entry.steps = toSteps(hits, stepCount);
      data[lane.key] = entry;
    }
    if (section === 'build' && byKey.has('riser')) {
      data.riser = { steps: toSteps([{ tick: Math.max(0, bars - 2) * BAR, velocity: 0.8 }], stepCount) };
    }
    if (section === 'drop' && byKey.has('impact')) data.impact = { steps: toSteps([{ tick: 0, velocity: 0.9 }], stepCount) };

    if (use.bass && byKey.has('bass') && bassPick) {
      const ticks = profile.bass.style === '808' ? (kickTicks.length ? kickTicks : kickLane ? drumHits(kickLane, 'drop', bars, cx, drumSeed).map((h) => h.tick) : [0]) : null;
      data.bass = { notes: bassNotes(ctxFor(bassPick), profile.bass, deriveSeed(roleSeed('bass'), `notes:${section}`), bassTemplate, ticks) };
    }
    if (use.chords && byKey.has('chords') && chordPick) {
      data.chords = { notes: chordNotes(ctxFor(chordPick), profile.chords, deriveSeed(roleSeed('chords'), `notes:${section}`), chordTemplate, section) };
    }
    if (use.melody && byKey.has('melody') && melPick) {
      data.melody = { notes: melodyNotes(ctxFor(melPick), profile.melody, deriveSeed(roleSeed('melody'), 'motif'), melTemplates, use.melody) };
    }
    const name = sections ? `${profile.name} ${labels[section]}` : `${profile.name} Beat`;
    return { section, name, stepCount, data };
  });

  // ---------- Summary ----------
  const chordNames = prog.map((c) => c.symbol);
  const drumNames = channels.filter((c) => c.role === 'drums').map((c) => c.name);
  const instName = (p: Picked | null) => (p ? p.inst.name : 'nichts');
  const lines = [
    `${profile.name} in ${key} ${scaleName(scale)}, ${bpm} BPM, ${bars} ${bars === 1 ? 'Takt' : 'Takte'}${swing > 0 ? `, Swing ${Math.round(swing * 100)} %` : ''}.`,
    parts.drums && drumNames.length ? `Drums: ${drumNames.join(', ')}.` : '',
    parts.bass ? `Bass auf ${instName(bassPick)}.` : '',
    `Akkorde ${chordNames.join(' ')}${parts.chords ? ` auf ${instName(chordPick)}` : ''}.`,
    parts.melody ? `Melodie auf ${instName(melPick)}.` : '',
    sections ? `Abschnitte: ${arrangement.map((a) => `${labels[a.section]} ${a.bars}`).join(', ')} Takte.` : '',
    ...notes,
  ];

  return {
    spec: { ...spec, key, scale, bpm, complexity: cx, bars, sections, parts },
    seed, genre: profile.id, key, scale, bpm, swing, timeSig: { ...profile.timeSig },
    chords: chordNames, channels, patterns, arrangement,
    mix: {
      ...profile.mix,
      fx: profile.mix.fx.filter((f) => f.group !== 'kick' || sidechain).map((f) => ({ ...f, params: f.params && { ...f.params } })),
      volumes: { ...profile.mix.volumes },
    },
    summary: lines.filter(Boolean).join(' '),
  };
}

function roleLabel(role: TrackRole) {
  return role === 'drums' ? 'Drums' : role === 'bass' ? 'Bass' : role === 'chords' ? 'Akkorde' : 'Melodie';
}

