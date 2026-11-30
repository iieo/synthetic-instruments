// Text notation shared by the system prompt, the tools and the approval cards.
import { getInstrument } from '../engine/manifest';
import { ticksPerBar, ticksPerBeat } from '../model/time';
import { MASTER_ID, TICKS_PER_STEP, type Channel, type MixerTrack, type Note, type Pattern, type Project, type Step, type TimeSignature } from '../model/types';
import { getProject } from '../store';
import { resolveCurrentPatternId } from '../store/session';

// Input limits for the AI tools.
export const MAX_NOTES_PER_CALL = 2000;
export const MAX_CHANNEL_NOTES = 5000;
/** Notes must end inside this many bars of a pattern. */
export const MAX_NOTE_BARS = 64;
/** Clips must end inside this many bars of the song. */
export const MAX_SONG_BARS = 1000;
export const MAX_ARRANGE_ACTIONS = 200;

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** 60 -> "C4" (English names, sharps). */
export const noteName = (midi: number) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

/** "C4", "c#3", "Bb2", "H3" (German B) or a MIDI number as text -> MIDI, or null. */
export function parseNoteName(s: string): number | null {
  const t = s.trim();
  if (/^\d{1,3}$/.test(t)) { const n = Number(t); return n <= 127 ? n : null; }
  const m = /^([A-Ha-h])([#b]?)(-?\d)$/.exec(t);
  if (!m) return null;
  const base: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };
  const midi = (Number(m[3]) + 1) * 12 + base[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return midi >= 0 && midi <= 127 ? midi : null;
}

/** "Takt.Beat.Step", 1-based, optional 4th part ticks inside the step (0..23). A plain integer is ticks. */
export function parsePosition(s: string, ts: TimeSignature): number {
  const t = s.trim();
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/.exec(t);
  if (!m) throw new Error(`Position "${s}" nicht lesbar, erwartet Takt.Beat.Step wie 1.1.1 oder Ticks`);
  const [bar, beat, step, tick] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 0)];
  const stepsPerBeat = ticksPerBeat(ts) / TICKS_PER_STEP;
  if (bar < 1 || beat < 1 || beat > ts.num || step < 1 || step > stepsPerBeat || tick >= TICKS_PER_STEP) {
    throw new Error(`Position "${s}" außerhalb des Takts (${ts.num} Beats, ${stepsPerBeat} Steps pro Beat)`);
  }
  return (bar - 1) * ticksPerBar(ts) + (beat - 1) * ticksPerBeat(ts) + (step - 1) * TICKS_PER_STEP + tick;
}

export function formatPos(tick: number, ts: TimeSignature): string {
  const bar = Math.floor(tick / ticksPerBar(ts)) + 1;
  const inBar = tick % ticksPerBar(ts);
  const beat = Math.floor(inBar / ticksPerBeat(ts)) + 1;
  const inBeat = inBar % ticksPerBeat(ts);
  const step = Math.floor(inBeat / TICKS_PER_STEP) + 1;
  const rest = inBeat % TICKS_PER_STEP;
  return `${bar}.${beat}.${step}${rest ? `.${rest}` : ''}`;
}

/** "4" or "4s" steps, "1.5b" beats, "2bar" bars, "36t" ticks. */
export function parseLength(s: string, ts: TimeSignature): number {
  const m = /^(\d+(?:\.\d+)?)\s*(s|b|bar|t)?$/.exec(s.trim().toLowerCase());
  if (!m) throw new Error(`Länge "${s}" nicht lesbar, erwartet z. B. 4 (Steps), 2b (Beats), 1bar oder 36t (Ticks)`);
  const v = Number(m[1]);
  const unit = m[2] ?? 's';
  const ticks = unit === 's' ? v * TICKS_PER_STEP : unit === 'b' ? v * ticksPerBeat(ts) : unit === 'bar' ? v * ticksPerBar(ts) : v;
  if (ticks < 1) throw new Error(`Länge "${s}" ist zu kurz`);
  return Math.round(ticks);
}

export function formatLength(ticks: number, ts: TimeSignature): string {
  if (ticks % ticksPerBar(ts) === 0) return `${ticks / ticksPerBar(ts)}bar`;
  if (ticks % TICKS_PER_STEP === 0) return `${ticks / TICKS_PER_STEP}s`;
  return `${ticks}t`;
}

/** One Piano Roll note as "Position Tonhöhe Länge Velocity … [id]" (get_pattern and the studio context). */
export function formatNote(n: Note, c: Channel, ts: TimeSignature): string {
  const pitch = n.pad ?? (getInstrument(c.instrumentId)?.pitched === false ? (c.pad ?? noteName(n.midi)) : noteName(n.midi));
  return `${formatPos(n.start, ts)} ${pitch} ${formatLength(n.length, ts)} v${round(n.velocity)}${n.pan ? ` pan ${round(n.pan)}` : ''}${n.mute ? ' stumm' : ''}${n.slide ? ' slide' : ''} [${n.id}]`;
}

// ---------- step strings ----------

export const VEL = { loud: 0.95, normal: 0.78, ghost: 0.4 };

/** "x..x..X.o..." -> steps. X loud, x normal, o ghost, '.' or '-' off. Spaces and '|' are ignored. */
export function parseSteps(s: string): Partial<Step>[] {
  const out: Partial<Step>[] = [];
  for (const c of s.replace(/[\s|]/g, '')) {
    if (c === 'X') out.push({ on: true, velocity: VEL.loud });
    else if (c === 'x') out.push({ on: true, velocity: VEL.normal });
    else if (c === 'o' || c === 'O') out.push({ on: true, velocity: VEL.ghost });
    else if (c === '.' || c === '-' || c === '_') out.push({ on: false });
    else throw new Error(`Zeichen "${c}" im Step-Muster nicht erlaubt (X, x, o, .)`);
  }
  return out;
}

export function formatSteps(steps: Step[], stepCount: number): string {
  let s = '';
  for (let i = 0; i < stepCount; i++) {
    const st = steps[i];
    if (i && i % 16 === 0) s += '|';
    s += !st?.on ? '.' : st.velocity >= 0.9 ? 'X' : st.velocity <= 0.5 ? 'o' : 'x';
  }
  return s;
}

// ---------- lookups (id or name) ----------

const norm = (s: string) => s.trim().toLowerCase();

export function findChannel(project: Project, ref: string): Channel {
  const c = project.channels.find((x) => x.id === ref) ?? unique(project.channels.filter((x) => norm(x.name) === norm(ref)), ref, 'Channel');
  if (!c) throw new Error(`Channel "${ref}" gibt es nicht. Vorhandene: ${project.channels.map((x) => `${x.id} (${x.name})`).join(', ') || 'keine'}`);
  return c;
}

export function findPattern(project: Project, ref: string | null): Pattern {
  if (ref === null || ref === '' || ref === 'current') return project.patterns.find((p) => p.id === resolveCurrentPatternId())!;
  const p = project.patterns.find((x) => x.id === ref) ?? unique(project.patterns.filter((x) => norm(x.name) === norm(ref)), ref, 'Pattern');
  if (!p) throw new Error(`Pattern "${ref}" gibt es nicht. Vorhandene: ${project.patterns.map((x) => `${x.id} (${x.name})`).join(', ')}`);
  return p;
}

/** "master", "M", an insert number ("3"), a track id or a track name. */
export function findMixerTrack(project: Project, ref: string): MixerTrack {
  const tracks = project.mixer.tracks;
  const r = norm(ref);
  let t: MixerTrack | undefined;
  if (r === 'master' || r === 'm' || r === '0') t = tracks[0];
  else if (/^\d+$/.test(r)) t = tracks[Number(r)];
  else t = tracks.find((x) => x.id === ref) ?? unique(tracks.filter((x) => norm(x.name) === r), ref, 'Mixer-Spur');
  if (!t) throw new Error(`Mixer-Spur "${ref}" gibt es nicht (master oder Insert 1 bis ${tracks.length - 1}; mixer, add_effect und add_channel legen fehlende Inserts bis 32 per Nummer selbst an)`);
  return t;
}

export const mixerLabel = (project: Project, id: string) => {
  const i = project.mixer.tracks.findIndex((t) => t.id === id);
  return id === MASTER_ID ? 'Master' : i < 0 ? id : `Insert ${i}`;
};

/** First "quoted" name in a tool report, for run summaries. */
export const firstQuoted = (s: string): string | undefined => /"([^"]*)"/.exec(s)?.[1];

/** Display names for run summaries: the current name, or the reference itself if it no longer resolves. */
export function channelName(ref: string): string {
  try { return findChannel(getProject(), ref).name; } catch { return ref; }
}
export function patternName(ref: string | null): string {
  try { return findPattern(getProject(), ref).name; } catch { return ref ?? 'aktuelles Pattern'; }
}
export function trackName(ref: string): string {
  try { return mixerLabel(getProject(), findMixerTrack(getProject(), ref).id); } catch { return ref; }
}

function unique<T>(list: T[], ref: string, what: string): T | undefined {
  if (list.length > 1) throw new Error(`${what} "${ref}" ist nicht eindeutig, bitte die ID nehmen`);
  return list[0];
}

export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const toDb = (gain: number) => (gain <= 0 ? '-inf dB' : `${round(20 * Math.log10(gain), 1)} dB`);
