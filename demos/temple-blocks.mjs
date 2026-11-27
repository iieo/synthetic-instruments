import { SR, buffer, mixInto, stats, normalizePeak, writeWav, rng } from '../lib/audio.mjs';
import { render } from '../instruments/temple-blocks.mjs';
import { outPath } from './lib/out.mjs';

const t0 = Date.now();
const [L, R] = buffer(21, 2);
const r = rng(5);
let seed = 1;
// The five blocks stand in a row from high (right) to low (left), the wood block in the middle.
const PAN = { block1: 0.6, block2: 0.3, block3: 0, block4: -0.3, block5: -0.6, woodblock: 0.1 };
function hit(t, voice, velocity, opts = {}) {
  const y = render({ voice, velocity, seed: seed++, ...opts });
  const th = ((PAN[voice] + 1) * Math.PI) / 4, s = Math.round(t * SR);
  mixInto(L, y, s, Math.cos(th)); mixInto(R, y, s, Math.sin(th));
}
const blocks = ['block1', 'block2', 'block3', 'block4', 'block5'];

// 1. Down the pentatonic set with rubber mallets, then the untuned set, then the wood block.
let t = 0.2;
for (const b of blocks) { hit(t, b, 0.8); t += 0.45; }
t += 0.3;
for (const b of blocks) { hit(t, b, 0.8, { tuning: 'untuned' }); t += 0.45; }
t += 0.3;
hit(t, 'woodblock', 0.8); hit(t + 0.45, 'woodblock', 0.5); t += 1.1;

// 2. The three mallets on the middle block, soft to hard.
for (const mallet of ['yarn', 'rubber', 'hard']) { hit(t, 'block3', 0.85, { mallet }); t += 0.5; }
t += 0.3;

// 3. Horse hooves on two blocks, then a pentatonic melody at 112 BPM over a wood block pulse.
for (let i = 0; i < 8; i++) {
  const at = t + i * 0.27 + (i % 2) * 0.09;
  hit(at, i % 2 ? 'block2' : 'block3', 0.55 + 0.25 * r(), { mallet: 'hard' });
}
t += 8 * 0.27 + 0.4;
const beat = 60 / 112 / 2;
const tune = [3, 2, 1, 2, 3, 3, 3, -1, 2, 2, 2, -1, 3, 1, 1, -1, 3, 2, 1, 2, 3, 3, 3, 3, 2, 2, 3, 2, 1, -1, 5, -1];
tune.forEach((k, i) => {
  if (i % 4 === 0) hit(t + i * beat, 'woodblock', 0.45, { mallet: 'hard' });
  if (k > 0) hit(t + i * beat + 0.004 * (r() - 0.5), blocks[k - 1], i % 4 === 0 ? 0.85 : 0.7);
});

const ch = normalizePeak([L, R], -3);
writeWav(outPath('temple-blocks.wav'), ch);
console.log({ seconds: +(L.length / SR).toFixed(2), renderMs: Date.now() - t0, ...stats(ch) });
