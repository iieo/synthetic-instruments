import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/tambourine.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const out = buffer(21.6, 1)[0];
const r = rng(11);
let seed = 1;
const play = (t, voice, velocity, jingles = 'steel') => mixInto(out, render({ voice, velocity, seed: seed++, jingles }), Math.round(t * SR));

// 1. Each way of playing alone: hit, shake, thumb roll, frame without head; then brass jingles.
let t = 0.2;
for (const [v, d] of [['hit', 1.2], ['shake', 1.5], ['thumb-roll', 2.1], ['headless', 1.1]]) { play(t, v, 0.85); t += d; }
play(t, 'hit', 0.85, 'brass'); t += 1.0;
play(t, 'shake', 0.85, 'brass'); t += 1.6;

// 2. A soul groove at 100 BPM: soft shakes on 1 and 3, hits on 2 and 4, the frame against the
// palm on the last sixteenth, louder in the second half.
const beat = 0.6, start = t + 0.2;
for (let bar = 0; bar < 4; bar++) {
  const g = bar < 2 ? 0.8 : 1;
  for (let b = 0; b < 4; b++) {
    const at = start + (bar * 4 + b) * beat + 0.005 * (r() - 0.5);
    if (b % 2) play(at, 'hit', 0.85 * g);
    else play(at, 'shake', 0.35 * g);
    if (b === 3) play(at + 0.75 * beat, 'headless', 0.45 * g);
  }
}
t = start + 16 * beat + 0.2;

// 3. Thumb roll crescendo into a final hit.
play(t, 'thumb-roll', 0.6);
play(t + 1.5, 'hit', 1);

const ch = normalizePeak([out], -3);
writeWav(outPath('tambourine.wav'), ch);
console.log({ seconds: +(out.length / SR).toFixed(2), renderMs: Date.now() - t0, ...stats(ch) });
