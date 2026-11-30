import { PPQ, TICKS_PER_STEP, type Pattern, type Project, type TimeSignature } from './types';

export const ticksPerBeat = (ts: TimeSignature) => (PPQ * 4) / ts.den;
export const ticksPerBar = (ts: TimeSignature) => ticksPerBeat(ts) * ts.num;
export const secondsPerTick = (bpm: number) => 60 / bpm / PPQ;
export const ticksToSeconds = (ticks: number, bpm: number) => ticks * secondsPerTick(bpm);
export const secondsToTicks = (sec: number, bpm: number) => sec / secondsPerTick(bpm);

/** Pattern length: the step grid or the last note end, rounded up to whole bars. */
export function patternLengthTicks(pattern: Pattern, ts: TimeSignature): number {
  let end = pattern.stepCount * TICKS_PER_STEP;
  const bar = ticksPerBar(ts);
  for (const d of Object.values(pattern.data)) for (const n of d.notes) {
    let e = n.start + n.length;
    // A tail that pokes up to one step into the next bar (humanize, legato) must not add a whole bar to the loop.
    const over = e % bar;
    if (over > 0 && over <= TICKS_PER_STEP && n.start < e - over) e -= over;
    end = Math.max(end, e);
  }
  return Math.max(bar, Math.ceil(end / bar) * bar);
}

/** End of the last playlist clip, at least one bar. */
export function songLengthTicks(project: Project): number {
  let end = 0;
  for (const c of project.playlist.clips) end = Math.max(end, c.start + c.length);
  return Math.max(ticksPerBar(project.timeSig), end);
}

/** "Takt:Schlag:Step", 1-based like FL. */
export function formatPosition(tick: number, ts: TimeSignature): string {
  const bar = Math.floor(tick / ticksPerBar(ts)) + 1;
  const inBar = tick % ticksPerBar(ts);
  const beat = Math.floor(inBar / ticksPerBeat(ts)) + 1;
  const step = Math.floor((inBar % ticksPerBeat(ts)) / TICKS_PER_STEP) + 1;
  return `${bar}:${beat}:${step}`;
}
