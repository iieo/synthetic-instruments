import type { FxDefinition, FxParamOptions } from '../types';
import { BUTTERWORTH_Q, choices, clamp, dbToGain, qToDb, setAP } from './util';

// Native amp and filter cab: tight highpass, voicing EQ that drives the clipper (models), a tube-like
// asymmetric WaveShaper with 4x oversampling, a passive-style tone stack, presence, and a speaker
// model made of highpass, two resonances and a 24 dB lowpass. Models and cabs only move filter
// params, so switching glides instead of rebuilding nodes.
const RANGE = 128; // shaper input [-1, 1] covers [-128, 128]: 40 dB gain + model boost stay on the curve
const N = 16385;
let tubeCurve: Float32Array<ArrayBuffer> | null = null;
function getCurve() {
  if (tubeCurve) return tubeCurve;
  tubeCurve = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = ((i / (N - 1)) * 2 - 1) * RANGE;
    tubeCurve[i] = x >= 0 ? Math.tanh(x) : 0.75 * (Math.exp(x / 0.75) - 1);
  }
  return tubeCurve;
}

interface Voicing { pre: number; boost: [number, number, number]; scoop: [number, number, number]; air: [number, number]; gain: number }
// boost/scoop: [freq, gain dB, Q]; air: [freq, gain dB] high shelf after the clipper; gain: extra drive dB.
const MODELS: Voicing[] = [
  { pre: 20, boost: [1000, 0, 0.7], scoop: [500, 0, 0.7], air: [3000, 0], gain: 0 }, // neutral
  { pre: 75, boost: [1000, 0, 0.7], scoop: [450, -4, 0.6], air: [3200, 2.5], gain: 0 }, // American (Fender)
  { pre: 110, boost: [2200, 5, 0.8], scoop: [1300, 1.5, 0.9], air: [6500, -2.5], gain: 6 }, // British (EL84)
  { pre: 140, boost: [900, 4, 0.7], scoop: [400, -3, 0.8], air: [4500, 1], gain: 12 }, // British high gain
];

interface Cab { hp: number; hpQ: number; r1: [number, number, number]; r2: [number, number, number]; lp: number; lpQ: number }
const OFF: Cab = { hp: 10, hpQ: BUTTERWORTH_Q, r1: [100, 0, 1], r2: [2000, 0, 1], lp: 22000, lpQ: 1.3066 };
const CABS: Cab[] = [
  OFF,
  { hp: 85, hpQ: 0.8, r1: [110, 3, 1.4], r2: [2400, 3, 1.3], lp: 5500, lpQ: 1.2 }, // 1x12 open back (Deluxe)
  { hp: 70, hpQ: 0.8, r1: [100, 2.5, 1.3], r2: [2200, 2, 1.1], lp: 6200, lpQ: 1.1 }, // 2x12 open back (DeVille, Twin)
  { hp: 80, hpQ: 0.9, r1: [120, 2, 1.4], r2: [2800, 4, 1.1], lp: 5200, lpQ: 1.4 }, // 2x12 Alnico (AC30)
  { hp: 60, hpQ: 1.0, r1: [95, 4.5, 1.6], r2: [1700, 2, 1.0], lp: 4300, lpQ: 1.2 }, // 4x12 closed
  { hp: 350, hpQ: 1.0, r1: [700, 2, 1.0], r2: [1600, 5, 1.0], lp: 3800, lpQ: 1.3 }, // small speaker
  { hp: 500, hpQ: 1.1, r1: [900, 0, 1], r2: [1800, 6, 1.4], lp: 3000, lpQ: 1.2 }, // telephone
];

export const ampFx: FxDefinition = {
  type: 'amp',
  name: 'Gitarrenverstärker',
  category: 'Verzerrung',
  params: [
    { id: 'model', name: 'Verstärker', min: 0, max: 3, default: 1, step: 1, choices: choices('Neutral', 'Amerikanisch (Fender)', 'Britisch (EL84)', 'Britisch High Gain') },
    { id: 'gain', name: 'Gain', min: 0, max: 40, default: 12, unit: 'dB', step: 0.1 },
    { id: 'bass', name: 'Bass', min: -12, max: 12, default: 0, unit: 'dB', step: 0.1 },
    { id: 'mid', name: 'Mitten', min: -12, max: 12, default: 0, unit: 'dB', step: 0.1 },
    { id: 'treble', name: 'Höhen', min: -12, max: 12, default: 0, unit: 'dB', step: 0.1 },
    { id: 'presence', name: 'Präsenz', min: -12, max: 12, default: 0, unit: 'dB', step: 0.1 },
    { id: 'cab', name: 'Box', min: 0, max: CABS.length - 1, default: 1, step: 1, choices: choices('Aus', '1x12 offen', '2x12 offen', '2x12 Alnico', '4x12 geschlossen', 'Kleiner Lautsprecher', 'Telefon') },
    { id: 'output', name: 'Ausgang', min: -24, max: 12, default: 0, unit: 'dB', step: 0.1 },
  ],
  presets: [
    { name: 'Fender clean', params: { model: 1, gain: 4, bass: -1, mid: 0, treble: 3, presence: 1, cab: 2 } },
    { name: 'Fender crunch', params: { model: 1, gain: 17, bass: -2, mid: 3, treble: 3, presence: 2, cab: 2 } },
    // Measured on clean recorded guitars: more treble and presence piled the clipped harmonics up at
    // 2 to 5 kHz (about 20 % of the energy at 2 to 4 kHz on a lead line) and sounded metallic and fizzy.
    { name: 'Strokes Rhythmus', params: { model: 1, gain: 13, bass: -3, mid: 3, treble: 2, presence: 0, cab: 1 } },
    { name: 'Strokes Lead', params: { model: 1, gain: 15, bass: -2, mid: 3, treble: 0, presence: -2, cab: 1 } },
    { name: 'Britisch chime', params: { model: 2, gain: 6, bass: -2, mid: 1, treble: 3, presence: 2, cab: 3 } },
    { name: 'Britisch crunch', params: { model: 2, gain: 15, bass: -1, mid: 2, treble: 2, presence: 1, cab: 3 } },
    { name: 'Britisch High Gain', params: { model: 3, gain: 26, bass: 1, mid: 1, treble: 1, presence: 2, cab: 4, output: 6 } },
    { name: 'Kleiner Verstärker Gesang', params: { model: 2, gain: 16, bass: -6, mid: 6, treble: 2, presence: 0, cab: 5, output: -2 } },
    { name: 'Telefonstimme', params: { model: 0, gain: 10, bass: -4, mid: 4, treble: 0, cab: 6 } },
    { name: 'Bass-Amp', params: { model: 0, gain: 8, bass: 4, mid: -2, treble: -3, cab: 4 } },
  ],
  create(ctx, params) {
    const nyq = ctx.sampleRate / 2 - 1;
    const v = { ...params };
    const bq = (type: BiquadFilterType, frequency: number, Q = 1, gain = 0) =>
      new BiquadFilterNode(ctx, { type, frequency: Math.min(frequency, nyq), Q, gain });
    const m0 = MODELS[clamp(Math.round(v.model), 0, MODELS.length - 1)];
    const c0 = CABS[clamp(Math.round(v.cab), 0, CABS.length - 1)];
    const input = new GainNode(ctx);
    const tight = bq('highpass', m0.pre, qToDb(BUTTERWORTH_Q));
    const boost = bq('peaking', m0.boost[0], m0.boost[2], m0.boost[1]);
    const pre = new GainNode(ctx);
    const shaper = new WaveShaperNode(ctx, { curve: getCurve(), oversample: '4x' });
    const dc = bq('highpass', 10, qToDb(BUTTERWORTH_Q));
    const scoop = bq('peaking', m0.scoop[0], m0.scoop[2], m0.scoop[1]);
    const air = bq('highshelf', m0.air[0], 1, m0.air[1]);
    const bass = bq('lowshelf', 120, 1, v.bass);
    const mid = bq('peaking', 700, 0.8, v.mid);
    const treble = bq('highshelf', 2800, 1, v.treble);
    const presence = bq('highshelf', 5000, 1, v.presence);
    const cHp = bq('highpass', c0.hp, qToDb(c0.hpQ));
    const cR1 = bq('peaking', c0.r1[0], c0.r1[2], c0.r1[1]);
    const cR2 = bq('peaking', c0.r2[0], c0.r2[2], c0.r2[1]);
    const cLp1 = bq('lowpass', c0.lp, qToDb(0.5412));
    const cLp2 = bq('lowpass', c0.lp, qToDb(c0.lpQ));
    const output = new GainNode(ctx);
    const chain: AudioNode[] = [input, tight, boost, pre, shaper, dc, scoop, air, bass, mid, treble, presence, cHp, cR1, cR2, cLp1, cLp2, output];
    for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);

    const driveDb = () => v.gain + MODELS[clamp(Math.round(v.model), 0, MODELS.length - 1)].gain;
    // Same compensation as the distortion: 1/sqrt(drive) keeps quiet and loud settings close in level.
    const outGain = () => dbToGain(v.output) / Math.sqrt(dbToGain(driveDb()));
    pre.gain.value = dbToGain(driveDb()) / RANGE;
    output.gain.value = outGain();

    const voicing = (time?: number, opts?: FxParamOptions) => {
      const m = MODELS[clamp(Math.round(v.model), 0, MODELS.length - 1)];
      const vals: [AudioParam, number][] = [
        [tight.frequency, m.pre], [boost.frequency, m.boost[0]], [boost.gain, m.boost[1]], [boost.Q, m.boost[2]],
        [scoop.frequency, m.scoop[0]], [scoop.gain, m.scoop[1]], [scoop.Q, m.scoop[2]], [air.frequency, m.air[0]], [air.gain, m.air[1]],
        [pre.gain, dbToGain(driveDb()) / RANGE], [output.gain, outGain()],
      ];
      for (const [p, val] of vals) setAP(ctx, p, val, time, opts, 0.02);
    };
    const cabinet = (time?: number) => {
      const c = CABS[clamp(Math.round(v.cab), 0, CABS.length - 1)];
      const vals: [AudioParam, number][] = [
        [cHp.frequency, c.hp], [cHp.Q, qToDb(c.hpQ)], [cR1.frequency, c.r1[0]], [cR1.gain, c.r1[1]], [cR1.Q, c.r1[2]],
        [cR2.frequency, c.r2[0]], [cR2.gain, c.r2[1]], [cR2.Q, c.r2[2]],
        [cLp1.frequency, Math.min(c.lp, nyq)], [cLp2.frequency, Math.min(c.lp, nyq)], [cLp2.Q, qToDb(c.lpQ)],
      ];
      for (const [p, val] of vals) setAP(ctx, p, val, time, undefined, 0.02);
    };

    return {
      input,
      output,
      setParam(id, value, time, opts) {
        v[id] = value;
        if (id === 'model') voicing(time);
        else if (id === 'gain' || id === 'output') {
          setAP(ctx, pre.gain, dbToGain(driveDb()) / RANGE, time, opts);
          setAP(ctx, output.gain, outGain(), time, opts);
        } else if (id === 'cab') cabinet(time);
        else if (id === 'bass') setAP(ctx, bass.gain, value, time, opts);
        else if (id === 'mid') setAP(ctx, mid.gain, value, time, opts);
        else if (id === 'treble') setAP(ctx, treble.gain, value, time, opts);
        else if (id === 'presence') setAP(ctx, presence.gain, value, time, opts);
      },
      dispose() {
        for (const n of chain) n.disconnect();
      },
    };
  },
};
