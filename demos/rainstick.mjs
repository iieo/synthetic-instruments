import { SR, buffer, mixInto, stats, normalizePeak, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/rainstick.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const [L, R] = buffer(33, 2);
let end = 0;
function play(t, voice, velocity, fill = 'normal', seed = 1) {
  const [l, r] = render({ voice, velocity, fill, seed });
  const s = Math.round(t * SR);
  mixInto(L, l, s); mixInto(R, r, s);
  end = Math.max(end, t + l.length / SR);
  return t + l.length / SR;
}

// 1. Turned over briskly, then turned back the other way (mirrored in the stereo image).
let t = play(0.1, 'tilt-short', 0.9, 'normal', 1);
const [l2, r2] = render({ voice: 'tilt-short', velocity: 0.6, seed: 2 });
mixInto(L, r2, Math.round((t - 0.6) * SR)); mixInto(R, l2, Math.round((t - 0.6) * SR));
t += l2.length / SR - 0.4;

// 2. Three shakes of rising strength, a light and a full stick.
t = play(t, 'shake', 0.4, 'normal', 3) - 0.3;
t = play(t, 'shake', 0.7, 'light', 4) - 0.3;
t = play(t, 'shake', 1, 'full', 5);

// 3. A slow tilt: a long, thinning trickle.
play(t + 0.2, 'tilt-long', 0.5, 'full', 6);

const n = Math.min(L.length, Math.round((end + 0.1) * SR));
const ch = normalizePeak([L.subarray(0, n), R.subarray(0, n)], -3);
writeWav(outPath('rainstick.wav'), ch);
console.log({ seconds: +(n / SR).toFixed(2), renderMs: Date.now() - t0, ...stats(ch) });
