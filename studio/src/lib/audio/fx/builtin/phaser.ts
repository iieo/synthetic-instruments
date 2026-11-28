import type { FxDefinition } from '../types';
import { clamp, setAP, stereoGain } from './util';

const MAX_STAGES = 12;
const STAGE_CHOICES = [2, 4, 6, 8, 10, 12].map((n) => ({ value: n, label: String(n) }));

// Native: 12 allpass biquads per side, always running; `stages` picks the tap after stage 2..12
// with a crossfade, so changing it never rebuilds nodes. The LFO moves `detune` (cents, so the
// sweep is even in octaves). The right side gets cos/sin of a second oscillator mixed in, which
// shifts its LFO phase smoothly by `spread`. No feedback: a native loop needs a 128-sample delay.
export const phaserFx: FxDefinition = {
  type: 'phaser',
  name: 'Phaser',
  category: 'Modulation',
  params: [
    { id: 'rate', name: 'Tempo', min: 0.02, max: 10, default: 0.4, unit: 'Hz', scale: 'log' },
    { id: 'depth', name: 'Tiefe', min: 0, max: 5, default: 2, unit: 'Okt', step: 0.01 },
    { id: 'center', name: 'Frequenz', min: 100, max: 8000, default: 700, unit: 'Hz', scale: 'log' },
    { id: 'stages', name: 'Stufen', min: 2, max: MAX_STAGES, default: 6, step: 2, choices: STAGE_CHOICES },
    { id: 'resonance', name: 'Schärfe', min: 0.1, max: 10, default: 0.7, scale: 'log' },
    { id: 'spread', name: 'Stereo-Versatz', min: 0, max: 180, default: 90, unit: '°', step: 1 },
    { id: 'mix', name: 'Mix', min: 0, max: 100, default: 50, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'Klassisch', params: { rate: 0.4, depth: 2, center: 700, stages: 4, resonance: 0.7, mix: 50 } },
    { name: 'Langsam breit', params: { rate: 0.1, depth: 3, center: 500, stages: 8, spread: 180, mix: 50 } },
    { name: 'Schnell', params: { rate: 3, depth: 1.2, center: 1200, stages: 6, mix: 50 } },
    { name: 'Tief und scharf', params: { rate: 0.25, depth: 2.5, center: 400, stages: 12, resonance: 3, mix: 50 } },
  ],
  create(ctx, params) {
    const v = { ...params };
    const input = stereoGain(ctx);
    const output = new GainNode(ctx);
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
    const dry = new GainNode(ctx, { gain: 1 - v.mix / 100 });
    const wet = new GainNode(ctx, { gain: v.mix / 100 });
    input.connect(split);
    input.connect(dry).connect(output);
    merge.connect(wet).connect(output);

    const wave = (re: number, im: number) =>
      new PeriodicWave(ctx, { real: [0, re], imag: [0, im], disableNormalization: true });
    const sin = new OscillatorNode(ctx, { frequency: v.rate, periodicWave: wave(0, 1) });
    const cos = new OscillatorNode(ctx, { frequency: v.rate, periodicWave: wave(1, 0) });
    const cents = () => clamp(v.depth, 0, 5) * 1200;
    const phi = () => (clamp(v.spread, 0, 180) * Math.PI) / 180;
    const modL = new GainNode(ctx, { gain: cents() });
    const modRs = new GainNode(ctx, { gain: cents() * Math.cos(phi()) });
    const modRc = new GainNode(ctx, { gain: cents() * Math.sin(phi()) });
    sin.connect(modL);
    sin.connect(modRs);
    cos.connect(modRc);

    const tapOf = (n: number) => clamp(Math.round(n / 2) * 2, 2, MAX_STAGES);
    const chain = (ch: number, mods: GainNode[]) => {
      const filters: BiquadFilterNode[] = [];
      const taps: GainNode[] = [];
      let prev: AudioNode = split;
      for (let i = 0; i < MAX_STAGES; i++) {
        const f = new BiquadFilterNode(ctx, { type: 'allpass', frequency: v.center, Q: v.resonance });
        if (i === 0) split.connect(f, ch); else prev.connect(f);
        for (const m of mods) m.connect(f.detune);
        filters.push(f);
        prev = f;
        if (i % 2 === 1) {
          const t = new GainNode(ctx, { gain: i + 1 === tapOf(v.stages) ? 1 : 0 });
          f.connect(t).connect(merge, 0, ch);
          taps.push(t);
        }
      }
      return { filters, taps };
    };
    const L = chain(0, [modL]), R = chain(1, [modRs, modRc]);
    const t0 = ctx.currentTime;
    sin.start(t0);
    cos.start(t0);

    return {
      input,
      output,
      setParam(id, value, time, opts) {
        v[id] = value;
        if (id === 'rate') { setAP(ctx, sin.frequency, value, time, opts); setAP(ctx, cos.frequency, value, time, opts); }
        else if (id === 'depth' || id === 'spread') {
          setAP(ctx, modL.gain, cents(), time, opts);
          setAP(ctx, modRs.gain, cents() * Math.cos(phi()), time, opts);
          setAP(ctx, modRc.gain, cents() * Math.sin(phi()), time, opts);
        } else if (id === 'center') for (const f of [...L.filters, ...R.filters]) setAP(ctx, f.frequency, value, time, opts);
        else if (id === 'resonance') for (const f of [...L.filters, ...R.filters]) setAP(ctx, f.Q, value, time, opts);
        else if (id === 'stages') {
          const sel = tapOf(value);
          for (const side of [L, R]) side.taps.forEach((t, i) => setAP(ctx, t.gain, (i + 1) * 2 === sel ? 1 : 0, time, undefined, 0.01));
        } else if (id === 'mix') { setAP(ctx, dry.gain, 1 - value / 100, time, opts); setAP(ctx, wet.gain, value / 100, time, opts); }
      },
      dispose() {
        try { sin.stop(); cos.stop(); } catch { /* not started */ }
        for (const n of [input, output, split, merge, dry, wet, sin, cos, modL, modRs, modRc, ...L.filters, ...R.filters, ...L.taps, ...R.taps]) n.disconnect();
      },
    };
  },
};
