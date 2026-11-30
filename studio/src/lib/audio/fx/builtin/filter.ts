import type { FxDefinition } from '../types';
import {
  applyClock, BUTTERWORTH_Q, choices, clamp, createScheduler, dbToGain, disposeWorklet, prepareWorklet, qToDb, setAP,
  setStep, stereoGain, syncBeats, syncParam, workletParam,
} from './util';

const TYPES: BiquadFilterType[] = ['lowpass', 'highpass', 'bandpass', 'notch', 'peaking', 'lowshelf', 'highshelf'];
const DRIVE_RANGE = 16;
const DRIVE_MAX_DB = 24;
// The idle bank is retyped this long before a scheduled type switch, whose crossfade starts exactly on time.
const SWITCH_LEAD = 0.03;

// Clean below 0.5, soft above, never beyond 1. No oversampling: it would add an unreported delay
// that comb-filters against the slot's dry path at Mix < 100 %. Input domain [-1, 1] maps to [-DRIVE_RANGE, DRIVE_RANGE].
let driveCurve: Float32Array<ArrayBuffer> | null = null;
function getDriveCurve() {
  if (driveCurve) return driveCurve;
  const n = 8193;
  driveCurve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * DRIVE_RANGE, a = Math.abs(x);
    driveCurve[i] = a < 0.5 ? x : Math.sign(x) * (0.5 + 0.5 * Math.tanh((a - 0.5) / 0.5));
  }
  return driveCurve;
}

interface Bank { type: number; f1: BiquadFilterNode; f2: BiquadFilterNode; t12: GainNode; t24: GainNode; out: GainNode }

/** Stage setup per type. Slope 24 only changes the response of lowpass, highpass, bandpass and notch. */
function stageSetup(type: number, q: number, gain: number) {
  const t = TYPES[type] ?? 'lowpass';
  if (t === 'lowpass' || t === 'highpass') return { t1: t, t2: t, q1: qToDb(q), q2: qToDb(BUTTERWORTH_Q), g1: 0, g2: 0 };
  if (t === 'bandpass' || t === 'notch') return { t1: t, t2: t, q1: q, q2: q, g1: 0, g2: 0 };
  return { t1: t, t2: 'peaking' as BiquadFilterType, q1: q, q2: 1, g1: gain, g2: 0 };
}

const LFO_SHAPES = choices('Sinus', 'Dreieck', 'Sägezahn auf', 'Sägezahn ab', 'Rechteck', 'Zufall');

export const filterFx: FxDefinition = {
  type: 'filter',
  name: 'Filter',
  category: 'Filter und EQ',
  params: [
    {
      id: 'type', name: 'Typ', min: 0, max: TYPES.length - 1, default: 0, step: 1,
      choices: choices('Tiefpass', 'Hochpass', 'Bandpass', 'Kerbfilter', 'Glocke', 'Low Shelf', 'High Shelf'),
    },
    { id: 'frequency', name: 'Frequenz', min: 20, max: 20000, default: 8000, unit: 'Hz', scale: 'log' },
    { id: 'q', name: 'Güte', min: 0.1, max: 24, default: 0.707, scale: 'log' },
    { id: 'gain', name: 'Pegel', min: -24, max: 24, default: 0, unit: 'dB', step: 0.1 },
    { id: 'slope', name: 'Flanke', min: 12, max: 24, default: 12, unit: 'dB', step: 12, choices: [{ value: 12, label: '12 dB' }, { value: 24, label: '24 dB' }] },
    { id: 'drive', name: 'Drive', min: 0, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'lfoRate', name: 'LFO Tempo', min: 0.01, max: 20, default: 1, unit: 'Hz', scale: 'log' },
    syncParam('lfoSync', 'LFO Sync'),
    { id: 'lfoDepth', name: 'LFO Tiefe', min: 0, max: 4, default: 0, unit: 'Okt', step: 0.01 },
    { id: 'lfoShape', name: 'LFO Form', min: 0, max: LFO_SHAPES.length - 1, default: 0, step: 1, choices: LFO_SHAPES },
    { id: 'envDepth', name: 'Hüllkurve Tiefe', min: -4, max: 4, default: 0, unit: 'Okt', step: 0.01 },
    { id: 'envAttack', name: 'Hüllkurve Attack', min: 0.1, max: 200, default: 5, unit: 'ms', scale: 'log' },
    { id: 'envRelease', name: 'Hüllkurve Release', min: 5, max: 2000, default: 150, unit: 'ms', scale: 'log' },
  ],
  presets: [
    { name: 'Tiefpass weich', params: { type: 0, frequency: 2000, q: 0.707, slope: 12 } },
    { name: 'Tiefpass 24 dB', params: { type: 0, frequency: 1200, q: 1.2, slope: 24 } },
    { name: 'Hochpass Rumpeln weg', params: { type: 1, frequency: 80, q: 0.707, slope: 24 } },
    { name: 'Wobble 1/8', params: { type: 0, frequency: 400, q: 6, slope: 24, lfoSync: 4, lfoDepth: 2.5, drive: 30 } },
    { name: 'Langsamer Sweep', params: { type: 0, frequency: 800, q: 3, slope: 24, lfoSync: 1, lfoDepth: 2, lfoShape: 1 } },
    { name: 'Auto-Wah', params: { type: 2, frequency: 400, q: 4, envDepth: 3, envAttack: 3, envRelease: 120 } },
    { name: 'Sweep Aufbau (automatisieren)', params: { type: 1, frequency: 40, q: 1.5, slope: 24 } },
    { name: 'Pad dunkel atmend', params: { type: 0, frequency: 900, q: 1.5, slope: 24, lfoSync: 1, lfoDepth: 1.5, lfoShape: 0 } },
    { name: 'Telefon', params: { type: 2, frequency: 1500, q: 1.2, slope: 24, drive: 40 } },
  ],
  prepare: prepareWorklet('tempo'),
  create(ctx, params) {
    const nyq = ctx.sampleRate / 2 - 1;
    const v = { ...params };
    const input = stereoGain(ctx);
    const pre = new GainNode(ctx);
    const shaper = new WaveShaperNode(ctx, { curve: getDriveCurve(), oversample: 'none' });
    const post = new GainNode(ctx);
    const clean = new GainNode(ctx);
    const sum = new GainNode(ctx);
    const output = new GainNode(ctx);
    const mod = new AudioWorkletNode(ctx, 'fx-modsrc', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      parameterData: {
        rate: v.lfoRate, sync: syncBeats(v.lfoSync), shape: v.lfoShape, lfoDepth: v.lfoDepth,
        envDepth: v.envDepth, envAttack: v.envAttack, envRelease: v.envRelease,
      },
    });
    input.connect(pre).connect(shaper).connect(post).connect(sum);
    input.connect(clean).connect(sum);
    input.connect(mod);

    // Drive 0 is exactly the clean signal, the first 5 % blend into the shaper. Both paths stay
    // within the input peak or 1, so the blend does too.
    const driveGains = () => {
      const amt = clamp(v.drive, 0, 100) / 100;
      const d = dbToGain(amt * DRIVE_MAX_DB), blend = Math.min(1, amt * 20);
      return [d / DRIVE_RANGE, blend / Math.sqrt(d), 1 - blend];
    };
    const [preG, postG, cleanG] = driveGains();
    pre.gain.value = preG;
    post.gain.value = postG;
    clean.gain.value = cleanG;

    const freq = () => clamp(v.frequency, 10, nyq);
    const configure = (b: Bank, type: number) => {
      b.type = type;
      const s = stageSetup(type, v.q, v.gain);
      b.f1.type = s.t1; b.f2.type = s.t2;
      const at = ctx.currentTime;
      for (const [p, val] of [[b.f1.Q, s.q1], [b.f2.Q, s.q2], [b.f1.gain, s.g1], [b.f2.gain, s.g2]] as const) {
        p.setValueAtTime(val, at);
      }
    };
    const makeBank = (on: boolean): Bank => {
      const f1 = new BiquadFilterNode(ctx, { frequency: freq() });
      const f2 = new BiquadFilterNode(ctx, { frequency: freq() });
      const slope24 = v.slope >= 18;
      const t12 = new GainNode(ctx, { gain: slope24 ? 0 : 1 });
      const t24 = new GainNode(ctx, { gain: slope24 ? 1 : 0 });
      const out = new GainNode(ctx, { gain: on ? 1 : 0 });
      sum.connect(f1);
      f1.connect(t12).connect(out);
      f1.connect(f2).connect(t24).connect(out);
      out.connect(output);
      mod.connect(f1.detune);
      mod.connect(f2.detune);
      const b = { type: 0, f1, f2, t12, t24, out };
      configure(b, Math.round(v.type));
      return b;
    };
    const banks = [makeBank(true), makeBank(false)];
    let active = 0;

    const fade = (p: AudioParam, to: number, time?: number) => {
      const at = time ?? ctx.currentTime;
      p.cancelScheduledValues(at);
      p.setTargetAtTime(to, at, 0.005);
    };
    const wp = (name: string) => workletParam(mod, name);
    const sched = createScheduler(ctx);
    let scheduledType = clamp(Math.round(v.type), 0, TYPES.length - 1);

    return {
      input,
      output,
      setParam(id, value, time, opts) {
        v[id] = value;
        switch (id) {
          case 'type': {
            const t = clamp(Math.round(value), 0, TYPES.length - 1);
            if (t === scheduledType) return;
            scheduledType = t;
            const qSnap = v.q, gainSnap = v.gain;
            sched.at(time, () => {
              if (t === banks[active].type) return;
              const next = banks[1 - active];
              const at = time === undefined ? undefined : Math.max(time, ctx.currentTime);
              if (time === undefined) {
                configure(next, t);
              } else {
                next.type = t;
                const s = stageSetup(t, qSnap, gainSnap);
                next.f1.type = s.t1; next.f2.type = s.t2;
                for (const [p, val] of [[next.f1.Q, s.q1], [next.f2.Q, s.q2], [next.f1.gain, s.g1], [next.f2.gain, s.g2]] as const) {
                  p.setValueAtTime(val, at!);
                }
              }
              fade(banks[active].out.gain, 0, at);
              fade(next.out.gain, 1, at);
              active = 1 - active;
            }, SWITCH_LEAD);
            return;
          }
          case 'frequency':
            for (const b of banks) { setAP(ctx, b.f1.frequency, freq(), time, opts); setAP(ctx, b.f2.frequency, freq(), time, opts); }
            return;
          case 'q':
          case 'gain':
            for (const b of banks) {
              const s = stageSetup(time !== undefined ? scheduledType : b.type, v.q, v.gain);
              setAP(ctx, b.f1.Q, s.q1, time, opts); setAP(ctx, b.f2.Q, s.q2, time, opts); setAP(ctx, b.f1.gain, s.g1, time, opts);
            }
            return;
          case 'slope':
            for (const b of banks) { fade(b.t12.gain, value >= 18 ? 0 : 1, time); fade(b.t24.gain, value >= 18 ? 1 : 0, time); }
            return;
          case 'drive': {
            const [a, b, c] = driveGains();
            setAP(ctx, pre.gain, a, time, opts); setAP(ctx, post.gain, b, time, opts); setAP(ctx, clean.gain, c, time, opts);
            return;
          }
          case 'lfoRate': setAP(ctx, wp('rate'), value, time, opts); return;
          case 'lfoSync': setStep(ctx, wp('sync'), syncBeats(value), time); return;
          case 'lfoDepth': setAP(ctx, wp('lfoDepth'), value, time, opts); return;
          case 'lfoShape': setStep(ctx, wp('shape'), Math.round(value), time); return;
          case 'envDepth': setAP(ctx, wp('envDepth'), value, time, opts); return;
          case 'envAttack': setAP(ctx, wp('envAttack'), value, time, opts); return;
          case 'envRelease': setAP(ctx, wp('envRelease'), value, time, opts); return;
        }
      },
      setClock(clock) { applyClock(ctx, mod, clock); },
      dispose() {
        sched.dispose();
        disposeWorklet(mod);
        for (const n of [input, pre, shaper, post, clean, sum, output]) n.disconnect();
        for (const b of banks) for (const n of [b.f1, b.f2, b.t12, b.t24, b.out]) n.disconnect();
      },
    };
  },
};
