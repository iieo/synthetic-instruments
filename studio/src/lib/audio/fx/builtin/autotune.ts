import { loadWorkletModule, workletUrl } from '../../worklets';
import type { FxDefinition, ParamSpec } from '../types';

const NOTE_NAMES = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];
const SCALE_NAMES = [
  'Chromatisch', 'Dur', 'Moll (natürlich)', 'Harmonisch Moll', 'Melodisch Moll', 'Dur-Pentatonik',
  'Moll-Pentatonik', 'Blues', 'Dorisch', 'Mixolydisch', 'Eigene',
];
/** Pitch classes per `scale` value relative to the key; keep in sync with SCALES in public/worklets/autotune.js. */
export const AUTOTUNE_SCALES: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 8, 11],
  [0, 2, 3, 5, 7, 9, 11], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 3, 5, 6, 7, 10], [0, 2, 3, 5, 7, 9, 10],
  [0, 2, 4, 5, 7, 9, 10], [],
];
// Continuous values run as AudioParams (sample-block exact automation), the rest goes over the port.
const AUDIO_PARAMS = new Set(['speed', 'humanize', 'gender', 'harmonyLevel', 'harmonyPan', 'dry']);
const LATENCY = 0.025;

const choices = (labels: string[]) => labels.map((label, value) => ({ value, label }));
const harmony = (i: number): ParamSpec => ({
  id: `h${i}`, name: `Stimme ${i}`, min: -7, max: 7, default: 0, step: 1, unit: 'Stufen',
  choices: Array.from({ length: 15 }, (_, k) => k - 7).map((v) => ({ value: v, label: v === 0 ? 'Aus' : v > 0 ? `+${v}` : `${v}` })),
});

export const autotuneFx: FxDefinition = {
  type: 'autotune',
  name: 'Autotune',
  category: 'Stimme',
  params: [
    { id: 'key', name: 'Tonart', min: 0, max: 11, default: 0, step: 1, choices: choices(NOTE_NAMES) },
    { id: 'scale', name: 'Skala', min: 0, max: SCALE_NAMES.length - 1, default: 1, step: 1, choices: choices(SCALE_NAMES) },
    ...NOTE_NAMES.map((n, i): ParamSpec => ({
      id: `n${i}`, name: `Note ${n}`, min: 0, max: 2, default: 0, step: 1, choices: choices(['Skala', 'An', 'Aus']),
    })),
    { id: 'speed', name: 'Geschwindigkeit', min: 0, max: 400, default: 40, unit: 'ms', step: 1 },
    { id: 'humanize', name: 'Natürlichkeit', min: 0, max: 100, default: 0, unit: '%', step: 1 },
    { id: 'formant', name: 'Formanten erhalten', min: 0, max: 1, default: 1, step: 1, choices: choices(['Aus', 'An']) },
    { id: 'gender', name: 'Formant', min: -12, max: 12, default: 0, unit: 'HT', step: 0.1 },
    { id: 'minFreq', name: 'Tiefster Ton', min: 50, max: 400, default: 70, unit: 'Hz', scale: 'log', step: 1 },
    { id: 'maxFreq', name: 'Höchster Ton', min: 300, max: 1500, default: 1000, unit: 'Hz', scale: 'log', step: 1 },
    { id: 'ref', name: 'Kammerton A', min: 415, max: 466, default: 440, unit: 'Hz', step: 0.1 },
    harmony(1), harmony(2), harmony(3),
    { id: 'harmonyLevel', name: 'Stimmen Pegel', min: 0, max: 100, default: 70, unit: '%', step: 1 },
    { id: 'harmonyPan', name: 'Stimmen Breite', min: 0, max: 100, default: 60, unit: '%', step: 1 },
    { id: 'dry', name: 'Original', min: 0, max: 100, default: 100, unit: '%', step: 1 },
  ],
  presets: [
    { name: 'Hart (T-Pain)', params: { speed: 0, humanize: 0, formant: 1, gender: 0, h1: 0, h2: 0, h3: 0, dry: 100 } },
    { name: 'Natürlich', params: { speed: 80, humanize: 70, formant: 1, gender: 0, h1: 0, h2: 0, h3: 0, dry: 100 } },
    { name: 'Harmonie Terz', params: { speed: 30, humanize: 40, h1: 2, h2: 0, h3: 0, harmonyLevel: 70, harmonyPan: 50, dry: 100 } },
    { name: 'Chor', params: { speed: 30, humanize: 40, h1: 2, h2: 4, h3: -3, harmonyLevel: 55, harmonyPan: 90, dry: 100 } },
    { name: 'Roboter', params: { scale: 0, speed: 0, humanize: 0, formant: 1, gender: -4, h1: 0, h2: 0, h3: 0, dry: 100 } },
    { name: 'Helium', params: { speed: 0, humanize: 0, formant: 0, gender: 7, h1: 0, h2: 0, h3: 0, dry: 100 } },
  ],
  prepare: (ctx) => loadWorkletModule(ctx, workletUrl('autotune')),
  create(ctx, params) {
    const latencySamples = Math.round(LATENCY * ctx.sampleRate);
    const parameterData: Record<string, number> = {};
    for (const id of AUDIO_PARAMS) parameterData[id] = params[id];
    const node = new AudioWorkletNode(ctx, 'autotune', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: 'explicit',
      channelInterpretation: 'speakers',
      parameterData,
      processorOptions: { params: { ...params }, latency: latencySamples },
    });
    const probe = { inHz: 0, outHz: 0, targetMidi: 0, voiced: 0 };
    node.port.onmessage = (e: MessageEvent) => {
      const d = e.data;
      if (d?.t !== 'probe') return;
      probe.inHz = d.inHz; probe.outHz = d.outHz; probe.targetMidi = d.targetMidi; probe.voiced = d.voiced;
    };
    return {
      input: node,
      output: node,
      latency: latencySamples / ctx.sampleRate,
      setParam(id, value, time, opts) {
        if (AUDIO_PARAMS.has(id)) {
          const p = node.parameters.get(id);
          // The processor reads these per block and smooths internally, so a step is click free.
          if (p && opts?.ramp && time !== undefined) p.linearRampToValueAtTime(value, time);
          else if (p) p.setValueAtTime(value, time ?? ctx.currentTime);
        } else node.port.postMessage({ t: 'set', id, value, time: time ?? 0 });
      },
      probe: () => probe,
      dispose() {
        node.port.postMessage({ t: 'dispose' });
        node.port.onmessage = null;
        node.port.close();
        node.disconnect();
      },
    };
  },
};
