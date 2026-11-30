import { exportWav } from '../../audio/export';
import { patternLengthTicks, secondsToTicks, songLengthTicks, ticksPerBar } from '../../model/time';
import { MASTER_ID, TICKS_PER_STEP, type Id, type Pattern, type Project } from '../../model/types';
import { getProject } from '../../store';
import { analyzeAudio, decodeWav, formatAnalysis, MIX_TARGETS, targetForGenre, type MixTarget } from '../analysis';
import { findMixerTrack, findPattern, mixerLabel, round } from '../notation';
import { arr, int, nullable, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

const DEFAULT_BARS = 16;
const DEFAULT_SECONDS = 30;
const MAX_BARS = 64;
const MAX_SECONDS = 180;
const MAX_TRACKS = 4;
/** Reverb and release after the last tick that still count. */
const TAIL = 1;

function limitPattern(pat: Pattern, maxTicks: number): Pattern {
  const data: Pattern['data'] = {};
  for (const [id, d] of Object.entries(pat.data)) {
    data[id] = {
      steps: d.steps.slice(0, Math.floor(maxTicks / TICKS_PER_STEP)),
      notes: d.notes.filter((n) => n.start < maxTicks).map((n) => (n.start + n.length > maxTicks ? { ...n, length: maxTicks - n.start } : n)),
    };
  }
  return { ...pat, stepCount: Math.max(1, Math.min(pat.stepCount, Math.floor(maxTicks / TICKS_PER_STEP))), data };
}

/** A copy that ends after `maxTicks` (song: clips cut, pattern: steps and notes cut). The project in the store stays untouched. */
export function limitProject(p: Project, mode: 'pattern' | 'song', patternId: Id, maxTicks: number): Project {
  if (mode === 'song') {
    const clips = p.playlist.clips.filter((c) => c.start < maxTicks).map((c) => (c.start + c.length > maxTicks ? { ...c, length: maxTicks - c.start } : c));
    return { ...p, playlist: { ...p.playlist, clips } };
  }
  return { ...p, patterns: p.patterns.map((pat) => (pat.id === patternId ? limitPattern(pat, maxTicks) : pat)) };
}

/** Copy in which only `trackId` is soloed (plus what feeds it and what it feeds, see MixerGraph). */
export function soloProject(p: Project, trackId: Id): Project {
  return { ...p, mixer: { ...p.mixer, tracks: p.mixer.tracks.map((t) => ({ ...t, solo: t.id === trackId })) } };
}

type AnalyzeIn = { mode: 'pattern' | 'song' | null; pattern: string | null; bars: number | null; tracks: string[] | null; target: MixTarget | null };

const analyzeMix = defineTool<AnalyzeIn>({
  name: 'analyze_mix',
  description: `Hört den Mix ab: rendert das Pattern oder den Song offline (wie der WAV-Export) und misst Peak, True Peak, RMS, Crest-Faktor, integrierte Lautheit (LUFS nach ITU-R BS.1770), Stereo-Korrelation und -Breite, Clipping und die Spektralbalance in sieben Bändern (Sub bis 60 Hz, Bass bis 250 Hz, Low-Mid bis 1 kHz, Mid bis 2,5 kHz, High-Mid bis 5 kHz, Presence bis 8 kHz, Air) mit einer kurzen Bewertung. Die Bänder werden mit einem Genre-Richtwert verglichen (target: ${MIX_TARGETS.join(', ')}); rock und indie erwarten mehr Mitten und Biss bei 2,5 bis 5 kHz und weniger Sub, lofi weniger Höhen, hiphop und edm mehr Sub. Abweichungen ab 4 dB werden genannt, über 6 dB gelten sie als deutlich. Standard: die ersten ${DEFAULT_BARS} Takte, höchstens ${DEFAULT_SECONDS} s. tracks misst bis zu ${MAX_TRACKS} Mixer-Spuren einzeln (solo). Ändert das Projekt nicht. Dauert je nach Länge einige Sekunden.`,
  mutating: false,
  schema: obj({
    mode: nullable(oneOf(['pattern', 'song'], 'pattern: ein Durchlauf des Patterns, song: die Playlist; null: Song, wenn die Playlist Clips hat')),
    pattern: nullable(str('Pattern-ID oder Name im Pattern-Modus, null: aktuelles')),
    bars: nullable(int(`Nur so viele Takte ab Anfang rendern, höchstens ${MAX_BARS}; null: ${DEFAULT_BARS} Takte bzw. ${DEFAULT_SECONDS} s`)),
    tracks: nullable(arr(str('master oder Insert-Nummer'), `Zusätzlich diese Mixer-Spuren einzeln messen, höchstens ${MAX_TRACKS}`)),
    target: nullable(oneOf(MIX_TARGETS, 'Genre-Richtwert für die Spektralbalance; null: aus dem Genre des Song-Briefs, ohne Brief pop')),
  }),
  describe: (i) => [
    `Mix analysieren: ${i.mode === 'song' ? 'Song' : i.mode === 'pattern' ? `Pattern ${i.pattern ?? 'aktuell'}` : 'automatisch'}${i.bars !== null ? `, ${i.bars} Takte` : ''}`,
    ...(i.tracks?.length ? [`Spuren einzeln: ${i.tracks.join(', ')}`] : []),
    ...(i.target ? [`Richtwert: ${i.target}`] : []),
  ],
  run: async (i) => {
    const p = getProject();
    const mode = i.mode ?? (p.playlist.clips.length ? 'song' : 'pattern');
    const target = i.target ?? targetForGenre(p.songBrief?.genre, `${p.songBrief?.reference ?? ''} ${p.songBrief?.mood ?? ''}`);
    const pat = findPattern(p, i.pattern);
    if (i.bars !== null && (i.bars < 1 || i.bars > MAX_BARS)) throw new Error(`bars liegt zwischen 1 und ${MAX_BARS}`);
    if ((i.tracks?.length ?? 0) > MAX_TRACKS) throw new Error(`Höchstens ${MAX_TRACKS} Spuren einzeln`);
    const tracks = [...new Map((i.tracks ?? []).map((ref) => {
      const t = findMixerTrack(p, ref);
      return [t.id, t] as const;
    })).values()];

    const bar = ticksPerBar(p.timeSig);
    const full = mode === 'song' ? songLengthTicks(p) : patternLengthTicks(pat, p.timeSig);
    const limit = i.bars !== null
      ? Math.min(i.bars * bar, secondsToTicks(MAX_SECONDS, p.bpm))
      : Math.min(DEFAULT_BARS * bar, secondsToTicks(DEFAULT_SECONDS, p.bpm));
    const maxTicks = Math.max(1, Math.min(full, Math.round(limit)));
    const base = limitProject(p, mode, pat.id, maxTicks);

    const render = async (proj: Project) => {
      const res = await exportWav(proj, { mode, patternId: pat.id, tail: TAIL, bitDepth: 24 });
      const { sampleRate, channels } = decodeWav(res.wav);
      return { a: analyzeAudio(channels, sampleRate, target), failed: res.failed };
    };

    const what = mode === 'song' ? 'Song' : `Pattern "${pat.name}"`;
    const range = `Takt 1 bis ${round(maxTicks / bar + 1, 2)}${maxTicks < full ? ` von ${round(full / bar, 2)} Takten` : ''}`;
    const main = await render(base);
    const out = [formatAnalysis(main.a, `Mix ${what}, ${range}`)];
    let failed = main.failed;
    for (const t of tracks) {
      if (t.id === MASTER_ID) { out.push('Master einzeln ist der ganze Mix, siehe oben.'); continue; }
      const r = await render(soloProject(base, t.id));
      failed += r.failed;
      out.push(formatAnalysis(r.a, `${mixerLabel(p, t.id)} "${t.name}" solo`, 'track'));
    }
    if (failed) out.push(`Achtung: ${failed} Noten konnten nicht gerendert werden und fehlen in der Messung.`);
    return out.join('\n\n');
  },
});

export const LISTEN_TOOLS = [analyzeMix];
