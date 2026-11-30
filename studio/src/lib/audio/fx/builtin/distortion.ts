import type { FxDefinition } from '../types';
import { BUTTERWORTH_Q, choices, clamp, createScheduler, dbToGain, qToDb, setAP } from './util';

const RANGE = 64; // shaper input [-1, 1] covers [-64, 64]: drive up to 36 dB stays on the curve
const N = 16385;
const SHAPES: ((x: number) => number)[] = [
  (x) => Math.tanh(x),
  (x) => clamp(x, -1, 1),
  // Tube: soft on top, earlier and rounder below; the DC this creates is filtered out after.
  (x) => (x >= 0 ? Math.tanh(x) : 0.7 * (Math.exp(x / 0.7) - 1)),
  (x) => Math.sin(x),
];
const curves = new Map<number, Float32Array<ArrayBuffer>>();
function curve(mode: number) {
  let c = curves.get(mode);
  if (!c) {
    const f = SHAPES[mode] ?? SHAPES[0];
    c = new Float32Array(N);
    for (let i = 0; i < N; i++) c[i] = f(((i / (N - 1)) * 2 - 1) * RANGE);
    curves.set(mode, c);
  }
  return c;
}

// The browser's oversampling filters delay the shaped signal by a few samples (not reported by the
// node), so the dry share runs through an identity shaper with the same oversampling and lines up.
// Use `mix` here rather than the slot mix for parallel saturation.
const IDENTITY = new Float32Array([-RANGE, RANGE]);

// Every curve stays within ±1, so the output can't pass 0 dBFS at `output` 0 dB however hard the
// drive. Compensation 1/sqrt(drive) keeps quiet and loud inputs roughly at the same loudness.
export const distortionFx: FxDefinition = {
  type: 'distortion',
  name: 'Verzerrer',
  category: 'Verzerrung',
  params: [
    { id: 'mode', name: 'Modus', min: 0, max: 3, default: 0, step: 1, choices: choices('Soft Clip', 'Hard Clip', 'Röhre', 'Fold') },
    { id: 'drive', name: 'Drive', min: 0, max: 36, default: 12, unit: 'dB', step: 0.1 },
    { id: 'tone', name: 'Ton', min: 500, max: 20000, default: 20000, unit: 'Hz', scale: 'log' },
    { id: 'output', name: 'Ausgang', min: -24, max: 12, default: 0, unit: 'dB', step: 0.1 },
    { id: 'mix', name: 'Mix', min: 0, max: 100, default: 100, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'Warm', params: { mode: 2, drive: 8, tone: 12000 } },
    { name: 'Sättigung leicht', params: { mode: 0, drive: 4 } },
    { name: 'Crunch', params: { mode: 0, drive: 18, tone: 9000 } },
    { name: 'Fuzz', params: { mode: 1, drive: 30, tone: 5000 } },
    { name: 'Wavefolder', params: { mode: 3, drive: 14, tone: 14000, output: -3 } },
  ],
  create(ctx, params) {
    const v = { ...params };
    const input = new GainNode(ctx);
    const pre = new GainNode(ctx, { gain: dbToGain(v.drive) / RANGE });
    const shapers = [0, 1].map(() => new WaveShaperNode(ctx, { curve: curve(Math.round(v.mode)), oversample: '4x' }));
    const sel = [new GainNode(ctx, { gain: 1 }), new GainNode(ctx, { gain: 0 })];
    const dc = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 10, Q: qToDb(BUTTERWORTH_Q) });
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(v.tone, ctx.sampleRate / 2 - 1), Q: qToDb(BUTTERWORTH_Q) });
    const post = new GainNode(ctx);
    const dryIn = new GainNode(ctx, { gain: 1 / RANGE });
    const dryShaper = new WaveShaperNode(ctx, { curve: IDENTITY, oversample: '4x' });
    const dry = new GainNode(ctx);
    const output = new GainNode(ctx);
    input.connect(pre);
    shapers.forEach((s, i) => pre.connect(s).connect(sel[i]).connect(dc));
    dc.connect(tone).connect(post).connect(output);
    input.connect(dryIn).connect(dryShaper).connect(dry).connect(output);
    const postGain = () => (dbToGain(v.output) / Math.sqrt(dbToGain(v.drive))) * clamp(v.mix, 0, 100) / 100;
    const dryGain = () => dbToGain(v.output) * (1 - clamp(v.mix, 0, 100) / 100);
    post.gain.value = postGain();
    dry.gain.value = dryGain();
    let active = 0, mode = Math.round(v.mode), scheduledMode = mode;
    const sched = createScheduler(ctx);

    return {
      input,
      output,
      setParam(id, value, time, opts) {
        v[id] = value;
        if (id === 'drive') { setAP(ctx, pre.gain, dbToGain(value) / RANGE, time, opts); setAP(ctx, post.gain, postGain(), time, opts); }
        else if (id === 'output' || id === 'mix') { setAP(ctx, post.gain, postGain(), time, opts); setAP(ctx, dry.gain, dryGain(), time, opts); }
        else if (id === 'tone') setAP(ctx, tone.frequency, Math.min(value, ctx.sampleRate / 2 - 1), time, opts);
        else if (id === 'mode') {
          const m = clamp(Math.round(value), 0, SHAPES.length - 1);
          if (m === scheduledMode) return;
          scheduledMode = m;
          // The idle shaper gets the new curve 30 ms ahead, the crossfade to it starts at `time`.
          sched.at(time, () => {
            if (m === mode) return;
            mode = m;
            const next = 1 - active;
            shapers[next].curve = curve(m);
            const at = Math.max(time ?? 0, ctx.currentTime);
            for (const [i, to] of [[active, 0], [next, 1]]) { sel[i].gain.cancelScheduledValues(at); sel[i].gain.setTargetAtTime(to, at, 0.006); }
            active = next;
          }, 0.03);
        }
      },
      dispose() {
        sched.dispose();
        for (const n of [input, pre, ...shapers, ...sel, dc, tone, post, dryIn, dryShaper, dry, output]) n.disconnect();
      },
    };
  },
};
