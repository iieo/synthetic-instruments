// Pure DSP for a recorded vocal take: level, clipping, a rough pitch track (YIN) and how well it
// sits in the key. No Web Audio, runs in Node.
import type { KeyScale, ProjectKey } from '../model/types';
import { KEY_SCALE_STEPS } from './keys';
import type { VocalStyle } from './vocals';

const ANALYSIS_RATE = 16000;
const WINDOW = 512;
const HOP = 320;
const MIN_HZ = 70;
const MAX_HZ = 1000;
const YIN_THRESHOLD = 0.15;
/** Longer takes are analysed in their first 90 s. */
const MAX_SECONDS = 90;

export interface PitchTrack {
  /** Fundamental per frame in Hz, 0 = unvoiced. */
  hz: Float32Array;
  /** Seconds between frames. */
  hop: number;
}

export interface VocalAnalysis {
  seconds: number;
  peakDb: number;
  rmsDb: number;
  clippedSamples: number;
  voicedSeconds: number;
  /** Share of the take with a detected pitch, 0..100. */
  voicedPct: number;
  medianHz: number | null;
  /** Lowest and highest sung note (5th and 95th percentile), MIDI. */
  rangeMidi: [number, number] | null;
  /** Mean absolute deviation from the nearest semitone, in cents. */
  centsToSemitone: number | null;
  /** Share of voiced frames whose nearest semitone lies in the key, 0..100; null without key. */
  inKeyPct: number | null;
  /** Mean absolute distance to the nearest scale note, in cents; null without key. */
  centsToScale: number | null;
  /** Best guess from the sung notes (Krumhansl profiles), null with too little pitch. */
  detectedKey: ProjectKey | null;
  /** Most sung notes with their share of the voiced time. */
  topNotes: { midi: number; pct: number }[];
  recommendation: { style: VocalStyle | null; strength: number; reasons: string[] };
}

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const r1 = (x: number) => Math.round(x * 10) / 10;
const mod12 = (n: number) => ((n % 12) + 12) % 12;

function mixdown(channels: Float32Array[], frames: number): Float32Array {
  if (channels.length === 1) return channels[0].subarray(0, frames);
  const out = new Float32Array(frames);
  for (const ch of channels) for (let i = 0; i < frames; i++) out[i] += ch[i] / channels.length;
  return out;
}

/** Box-filter decimation to about 16 kHz; enough for voice fundamentals below 1 kHz. */
function decimate(x: Float32Array, sampleRate: number): { y: Float32Array; rate: number } {
  const f = Math.max(1, Math.round(sampleRate / ANALYSIS_RATE));
  if (f === 1) return { y: x, rate: sampleRate };
  const y = new Float32Array(Math.floor(x.length / f));
  for (let i = 0; i < y.length; i++) {
    let s = 0;
    for (let k = 0; k < f; k++) s += x[i * f + k];
    y[i] = s / f;
  }
  return { y, rate: sampleRate / f };
}

/** YIN pitch track (de Cheveigné and Kawahara 2002) with a level gate and a 3-frame median. */
export function pitchTrack(mono: Float32Array, sampleRate: number): PitchTrack {
  const { y, rate } = decimate(mono, sampleRate);
  const tauMin = Math.max(2, Math.floor(rate / MAX_HZ));
  const tauMax = Math.ceil(rate / MIN_HZ);
  const frames = Math.max(0, Math.floor((y.length - WINDOW - tauMax) / HOP) + 1);
  const raw = new Float32Array(frames);
  const d = new Float32Array(tauMax + 1);
  let loudest = 0;
  const rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const o = f * HOP;
    for (let j = 0; j < WINDOW; j++) e += y[o + j] * y[o + j];
    rms[f] = Math.sqrt(e / WINDOW);
    loudest = Math.max(loudest, rms[f]);
  }
  const gate = Math.max(10 ** (-50 / 20), loudest * 10 ** (-35 / 20));
  for (let f = 0; f < frames; f++) {
    if (rms[f] < gate) continue;
    const o = f * HOP;
    d[0] = 0;
    let running = 0;
    let tau = -1;
    for (let t = 1; t <= tauMax; t++) {
      let s = 0;
      for (let j = 0; j < WINDOW; j++) {
        const diff = y[o + j] - y[o + j + t];
        s += diff * diff;
      }
      running += s;
      d[t] = running > 0 ? (s * t) / running : 1;
    }
    for (let t = tauMin; t <= tauMax; t++) {
      if (d[t] < YIN_THRESHOLD) {
        while (t + 1 <= tauMax && d[t + 1] < d[t]) t++;
        tau = t;
        break;
      }
    }
    if (tau < 0) continue;
    const a = d[tau - 1], b = d[tau], c = tau + 1 <= tauMax ? d[tau + 1] : b;
    const den = a - 2 * b + c;
    const shift = den > 1e-9 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * den))) : 0;
    const exact = tau + shift;
    raw[f] = exact > 0 ? rate / exact : 0;
  }
  const hz = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    if (!raw[f]) continue;
    const w = [raw[f - 1] ?? 0, raw[f], raw[f + 1] ?? 0].filter((v) => v > 0).sort((p, q) => p - q);
    hz[f] = w[Math.floor(w.length / 2)];
  }
  return { hz, hop: HOP / rate };
}

// Krumhansl-Kessler key profiles.
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlate(a: number[], b: number[]): number {
  const ma = a.reduce((s, v) => s + v, 0) / a.length, mb = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0, da = 0, dbb = 0;
  for (let i = 0; i < a.length; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; dbb += (b[i] - mb) ** 2; }
  return da > 0 && dbb > 0 ? num / Math.sqrt(da * dbb) : 0;
}

export function detectKey(pcHistogram: number[]): ProjectKey | null {
  if (pcHistogram.reduce((s, v) => s + v, 0) <= 0) return null;
  let best: { key: ProjectKey; r: number } | null = null;
  for (let root = 0; root < 12; root++) {
    const rotated = pcHistogram.map((_, i) => pcHistogram[mod12(i + root)]);
    for (const [scale, prof] of [['major', MAJOR_PROFILE], ['minor', MINOR_PROFILE]] as [KeyScale, number[]][]) {
      const r = correlate(rotated, prof);
      if (!best || r > best.r) best = { key: { root, scale }, r };
    }
  }
  return best!.key;
}

/** Cents from `midiF` to the nearest pitch class in `pcs` (absolute pitch classes). */
function centsToSet(midiF: number, pcs: Set<number>): number {
  let best = Infinity;
  const base = Math.floor(midiF);
  for (let m = base - 6; m <= base + 7; m++) if (pcs.has(mod12(m))) best = Math.min(best, Math.abs(midiF - m) * 100);
  return best;
}

export function analyzeVocal(channels: Float32Array[], sampleRate: number, key: ProjectKey | null, ref = 440): VocalAnalysis {
  const frames = Math.min(channels[0]?.length ?? 0, Math.round(MAX_SECONDS * sampleRate));
  let peak = 0, sum = 0, clipped = 0;
  for (const ch of channels) {
    for (let i = 0; i < frames; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
      if (a >= 0.999) clipped++;
      sum += ch[i] * ch[i];
    }
  }
  const seconds = (channels[0]?.length ?? 0) / sampleRate;
  const rmsDb = frames ? db(Math.sqrt(sum / (frames * channels.length))) : -Infinity;
  const track = frames ? pitchTrack(mixdown(channels, frames), sampleRate) : { hz: new Float32Array(0), hop: HOP / ANALYSIS_RATE };

  const midis: number[] = [];
  for (const h of track.hz) if (h > 0) midis.push(69 + 12 * Math.log2(h / ref));
  const voicedSeconds = midis.length * track.hop;
  const analysed = Math.max(track.hz.length * track.hop, 1e-9);
  const hist = new Array(12).fill(0);
  const noteCount = new Map<number, number>();
  let semi = 0, inKey = 0, toScale = 0;
  const scalePcs = key ? new Set(KEY_SCALE_STEPS[key.scale].map((s) => mod12(s + key.root))) : null;
  for (const m of midis) {
    const n = Math.round(m);
    hist[mod12(n)]++;
    noteCount.set(n, (noteCount.get(n) ?? 0) + 1);
    semi += Math.abs(m - n) * 100;
    if (scalePcs) {
      if (scalePcs.has(mod12(n))) inKey++;
      toScale += centsToSet(m, scalePcs);
    }
  }
  const sorted = [...midis].sort((a, b) => a - b);
  const pct = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const voiced = midis.length;
  const enough = voiced >= 10;
  const analysis: VocalAnalysis = {
    seconds: r1(seconds),
    peakDb: r1(db(peak)),
    rmsDb: r1(rmsDb),
    clippedSamples: clipped,
    voicedSeconds: r1(voicedSeconds),
    voicedPct: Math.round((100 * voicedSeconds) / analysed),
    medianHz: enough ? r1(ref * 2 ** ((pct(0.5) - 69) / 12)) : null,
    rangeMidi: enough ? [Math.round(pct(0.05)), Math.round(pct(0.95))] : null,
    centsToSemitone: enough ? r1(semi / voiced) : null,
    inKeyPct: enough && scalePcs ? Math.round((100 * inKey) / voiced) : null,
    centsToScale: enough && scalePcs ? r1(toScale / voiced) : null,
    detectedKey: voiced >= 25 ? detectKey(hist) : null,
    topNotes: [...noteCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([midi, c]) => ({ midi, pct: Math.round((100 * c) / voiced) })).filter((n) => n.pct >= 3),
    recommendation: { style: null, strength: 0, reasons: [] },
  };
  analysis.recommendation = recommend(analysis, key);
  return analysis;
}

function recommend(a: VocalAnalysis, key: ProjectKey | null): VocalAnalysis['recommendation'] {
  const reasons: string[] = [];
  if (a.clippedSamples > 0 || a.peakDb > -0.3) reasons.push('Übersteuert: Eingangspegel am Interface senken oder etwas weiter weg vom Mikro singen und neu aufnehmen.');
  else if (a.peakDb < -24) reasons.push('Sehr leise: näher ans Mikro (etwa eine Handbreit) oder den Eingangspegel erhöhen.');
  else if (a.peakDb > -3) reasons.push('Pegel knapp an der Grenze: für Reserve etwas leiser aufnehmen (Spitzen um -10 bis -6 dBFS).');
  if (a.voicedPct < 5 || a.centsToSemitone === null) {
    reasons.push('Kaum Gesang erkannt: Eingang, Gerät und Pegel prüfen.');
    return { style: null, strength: 0, reasons };
  }
  if (key && a.inKeyPct !== null && a.inKeyPct < 60) {
    reasons.push(`Nur ${a.inKeyPct} % der Töne liegen in der Tonart. Tonart prüfen${a.detectedKey ? ', der Gesang klingt eher nach einer anderen' : ''}.`);
  }
  const cents = a.centsToScale ?? a.centsToSemitone;
  if (cents < 12) {
    reasons.push(`Intonation sitzt schon gut (im Mittel ${cents} Cent daneben): sanftes Autotune reicht.`);
    return { style: 'natürlich', strength: 35, reasons };
  }
  if (cents < 25) {
    reasons.push(`Im Mittel ${cents} Cent daneben: Pop-Autotune zieht die Töne gerade, ohne roboterhaft zu klingen.`);
    return { style: 'pop', strength: 60, reasons };
  }
  if (cents < 40) {
    reasons.push(`Im Mittel ${cents} Cent daneben: kräftiges Autotune empfohlen.`);
    return { style: 'pop', strength: 80, reasons };
  }
  reasons.push(`Im Mittel ${cents} Cent daneben: Hard-Tune macht daraus einen bewussten Effekt (Trap), sonst die Stelle neu einsingen.`);
  return { style: 'hard-tune', strength: 100, reasons };
}
