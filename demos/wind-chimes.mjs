import { SR, buffer, mixInto, stats, normalizePeak, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/wind-chimes.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const [L, R] = buffer(40, 2);
let end = 0;
function play(t, voice, velocity, opts = {}, gain = 1) {
  const [l, r] = render({ voice, velocity, ...opts });
  const s = Math.round(t * SR);
  mixInto(L, l, s, gain); mixInto(R, r, s, gain);
  end = Math.max(end, t + l.length / SR);
}

// 1. The striker pushed once by hand, then a finger down the bar chimes.
play(0.1, 'strike', 0.7, { seed: 2 });
play(3.6, 'bar-down', 0.7, { seed: 1 });
// 2. Medium chimes in C major pentatonic: a breeze, then the small chimes an octave higher join in
// a steady wind, then a gust on the medium chimes.
play(6.5, 'breeze', 0.6, { seed: 3 });
play(13, 'wind', 0.5, { size: 'small', seed: 4 }, 0.7);
play(19.5, 'gust', 0.8, { seed: 5 });
// 3. Deep chimes, hirajoshi tuning, a single push, and the bar chimes upwards to close.
play(28, 'strike', 0.6, { size: 'large', tuning: 'hirajoshi', seed: 6 });
play(32.5, 'bar-up', 0.5, { seed: 7 }, 0.8);

const n = Math.min(L.length, Math.round((end + 0.1) * SR));
const ch = normalizePeak([L.subarray(0, n), R.subarray(0, n)], -3);
writeWav(outPath('wind-chimes.wav'), ch);
console.log({ seconds: +(n / SR).toFixed(2), renderMs: Date.now() - t0, ...stats(ch) });
