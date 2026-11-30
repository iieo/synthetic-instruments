// Pure mix analysis for the analyze_mix tool: levels, loudness (ITU-R BS.1770), stereo image, spectrum.
// No DOM or audio APIs, so it runs in Node tests as well.

export interface DecodedWav {
  sampleRate: number;
  channels: Float32Array[];
}

/** PCM WAV (16/24/32 bit integer or 32 bit float) to float channels. */
export function decodeWav(bytes: Uint8Array): DecodedWav {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (bytes.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Keine WAV-Datei');
  let fmt: { format: number; channels: number; sampleRate: number; bits: number } | null = null;
  let o = 12;
  while (o + 8 <= bytes.byteLength) {
    const id = tag(o);
    const size = v.getUint32(o + 4, true);
    const body = o + 8;
    if (id === 'fmt ') {
      fmt = { format: v.getUint16(body, true), channels: v.getUint16(body + 2, true), sampleRate: v.getUint32(body + 4, true), bits: v.getUint16(body + 14, true) };
    } else if (id === 'data') {
      if (!fmt) throw new Error('WAV ohne fmt-Block');
      const { channels: nCh, bits, format, sampleRate } = fmt;
      if (nCh <= 0 || sampleRate <= 0 || ![16, 24, 32].includes(bits)) {
        throw new Error(`Ungültiges WAV-Format (${nCh} Kanäle, ${sampleRate} Hz, ${bits} Bit)`);
      }
      const bps = bits / 8;
      const frames = Math.floor(Math.min(size, bytes.byteLength - body) / (bps * nCh));
      const out = Array.from({ length: nCh }, () => new Float32Array(frames));
      const float = format === 3;
      if (!float && format !== 1 && format !== 0xfffe) throw new Error(`WAV-Format ${format} wird nicht unterstützt`);
      let p = body;
      for (let i = 0; i < frames; i++) {
        for (let c = 0; c < nCh; c++) {
          let s: number;
          if (float && bits === 32) s = v.getFloat32(p, true);
          else if (bits === 16) s = v.getInt16(p, true) / 32767;
          else if (bits === 24) {
            const x = v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getUint8(p + 2) << 16);
            s = (x & 0x800000 ? x - 0x1000000 : x) / 8388607;
          } else if (bits === 32) s = v.getInt32(p, true) / 2147483647;
          else throw new Error(`${bits} Bit werden nicht unterstützt`);
          out[c][i] = s;
          p += bps;
        }
      }
      return { sampleRate: fmt.sampleRate, channels: out };
    }
    o = body + size + (size & 1);
  }
  throw new Error('WAV ohne Audiodaten');
}

export const toDbfs = (lin: number) => (lin > 0 ? 20 * Math.log10(lin) : -Infinity);

// ---------- loudness (ITU-R BS.1770-4) ----------

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

/** The two K-weighting stages for any sample rate (same design as libebur128; at 48 kHz it matches the table in BS.1770). */
export function kWeighting(sampleRate: number): [Biquad, Biquad] {
  const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan(Math.PI * f0 / sampleRate);
  const Vh = 10 ** (G / 20);
  const Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b0: (Vh + Vb * K / Q + K * K) / a0, b1: 2 * (K * K - Vh) / a0, b2: (Vh - Vb * K / Q + K * K) / a0,
    a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0,
  };
  const f1 = 38.13547087602444, Q1 = 0.5003270373238773;
  K = Math.tan(Math.PI * f1 / sampleRate);
  a0 = 1 + K / Q1 + K * K;
  const highpass: Biquad = { b0: 1, b1: -2, b2: 1, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q1 + K * K) / a0 };
  return [shelf, highpass];
}

function filter(x: Float32Array, stages: Biquad[]): Float64Array {
  let cur = Float64Array.from(x);
  for (const { b0, b1, b2, a1, a2 } of stages) {
    const out = new Float64Array(cur.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < cur.length; i++) {
      const xi = cur[i];
      const y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = xi; y2 = y1; y1 = y;
      out[i] = y;
    }
    cur = out;
  }
  return cur;
}

/** Sum over channels of the mean square of each block (K-weighted), blocks of `block` seconds every `hop` seconds. */
function blockPowers(weighted: Float64Array[], sampleRate: number, block: number, hop: number): number[] {
  const n = weighted[0]?.length ?? 0;
  const len = Math.round(block * sampleRate);
  const step = Math.round(hop * sampleRate);
  if (!n) return [];
  // Shorter than one block: measure what is there.
  if (n < len) return [weighted.reduce((sum, ch) => sum + ch.reduce((a, x) => a + x * x, 0) / n, 0)];
  const prefix = weighted.map((ch) => {
    const p = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) p[i + 1] = p[i] + ch[i] * ch[i];
    return p;
  });
  const out: number[] = [];
  for (let start = 0; start + len <= n; start += step) {
    let z = 0;
    for (const p of prefix) z += (p[start + len] - p[start]) / len;
    out.push(z);
  }
  return out;
}

const blockLoudness = (z: number) => -0.691 + 10 * Math.log10(z);

/** Integrated loudness in LUFS with absolute (-70 LUFS) and relative (-10 LU) gate. Channel weights 1 (L, R, mono). */
export function integratedLoudness(channels: Float32Array[], sampleRate: number): number {
  const weighted = channels.map((c) => filter(c, kWeighting(sampleRate)));
  return gatedLoudness(blockPowers(weighted, sampleRate, 0.4, 0.1));
}

function gatedLoudness(z: number[]): number {
  const abs = z.filter((x) => x > 0 && blockLoudness(x) > -70);
  if (!abs.length) return -Infinity;
  const relGate = blockLoudness(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const rel = abs.filter((x) => blockLoudness(x) > relGate);
  return rel.length ? blockLoudness(rel.reduce((a, b) => a + b, 0) / rel.length) : -Infinity;
}

// ---------- true peak ----------

const TP_PHASES = 4;
const TP_HALF = 6; // taps on each side per phase (12 per phase, 48 in total like BS.1770 Annex 2)

const tpCoeffs: number[][] = Array.from({ length: TP_PHASES }, (_, p) => {
  const frac = p / TP_PHASES;
  const out: number[] = [];
  for (let m = -TP_HALF + 1; m <= TP_HALF; m++) {
    const t = m - frac;
    const sinc = t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t);
    const w = 0.5 * (1 + Math.cos(Math.PI * t / TP_HALF));
    out.push(sinc * w);
  }
  return out;
});

/** Linear true-peak estimate: 4x oversampling with a windowed-sinc interpolator. */
export function truePeak(channels: Float32Array[]): number {
  let peak = 0;
  for (const x of channels) {
    const n = x.length;
    for (let i = 0; i < n; i++) {
      const a = Math.abs(x[i]);
      if (a > peak) peak = a;
      if (i + 1 >= n) continue;
      for (let p = 1; p < TP_PHASES; p++) {
        // Interpolates between x[i] and x[i+1] at i + p/4.
        const c = tpCoeffs[p];
        let y = 0;
        for (let k = 0; k < c.length; k++) {
          const j = i + 1 + (k - TP_HALF);
          if (j >= 0 && j < n) y += x[j] * c[k];
        }
        const ay = Math.abs(y);
        if (ay > peak) peak = ay;
      }
    }
  }
  return peak;
}

// ---------- spectrum ----------

export interface BandDef { id: string; name: string; lo: number; hi: number }

export const BANDS: BandDef[] = [
  { id: 'sub', name: 'Sub', lo: 20, hi: 60 },
  { id: 'bass', name: 'Bass', lo: 60, hi: 250 },
  { id: 'lowmid', name: 'Low-Mid', lo: 250, hi: 1000 },
  { id: 'mid', name: 'Mid', lo: 1000, hi: 2500 },
  { id: 'highmid', name: 'High-Mid', lo: 2500, hi: 5000 },
  { id: 'presence', name: 'Presence', lo: 5000, hi: 8000 },
  { id: 'air', name: 'Air', lo: 8000, hi: 24000 },
];

/**
 * Rough share of each band in a finished modern pop/electronic mix, in dB of the total energy. A
 * spectrum falling about 2 dB per octave from the bass up; only deviations of several dB are reported.
 */
export const BAND_REFERENCE: Record<string, number> = { sub: -7, bass: -4, lowmid: -6, mid: -11, highmid: -15, presence: -19, air: -20 };

export const MIX_TARGETS = ['pop', 'rock', 'indie', 'hiphop', 'edm', 'acoustic', 'lofi'] as const;
export type MixTarget = (typeof MIX_TARGETS)[number];

/** Per genre, dB added to BAND_REFERENCE. Guitar music: more mids and 2.5 to 5 kHz bite, less sub; lofi: dark top. */
export const TARGET_OFFSETS: Record<MixTarget, Partial<Record<string, number>>> = {
  pop: {},
  rock: { sub: -3, lowmid: 1.5, mid: 1.5, highmid: 2, presence: 1, air: -1 },
  indie: { sub: -4, bass: -1, lowmid: 1.5, mid: 2, highmid: 2.5, presence: 1, air: -1 },
  hiphop: { sub: 3, bass: 1.5, lowmid: -1, mid: -1, highmid: -1 },
  edm: { sub: 2, bass: 1, lowmid: -1.5, mid: -1, presence: 1, air: 1.5 },
  acoustic: { sub: -5, bass: -1, lowmid: 1, mid: 1, highmid: 1, presence: 1, air: 1 },
  lofi: { bass: 1, lowmid: 2, highmid: -2, presence: -4, air: -6 },
};

export const bandReference = (target: MixTarget = 'pop', id: string) => BAND_REFERENCE[id] + (TARGET_OFFSETS[target][id] ?? 0);

const GENRE_TARGET: Record<string, MixTarget> = {
  pop: 'pop', funk: 'pop', synthwave: 'edm', chiptune: 'edm',
  rock: 'rock', metal: 'rock', blues: 'rock', indie: 'indie',
  trap: 'hiphop', 'boom-bap': 'hiphop', rnb: 'hiphop', reggaeton: 'hiphop', afrobeats: 'hiphop', reggae: 'hiphop',
  house: 'edm', 'deep-house': 'edm', techno: 'edm', hardtechno: 'edm', dnb: 'edm', idm: 'edm', breakbeat: 'edm', hardstyle: 'edm', eurodance: 'edm',
  jazz: 'acoustic', bossa: 'acoustic', folk: 'acoustic', world: 'acoustic', neoclassical: 'acoustic', cinematic: 'acoustic', ambient: 'acoustic',
  lofi: 'lofi',
};

/** Mix target for a song-brief genre id; unknown genres get pop. `hint` (reference, mood) turns rock or pop into indie. */
export function targetForGenre(genre: string | null | undefined, hint = ''): MixTarget {
  const t = (genre && GENRE_TARGET[genre]) || 'pop';
  return (t === 'rock' || t === 'pop') && /indie|garage|post-?punk/i.test(`${genre ?? ''} ${hint}`) ? 'indie' : t;
}

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

const FFT_SIZE = 4096;

/** Energy per band (Welch average, Hann window) as dB relative to the total energy of all bands. */
export function bandLevels(mono: Float32Array, sampleRate: number): { id: string; name: string; db: number }[] {
  const power = new Float64Array(FFT_SIZE / 2);
  const win = Float64Array.from({ length: FFT_SIZE }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FFT_SIZE));
  const re = new Float64Array(FFT_SIZE), im = new Float64Array(FFT_SIZE);
  const hop = FFT_SIZE / 2;
  for (let start = 0; start < Math.max(1, mono.length - FFT_SIZE + 1); start += hop) {
    for (let i = 0; i < FFT_SIZE; i++) { re[i] = (mono[start + i] ?? 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < FFT_SIZE / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k];
  }
  const energy = BANDS.map((b) => {
    let e = 0;
    for (let k = 1; k < FFT_SIZE / 2; k++) {
      const f = k * sampleRate / FFT_SIZE;
      if (f >= b.lo && f < b.hi) e += power[k];
    }
    return e;
  });
  const total = energy.reduce((a, b) => a + b, 0);
  return BANDS.map((b, i) => ({ id: b.id, name: b.name, db: total > 0 && energy[i] > 0 ? 10 * Math.log10(energy[i] / total) : -Infinity }));
}

// ---------- everything together ----------

export interface MixAnalysis {
  seconds: number;
  peakDb: number;
  truePeakDb: number;
  rmsDb: number;
  /** Integrated loudness (gated), LUFS. */
  lufs: number;
  /** Loudest 3-second window, LUFS. */
  shortTermMaxLufs: number;
  /** Peak to RMS, dB. */
  crestDb: number;
  /** Pearson correlation L/R, 1 = mono, 0 = unrelated, < 0 = phase problems. null for mono files. */
  correlation: number | null;
  /** Side energy share: 0 = mono, 0.5 = as much side as mid, 1 = only side. null for mono files. */
  width: number | null;
  /** Samples at full scale (cut off at 0 dBFS). */
  clipped: number;
  /**
   * db: share of the total energy. deviation: how much louder the band is against all other bands
   * than in BAND_REFERENCE, in dB (does not saturate when one band carries nearly everything).
   */
  bands: { id: string; name: string; db: number; deviation: number }[];
  /** Genre profile the deviations refer to. */
  target: MixTarget;
}

/** Level of a band against the sum of all other bands, from its share of the total (dB). */
const againstRest = (shareDb: number) => {
  const s = 10 ** (shareDb / 10);
  return s >= 1 ? Infinity : 10 * Math.log10(s / (1 - s));
};

const CLIP = 0.9999;

export function analyzeAudio(channels: Float32Array[], sampleRate: number, target: MixTarget = 'pop'): MixAnalysis {
  const n = channels[0]?.length ?? 0;
  let peak = 0, sumSq = 0, clipped = 0;
  for (const c of channels) {
    for (let i = 0; i < n; i++) {
      const a = Math.abs(c[i]);
      if (a > peak) peak = a;
      if (a >= CLIP) clipped++;
      sumSq += c[i] * c[i];
    }
  }
  const rms = n ? Math.sqrt(sumSq / (n * channels.length)) : 0;

  let correlation: number | null = null, width: number | null = null;
  const mono = new Float32Array(n);
  if (channels.length >= 2) {
    const [l, r] = channels;
    let lr = 0, ll = 0, rr = 0, mid = 0, side = 0;
    for (let i = 0; i < n; i++) {
      lr += l[i] * r[i]; ll += l[i] * l[i]; rr += r[i] * r[i];
      const m = (l[i] + r[i]) / 2, s = (l[i] - r[i]) / 2;
      mid += m * m; side += s * s;
      mono[i] = m;
    }
    correlation = ll > 0 && rr > 0 ? lr / Math.sqrt(ll * rr) : null;
    width = mid + side > 0 ? side / (mid + side) : null;
  } else if (n) {
    mono.set(channels[0]);
  }

  const weighted = channels.map((c) => filter(c, kWeighting(sampleRate)));
  const lufs = gatedLoudness(blockPowers(weighted, sampleRate, 0.4, 0.1));
  const shortTerm = blockPowers(weighted, sampleRate, 3, 1).filter((z) => z > 0);
  const shortTermMaxLufs = shortTerm.length ? blockLoudness(Math.max(...shortTerm)) : -Infinity;

  const peakDb = toDbfs(peak);
  const rmsDb = toDbfs(rms);
  return {
    seconds: n / sampleRate,
    peakDb,
    truePeakDb: toDbfs(truePeak(channels)),
    rmsDb,
    lufs,
    shortTermMaxLufs,
    crestDb: peak > 0 && rms > 0 ? peakDb - rmsDb : 0,
    correlation,
    width,
    clipped,
    bands: bandLevels(mono, sampleRate).map((b) => ({ ...b, deviation: againstRest(b.db) - againstRest(bandReference(target, b.id)) })),
    target,
  };
}

// ---------- words ----------

const r1 = (x: number) => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toFixed(1).replace('.', ',') : x > 0 ? '+inf' : '-inf');
const r2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2).replace('.', ',');

export const STREAMING_TARGET = -14;
/** From this deviation on a band is mentioned; above BAND_STRONG it counts as a clear problem. */
const BAND_TOLERANCE = 4;
const BAND_STRONG = 6;
const MAX_BAND_NOTES = 4;

/**
 * Short verdicts in German. `kind` 'mix' compares with streaming loudness and the reference spectrum;
 * 'track' (one soloed mixer track) only reports problems that hold for a single track.
 */
export function assessMix(a: MixAnalysis, kind: 'mix' | 'track' = 'mix'): string[] {
  if (!Number.isFinite(a.lufs) || a.peakDb < -80) return ['Stille: Im gerenderten Bereich ist praktisch nichts zu hören.'];
  const out: string[] = [];
  let fine: string | null = null;
  if (kind === 'mix') {
    if (a.lufs < STREAMING_TARGET - 2) out.push(`Zu leise für Streaming (${r1(a.lufs)} LUFS, Ziel ${STREAMING_TARGET}). Mit master (Stil loud) oder einem Limiter lauter machen.`);
    else if (a.lufs > -9) out.push(`Sehr laut (${r1(a.lufs)} LUFS). Streaming-Dienste regeln auf etwa ${STREAMING_TARGET} LUFS herunter, die Dynamik ist dann verschenkt.`);
    else fine = `Lautheit ${r1(a.lufs)} LUFS, passt für Streaming (Ziel ${STREAMING_TARGET}).`;
  }
  if (a.clipped > 0) out.push(`${a.clipped} Samples clippen bei 0 dBFS. Pegel davor senken oder einen Limiter an den Master.`);
  if (a.truePeakDb > -1) out.push(`True Peak ${r1(a.truePeakDb)} dBTP liegt über -1 dBTP. Limiter-Ceiling auf -1 dB setzen.`);
  if (a.crestDb < 6) out.push(`Kaum Dynamik (Crest-Faktor ${r1(a.crestDb)} dB), stark verdichtet.`);
  else if (kind === 'mix' && a.crestDb > 20) out.push(`Sehr große Spitzen im Verhältnis zum Mittelwert (Crest-Faktor ${r1(a.crestDb)} dB). Etwas Kompression würde den Mix dichter machen.`);
  if (a.correlation !== null) {
    if (a.correlation < -0.1) out.push(`Phasenprobleme: Stereo-Korrelation ${r2(a.correlation)}. In Mono löschen sich Anteile aus.`);
    else if (a.correlation < 0.2) out.push(`Sehr breit (Korrelation ${r2(a.correlation)}). Mono-Kompatibilität prüfen.`);
    if (a.width !== null && a.width < 0.01) out.push('Praktisch mono.');
  }
  if (kind === 'mix') {
    // Strongest deviations first, capped: one dominant band makes every other band look thin as well.
    const flagged = a.bands
      .filter((b) => Number.isFinite(b.deviation) && Math.abs(b.deviation) >= BAND_TOLERANCE)
      .sort((x, y) => Math.abs(y.deviation) - Math.abs(x.deviation))
      .slice(0, MAX_BAND_NOTES);
    const ref = `Richtwert ${a.target}`;
    for (const b of flagged) {
      const d = Math.round(Math.abs(b.deviation));
      const strong = Math.abs(b.deviation) > BAND_STRONG;
      if (b.deviation > 0) out.push(strong ? `${b.name} dominiert um ${d} dB gegenüber dem ${ref}.` : `Etwas viel ${b.name}: ${d} dB über dem ${ref}.`);
      else if (b.db < -60) out.push(`Praktisch kein ${b.name}.`);
      else out.push(strong ? `Wenig ${b.name}: ${d} dB unter dem ${ref}.` : `Etwas wenig ${b.name}: ${d} dB unter dem ${ref}.`);
    }
  } else {
    const top = a.bands.filter((b) => Number.isFinite(b.db)).sort((x, y) => y.db - x.db)[0];
    if (top) out.push(`Schwerpunkt im Band ${top.name} (${r1(top.db)} dB des Gesamtpegels).`);
  }
  const problems = out.length - (kind === 'track' && out.length ? 1 : 0);
  if (fine) out.unshift(fine);
  if (!problems) out.push(fine ? 'Sonst keine Auffälligkeiten.' : 'Keine Auffälligkeiten.');
  return out;
}

/** Text block for the model. */
export function formatAnalysis(a: MixAnalysis, title: string, kind: 'mix' | 'track' = 'mix'): string {
  const lines = [
    `${title} (${r1(a.seconds)} s)`,
    `  Peak ${r1(a.peakDb)} dBFS, True Peak ${r1(a.truePeakDb)} dBTP, RMS ${r1(a.rmsDb)} dBFS, Crest ${r1(a.crestDb)} dB, Clipping ${a.clipped} Samples`,
    `  Lautheit integriert ${r1(a.lufs)} LUFS, lauteste 3 s ${r1(a.shortTermMaxLufs)} LUFS`,
    a.correlation === null ? '  Mono' : `  Stereo: Korrelation ${r2(a.correlation)}, Breite ${Math.round((a.width ?? 0) * 100)} % Seitenanteil`,
    `  Spektrum (Anteil am Gesamtpegel${kind === 'mix' ? `, in Klammern Abweichung vom Richtwert ${a.target} gegenüber den übrigen Bändern` : ''}): ${a.bands.map((b) => `${b.name} ${r1(b.db)} dB${kind === 'mix' && Number.isFinite(b.db) ? ` (${b.deviation >= 0 ? '+' : ''}${r1(b.deviation)})` : ''}`).join(', ')}`,
    `  Bewertung: ${assessMix(a, kind).join(' ')}`,
  ];
  return lines.join('\n');
}
