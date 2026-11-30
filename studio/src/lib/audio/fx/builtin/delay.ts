import type { FxDefinition, FxParamOptions } from '../types';
import { BUTTERWORTH_Q, choices, clamp, qToDb, setAP, stereoGain, syncBeats, syncParam } from './util';

const MAX_DELAY = 5;

// Two delay lines with a fixed routing matrix; the modes only change gains, so switching mode
// crossfades instead of rebuilding nodes. Feedback filters sit inside the loop (Butterworth, no
// resonance peak, so the loop gain stays below 1 up to 95 % feedback).
// [in L -> A, in R -> A, in L -> B, in R -> B, self feedback A->A and B->B, cross feedback A->B and B->A]
const MODES: Record<number, [number, number, number, number, 0 | 1, 0 | 1]> = {
  0: [0.5, 0.5, 0.5, 0.5, 1, 0], // mono
  1: [1, 0, 0, 1, 1, 0], // stereo
  2: [0.5, 0.5, 0, 0, 0, 1], // ping-pong: mono sum starts left, bounces
};

export const delayFx: FxDefinition = {
  type: 'delay',
  name: 'Delay',
  category: 'Raum und Zeit',
  params: [
    { id: 'time', name: 'Zeit', min: 1, max: 2000, default: 375, unit: 'ms', scale: 'log' },
    syncParam('sync', 'Tempo-Sync', 13),
    { id: 'feedback', name: 'Feedback', min: 0, max: 95, default: 40, unit: '%', step: 1 },
    { id: 'mode', name: 'Modus', min: 0, max: 2, default: 2, step: 1, choices: choices('Mono', 'Stereo', 'Ping-Pong') },
    { id: 'fbCut', name: 'Feedback Tiefpass', min: 500, max: 20000, default: 8000, unit: 'Hz', scale: 'log' },
    { id: 'fbLow', name: 'Feedback Hochpass', min: 20, max: 2000, default: 100, unit: 'Hz', scale: 'log' },
    { id: 'width', name: 'Breite', min: 0, max: 100, default: 100, unit: '%', step: 1 },
    { id: 'dry', name: 'Dry', min: 0, max: 100, default: 100, unit: '%', step: 1 },
    { id: 'wet', name: 'Wet', min: 0, max: 100, default: 35, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'Ping-Pong 1/8 punktiert', params: { sync: 13, mode: 2, feedback: 45, wet: 35 } },
    { name: 'Slapback', params: { sync: 0, time: 110, mode: 0, feedback: 10, wet: 30, fbCut: 6000 } },
    { name: 'Dub-Echo', params: { sync: 12, mode: 2, feedback: 75, fbCut: 2500, fbLow: 250, wet: 40 } },
    { name: 'Stereo breit', params: { sync: 0, time: 280, mode: 1, feedback: 30, width: 100, wet: 25 } },
    { name: 'Viertel Mono', params: { sync: 3, mode: 0, feedback: 35, wet: 30 } },
    { name: 'Gesang Throw 1/4', params: { sync: 3, mode: 2, feedback: 40, fbCut: 4500, fbLow: 300, dry: 0, wet: 100 } },
    { name: 'Gesang Throw 1/8 punktiert', params: { sync: 13, mode: 2, feedback: 35, fbCut: 5000, fbLow: 350, dry: 0, wet: 100 } },
    { name: 'Slapback Gesang', params: { sync: 0, time: 90, mode: 0, feedback: 0, fbCut: 5000, fbLow: 200, wet: 25 } },
    { name: 'Tape dunkel', params: { sync: 4, mode: 0, feedback: 55, fbCut: 1800, fbLow: 150, wet: 35 } },
  ],
  create(ctx, params) {
    const v = { ...params };
    let bpm = 120, clocked = false;
    const input = stereoGain(ctx);
    const output = new GainNode(ctx);
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
    const dry = new GainNode(ctx, { gain: v.dry / 100 });
    const wet = new GainNode(ctx, { gain: v.wet / 100 });
    input.connect(split);
    input.connect(dry).connect(output);
    merge.connect(wet).connect(output);

    const delayTime = () => clamp(v.sync > 0 ? (syncBeats(v.sync) * 60) / bpm : v.time / 1000, 0.001, MAX_DELAY);
    const line = () => {
      const d = new DelayNode(ctx, { maxDelayTime: MAX_DELAY, delayTime: delayTime() });
      const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: v.fbLow, Q: qToDb(BUTTERWORTH_Q) });
      const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: v.fbCut, Q: qToDb(BUTTERWORTH_Q) });
      d.connect(hp).connect(lp);
      return { d, hp, lp };
    };
    const A = line(), B = line();
    const g = () => new GainNode(ctx, { gain: 0 });
    const inLA = g(), inRA = g(), inLB = g(), inRB = g(), selfA = g(), selfB = g(), crossAB = g(), crossBA = g();
    split.connect(inLA, 0).connect(A.d);
    split.connect(inRA, 1).connect(A.d);
    split.connect(inLB, 0).connect(B.d);
    split.connect(inRB, 1).connect(B.d);
    A.lp.connect(selfA).connect(A.d);
    B.lp.connect(selfB).connect(B.d);
    A.lp.connect(crossAB).connect(B.d);
    B.lp.connect(crossBA).connect(A.d);
    // Width: L' = a L + b R, R' = b L + a R.
    const wLL = g(), wRL = g(), wLR = g(), wRR = g();
    A.lp.connect(wLL).connect(merge, 0, 0);
    B.lp.connect(wRL).connect(merge, 0, 0);
    A.lp.connect(wLR).connect(merge, 0, 1);
    B.lp.connect(wRR).connect(merge, 0, 1);

    const routing = (time?: number, init = false, opts?: FxParamOptions) => {
      const [la, ra, lb, rb, self, cross] = MODES[clamp(Math.round(v.mode), 0, 2)];
      const fb = clamp(v.feedback, 0, 95) / 100;
      const w = clamp(v.width, 0, 100) / 100, a = (1 + w) / 2, b = (1 - w) / 2;
      const vals: [AudioParam, number][] = [
        [inLA.gain, la], [inRA.gain, ra], [inLB.gain, lb], [inRB.gain, rb],
        [selfA.gain, self * fb], [selfB.gain, self * fb], [crossAB.gain, cross * fb], [crossBA.gain, cross * fb],
        [wLL.gain, a], [wRR.gain, a], [wRL.gain, b], [wLR.gain, b],
      ];
      for (const [p, val] of vals) if (init) p.value = val; else setAP(ctx, p, val, time, opts, 0.02);
    };
    routing(undefined, true);
    const retime = (time?: number, ramp = false) => {
      // Glide (tape-like) on live edits; scheduled automation anchors with setValueAtTime so linearRamp works.
      const target = delayTime();
      for (const l of [A, B]) {
        if (time !== undefined) {
          if (ramp) l.d.delayTime.linearRampToValueAtTime(target, time);
          else l.d.delayTime.setValueAtTime(target, time);
          continue;
        }
        const at = ctx.currentTime;
        l.d.delayTime.cancelScheduledValues(at);
        l.d.delayTime.setTargetAtTime(target, at, 0.04);
      }
    };

    return {
      input,
      output,
      setParam(id, value, time, opts) {
        v[id] = value;
        if (id === 'time' || id === 'sync') retime(time, id === 'time' && v.sync <= 0 && !!opts?.ramp);
        else if (id === 'mode') routing(time);
        else if (id === 'feedback' || id === 'width') routing(time, false, opts);
        else if (id === 'fbCut') for (const l of [A, B]) setAP(ctx, l.lp.frequency, value, time, opts);
        else if (id === 'fbLow') for (const l of [A, B]) setAP(ctx, l.hp.frequency, value, time, opts);
        else if (id === 'dry') setAP(ctx, dry.gain, value / 100, time, opts);
        else if (id === 'wet') setAP(ctx, wet.gain, value / 100, time, opts);
      },
      setClock(clock) {
        if (clock.bpm === bpm && clocked) return;
        bpm = clock.bpm;
        if (v.sync <= 0) { clocked = true; return; }
        if (clocked) retime(Math.max(clock.time, ctx.currentTime));
        else for (const l of [A, B]) { l.d.delayTime.cancelScheduledValues(0); l.d.delayTime.value = delayTime(); }
        clocked = true;
      },
      dispose() {
        for (const n of [input, output, split, merge, dry, wet, A.d, A.hp, A.lp, B.d, B.hp, B.lp,
          inLA, inRA, inLB, inRB, selfA, selfB, crossAB, crossBA, wLL, wRL, wLR, wRR]) n.disconnect();
      },
    };
  },
};
