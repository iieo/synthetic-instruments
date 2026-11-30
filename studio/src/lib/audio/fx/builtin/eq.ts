import type { FxDefinition, FxParamOptions, ParamSpec } from '../types';
import { BUTTERWORTH_Q, choices, clamp, createScheduler, dbToGain, onOff, qToDb, setAP } from './util';

export const EQ_BANDS = 7;
const STAGES = 4;

const BAND_TYPES = choices('Low-Cut', 'Low-Shelf', 'Glocke', 'High-Shelf', 'High-Cut', 'Kerbe', 'Bandpass');
const DEFAULTS: { on: number; type: number; freq: number }[] = [
  { on: 0, type: 0, freq: 30 },
  { on: 1, type: 1, freq: 100 },
  { on: 1, type: 2, freq: 300 },
  { on: 1, type: 2, freq: 1000 },
  { on: 1, type: 2, freq: 3000 },
  { on: 1, type: 3, freq: 8000 },
  { on: 0, type: 4, freq: 18000 },
];
// Butterworth Q per stage for 2, 4 and 8 poles; the last stage carries the band's resonance.
const BW: Record<number, number[]> = { 12: [BUTTERWORTH_Q], 24: [0.5412, 1.3066], 48: [0.5098, 0.6013, 0.9, 2.5629] };

interface Stage { type: BiquadFilterType; freq: number; q: number; gain: number }
const FLAT: Stage = { type: 'peaking', freq: 1000, q: 1, gain: 0 };

const defaultQ = (n: number) => (DEFAULTS[n - 1].type === 2 ? 1 : BUTTERWORTH_Q);
const slopeOf = (v: number) => (v <= 18 ? 12 : v <= 36 ? 24 : 48);

/**
 * Biquad stages of one band, as BiquadFilterNode params (Q of lowpass/highpass in dB, as the node
 * reads it). Unused stages are flat peaking filters. Shared by the audio graph and eqResponse.
 */
function bandStages(type: number, freq: number, gain: number, q: number, slope: number): Stage[] {
  const out: Stage[] = [];
  const t = Math.round(type);
  if (t === 0 || t === 4) {
    const bw = BW[slopeOf(slope)];
    bw.forEach((sq, i) => {
      const last = i === bw.length - 1;
      out.push({ type: t === 0 ? 'highpass' : 'lowpass', freq, q: qToDb(last ? sq * (q / BUTTERWORTH_Q) : sq), gain: 0 });
    });
  } else if (t === 1) out.push({ type: 'lowshelf', freq, q: 1, gain });
  else if (t === 3) out.push({ type: 'highshelf', freq, q: 1, gain });
  else if (t === 5) out.push({ type: 'notch', freq, q, gain: 0 });
  else if (t === 6) out.push({ type: 'bandpass', freq, q, gain: 0 });
  else out.push({ type: 'peaking', freq, q, gain });
  while (out.length < STAGES) out.push(FLAT);
  return out;
}

const bandOf = (params: Record<string, number>, n: number) => ({
  on: (params[`b${n}On`] ?? DEFAULTS[n - 1].on) >= 0.5,
  stages: bandStages(
    params[`b${n}Type`] ?? DEFAULTS[n - 1].type, params[`b${n}Freq`] ?? DEFAULTS[n - 1].freq,
    params[`b${n}Gain`] ?? 0, params[`b${n}Q`] ?? defaultQ(n), params[`b${n}Slope`] ?? 24,
  ),
});

// Web Audio biquad coefficients (RBJ cookbook as in the Web Audio spec), normalized by a0.
function coefficients(s: Stage, sampleRate: number): number[] {
  const w0 = (2 * Math.PI * clamp(s.freq, 0, sampleRate / 2)) / sampleRate;
  const cs = Math.cos(w0), sn = Math.sin(w0);
  const A = 10 ** (s.gain / 40);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  switch (s.type) {
    case 'lowpass':
    case 'highpass': {
      const alpha = sn / (2 * 10 ** (s.q / 20));
      const k = s.type === 'lowpass' ? 1 - cs : 1 + cs;
      b0 = k / 2; b1 = s.type === 'lowpass' ? k : -k; b2 = k / 2;
      a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha;
      break;
    }
    case 'bandpass': {
      const alpha = sn / (2 * s.q);
      b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha;
      break;
    }
    case 'notch': {
      const alpha = sn / (2 * s.q);
      b0 = 1; b1 = -2 * cs; b2 = 1; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha;
      break;
    }
    case 'lowshelf':
    case 'highshelf': {
      const alpha = (sn / 2) * Math.SQRT2, sa = 2 * alpha * Math.sqrt(A);
      const sign = s.type === 'lowshelf' ? 1 : -1;
      b0 = A * ((A + 1) - sign * (A - 1) * cs + sa);
      b1 = sign * 2 * A * ((A - 1) - sign * (A + 1) * cs);
      b2 = A * ((A + 1) - sign * (A - 1) * cs - sa);
      a0 = (A + 1) + sign * (A - 1) * cs + sa;
      a1 = -sign * 2 * ((A - 1) + sign * (A + 1) * cs);
      a2 = (A + 1) + sign * (A - 1) * cs - sa;
      break;
    }
    default: {
      const alpha = sn / (2 * s.q);
      b0 = 1 + alpha * A; b1 = -2 * cs; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cs; a2 = 1 - alpha / A;
    }
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Magnitude response in dB of the whole EQ (all bands, cascades, output), for the curve in the UI. */
export function eqResponse(params: Record<string, number>, freqs: Float32Array, sampleRate = 48000): Float32Array {
  const out = new Float32Array(freqs.length).fill(params.output ?? 0);
  for (let n = 1; n <= EQ_BANDS; n++) {
    const band = bandOf(params, n);
    if (!band.on) continue;
    for (const st of band.stages) {
      if (st === FLAT) continue;
      const [b0, b1, b2, a1, a2] = coefficients(st, sampleRate);
      for (let i = 0; i < freqs.length; i++) {
        const w = (2 * Math.PI * freqs[i]) / sampleRate;
        const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
        const nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2);
        const dr = 1 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
        out[i] += 10 * Math.log10(Math.max(1e-30, (nr * nr + ni * ni) / Math.max(1e-30, dr * dr + di * di)));
      }
    }
  }
  return out;
}

const bandParams = (n: number): ParamSpec[] => {
  const d = DEFAULTS[n - 1];
  return [
    { id: `b${n}On`, name: `Band ${n} an`, min: 0, max: 1, default: d.on, step: 1, choices: onOff },
    { id: `b${n}Type`, name: `Band ${n} Typ`, min: 0, max: BAND_TYPES.length - 1, default: d.type, step: 1, choices: BAND_TYPES },
    { id: `b${n}Freq`, name: `Band ${n} Frequenz`, min: 20, max: 20000, default: d.freq, unit: 'Hz', scale: 'log' },
    { id: `b${n}Gain`, name: `Band ${n} Pegel`, min: -18, max: 18, default: 0, unit: 'dB', step: 0.1 },
    { id: `b${n}Q`, name: `Band ${n} Güte`, min: 0.1, max: 18, default: defaultQ(n), scale: 'log' },
    {
      id: `b${n}Slope`, name: `Band ${n} Flanke`, min: 12, max: 48, default: 24, unit: 'dB', step: 12,
      choices: [{ value: 12, label: '12 dB' }, { value: 24, label: '24 dB' }, { value: 48, label: '48 dB' }],
    },
  ];
};

export const eqFx: FxDefinition = {
  type: 'eq',
  name: 'Parametrischer EQ',
  category: 'Filter und EQ',
  params: [
    ...Array.from({ length: EQ_BANDS }, (_, i) => bandParams(i + 1)).flat(),
    { id: 'output', name: 'Ausgang', min: -24, max: 24, default: 0, unit: 'dB', step: 0.1 },
  ],
  presets: [
    { name: 'Neutral', params: {} },
    { name: 'Gesang klar', params: { b1On: 1, b1Freq: 90, b3Gain: -2, b3Freq: 300, b5Gain: 2, b5Freq: 3500, b6Gain: 2, b6Freq: 10000 } },
    { name: 'Kick Punch', params: { b1On: 1, b1Freq: 30, b2Gain: 3, b2Freq: 60, b3Gain: -4, b3Freq: 350, b3Q: 1.5, b5Gain: 3, b5Freq: 4000 } },
    { name: 'Bass straff', params: { b1On: 1, b1Freq: 35, b3Gain: -3, b3Freq: 250, b4Gain: 2, b4Freq: 900, b7On: 1, b7Freq: 6000 } },
    { name: 'Hi-Hat glänzend', params: { b1On: 1, b1Freq: 400, b1Slope: 48, b6Gain: 3, b6Freq: 9000 } },
    { name: 'Lo-Fi Radio', params: { b1On: 1, b1Freq: 300, b1Slope: 48, b7On: 1, b7Freq: 3500, b7Slope: 48, b4Gain: 4, b4Freq: 1200 } },
    { name: 'Telefonstimme', params: { b1On: 1, b1Freq: 450, b1Slope: 48, b7On: 1, b7Freq: 3200, b7Slope: 48, b4Gain: 5, b4Freq: 1600, b4Q: 1.2 } },
    { name: 'Gitarre mittig hell', params: { b1On: 1, b1Freq: 110, b2Gain: -2, b2Freq: 200, b4Gain: 2, b4Freq: 1200, b5Gain: 1, b5Freq: 3200, b7On: 1, b7Freq: 9000, output: -2 } },
    { name: 'Akustikgitarre hell', params: { b1On: 1, b1Freq: 90, b3Gain: -3, b3Freq: 250, b5Gain: 1.5, b5Freq: 4000, b6Gain: 3, b6Freq: 11000 } },
    { name: 'Gesang Luft', params: { b1On: 1, b1Freq: 100, b3Gain: -2, b3Freq: 350, b5Gain: 1.5, b5Freq: 3000, b6Gain: 4, b6Freq: 12000 } },
    { name: 'Klavier warm', params: { b1On: 1, b1Freq: 50, b2Gain: 2, b2Freq: 150, b5Gain: -2, b5Freq: 3500, b6Gain: -1.5, b6Freq: 9000 } },
    { name: 'Pad gefiltert', params: { b1On: 1, b1Freq: 250, b7On: 1, b7Freq: 4000, b7Slope: 24 } },
    { name: 'Mastering sanft', params: { b1On: 1, b1Freq: 25, b2Gain: 0.8, b2Freq: 90, b3Gain: -0.8, b3Freq: 300, b6Gain: 1, b6Freq: 10000 } },
  ],
  create(ctx, params) {
    const nyq = ctx.sampleRate / 2 - 1;
    const v = { ...params };
    const input = new GainNode(ctx);
    const output = new GainNode(ctx, { gain: dbToGain(v.output) });
    const sched = createScheduler(ctx);
    let prev: AudioNode = input;
    const bands = Array.from({ length: EQ_BANDS }, (_, i) => {
      const n = i + 1;
      const band = bandOf(v, n);
      const filters = band.stages.map((s) => new BiquadFilterNode(ctx, { type: s.type, frequency: clamp(s.freq, 10, nyq), Q: s.q, gain: s.gain }));
      const wet = new GainNode(ctx, { gain: band.on ? 1 : 0 });
      const dry = new GainNode(ctx, { gain: band.on ? 0 : 1 });
      const sum = new GainNode(ctx);
      wet.connect(sum);
      prev.connect(dry).connect(sum);
      const b = {
        n, src: prev, filters, wet, dry, sum,
        types: band.stages.map((s) => s.type),
        scheduledTypes: band.stages.map((s) => s.type),
        on: band.on,
        scheduledOn: band.on,
        wired: 0,
      };
      wire(b, band.on ? Math.max(1, band.stages.filter((s) => s !== FLAT).length) : 0);
      prev = sum;
      return b;
    });
    prev.connect(output);

    type Band = (typeof bands)[number];
    // Biquads cost audio-thread time even when flat or bypassed, so only the stages a band uses are
    // in its chain, and a switched-off band gets no input at all (Web Audio then skips silent nodes).
    function wire(b: { n: number; src: AudioNode; filters: BiquadFilterNode[]; wet: GainNode; on: boolean; wired: number }, usedOverride?: number) {
      const used = b.on ? (usedOverride ?? Math.max(1, bandOf(v, b.n).stages.filter((s) => s !== FLAT).length)) : 0;
      if (used === b.wired) return;
      if (b.wired) {
        b.src.disconnect(b.filters[0]);
        for (const f of b.filters) f.disconnect();
      }
      let x = b.src;
      for (const f of b.filters.slice(0, used)) { x.connect(f); x = f; }
      if (used) x.connect(b.wet);
      b.wired = used;
    }
    const applyStages = (b: Band, time?: number, immediate = false, opts?: FxParamOptions) => {
      const stages = bandOf(v, b.n).stages;
      stages.forEach((s, i) => {
        const f = b.filters[i];
        if (f.type !== s.type) { f.type = s.type; b.types[i] = s.type; }
        const vals: [AudioParam, number][] = [[f.frequency, clamp(s.freq, 10, nyq)], [f.Q, s.q], [f.gain, s.gain]];
        for (const [p, val] of vals) {
          if (immediate) p.setValueAtTime(val, ctx.currentTime); else setAP(ctx, p, val, time, opts);
        }
      });
      // A different stage count always comes with different stage types, i.e. through an immediate apply.
      if (immediate) wire(b);
    };
    const applyTypesOnly = (b: Band, targetTypes: BiquadFilterType[], targetUsed: number) => {
      targetTypes.forEach((t, i) => {
        const f = b.filters[i];
        if (f.type !== t) { f.type = t; b.types[i] = t; }
      });
      wire(b, targetUsed);
    };
    const fadeBand = (b: Band, on: boolean, time?: number) => {
      const at = Math.max(time ?? 0, ctx.currentTime);
      for (const [p, to] of [[b.wet.gain, on ? 1 : 0], [b.dry.gain, on ? 0 : 1]] as const) {
        p.cancelScheduledValues(at);
        p.setTargetAtTime(to, at, 0.004);
      }
    };
    // Discrete changes run at `time` through the scheduler; a lead of 30 ms lets the fades start on time.
    // A different biquad type would click, so the band fades to bypass, switches, and fades back.
    const restructure = (b: Band, targetStages: Stage[], time?: number) => {
      const targetTypes = targetStages.map((s) => s.type);
      const targetUsed = Math.max(1, targetStages.filter((s) => s !== FLAT).length);
      b.scheduledTypes = targetTypes;
      const apply = (at?: number) => {
        if (time === undefined) {
          applyStages(b, undefined, true);
          return;
        }
        applyTypesOnly(b, targetTypes, targetUsed);
        const paramAt = at ?? Math.max(time, ctx.currentTime);
        targetStages.forEach((s, i) => {
          const f = b.filters[i];
          setAP(ctx, f.frequency, clamp(s.freq, 10, nyq), paramAt);
          setAP(ctx, f.Q, s.q, paramAt);
          setAP(ctx, f.gain, s.gain, paramAt);
        });
      };
      sched.at(time, () => {
        if (!b.on) { apply(); return; }
        const at = Math.max(time ?? 0, ctx.currentTime);
        fadeBand(b, false, at);
        sched.at(at + 0.025, () => { apply(at + 0.025); if (b.on) fadeBand(b, true, at + 0.025); });
      }, 0.03);
    };

    return {
      input,
      output,
      setParam(id, value, time, opts) {
        v[id] = value;
        if (id === 'output') { setAP(ctx, output.gain, dbToGain(value), time, opts); return; }
        const m = /^b(\d)(On|Type|Freq|Gain|Q|Slope)$/.exec(id);
        const b = m ? bands[Number(m[1]) - 1] : undefined;
        if (!b) return;
        if (m![2] === 'On') {
          const on = value >= 0.5;
          if (on === b.scheduledOn) return;
          b.scheduledOn = on;
          const targetStages = bandOf(v, b.n).stages;
          const targetTypes = targetStages.map((s) => s.type);
          const targetUsed = Math.max(1, targetStages.filter((s) => s !== FLAT).length);
          sched.at(time, () => {
            if (on === b.on) return;
            b.on = on;
            if (on) {
              if (time === undefined) applyStages(b, undefined, true);
              else applyTypesOnly(b, targetTypes, targetUsed);
            }
            fadeBand(b, on, time);
            if (!on) sched.at(Math.max(time ?? 0, ctx.currentTime) + 0.03, () => { if (!b.on) wire(b); });
          }, 0.03);
          return;
        }
        const next = bandOf(v, b.n).stages;
        if (next.some((s, i) => s.type !== b.scheduledTypes[i])) restructure(b, next, time);
        else applyStages(b, time, false, opts);
      },
      dispose() {
        sched.dispose();
        input.disconnect();
        output.disconnect();
        for (const b of bands) {
          for (const n of [...b.filters, b.wet, b.dry, b.sum]) n.disconnect();
        }
      },
    };
  },
};
