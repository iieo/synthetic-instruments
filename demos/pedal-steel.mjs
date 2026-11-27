import { SR, buffer, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/pedal-steel.mjs';
import { noteToMidi } from '../instruments/strings-bowed/score.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const [out] = buffer(30);
let seed = 1;

function play(time, name, preset, duration, opts = {}) {
  const { gain = 1, velocity = 0.75, ...rest } = opts;
  const y = render({ midi: noteToMidi(name), preset, duration, velocity, seed: seed++, ...rest });
  mixInto(out, y, Math.round(time * SR), gain);
}

// A slow country ballad in E. Chords on the E9 neck: open E major, then the pedal pushes B up to
// C# for the A chord, the classic pedal-steel move. Swells hide the pick.
let t = 0.2;
for (const n of ['E3', 'B3', 'E4', 'G#4']) play(t, n, 'swell', 2.6, { gain: 0.6, velocity: 0.7 });
t += 2.8;
play(t, 'E4', 'swell', 2.6, { gain: 0.6, velocity: 0.7 });
play(t, 'A3', 'swell', 2.6, { gain: 0.6, velocity: 0.7 });
play(t, 'C#4', 'pedal', 2.6, { gain: 0.6, velocity: 0.7, vibrato: 'off' });
play(t, 'A4', 'swell', 2.6, { gain: 0.6, velocity: 0.7 });
t += 2.8;

// melody: the bar slides into the target notes
const melody = [
  ['B4', 'slide', 0.9], ['A4', 'picked', 0.45], ['G#4', 'picked', 0.45], ['E4', 'slide', 1.8],
  ['F#4', 'picked', 0.45], ['G#4', 'picked', 0.45], ['B4', 'slide', 0.9], ['C#5', 'pedal', 1.6],
  ['B4', 'picked', 0.6], ['G#4', 'slide', 2.2],
];
for (const [n, p, d] of melody) { play(t, n, p, d + 0.3, { velocity: 0.8 }); t += d; }
t += 0.4;

// high swells in thirds, then the pedal move once more and a long slide to the tonic
for (const [hi, lo] of [['G#5', 'E5'], ['A5', 'F#5'], ['B5', 'G#5']]) {
  play(t, hi, 'swell', 1.5, { gain: 0.7 });
  play(t, lo, 'swell', 1.5, { gain: 0.55 });
  t += 1.4;
}
play(t, 'E4', 'swell', 3.6, { gain: 0.55, velocity: 0.7 });
play(t, 'C#5', 'pedal', 3.6, { gain: 0.6, velocity: 0.75 });
play(t, 'A4', 'swell', 3.6, { gain: 0.55, velocity: 0.7 });
t += 3.6;
play(t, 'E5', 'slide', 3.2, { velocity: 0.85 });
play(t, 'B4', 'swell', 3.2, { gain: 0.5 });
play(t, 'G#4', 'swell', 3.2, { gain: 0.5 });

normalizePeak([out], -3);
writeWav(outPath('pedal-steel.wav'), [out]);
console.log(`out/pedal-steel.wav  ${(out.length / SR).toFixed(1)} s, ${(performance.now() - t0).toFixed(0)} ms`, stats([out]));
