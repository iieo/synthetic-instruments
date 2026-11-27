import { SR, mixInto, normalizePeak, stats, writeWav } from '../lib/audio.mjs';
import { render } from '../instruments/triangle.mjs';
import { fadeOut } from '../instruments/synth/dsp.mjs';
import { outPath } from './lib/out.mjs';

const t0 = performance.now();
const out = new Float64Array(Math.round(24 * SR));
let seed = 1;
const hit = (t, preset, velocity, opts = {}) => mixInto(out, render({ preset, velocity, seed: seed++, ...opts }), Math.round(t * SR));

// 1. One open stroke, left to ring.
hit(0.2, 'open', 0.8);

// 2. The classic pattern at 112 BPM: the hand closes on the triangle for the short notes and
// opens for the accent on the offbeat.
const e = 60 / 112 / 2;
const pat = 'mmOmmmOm';
for (let bar = 0; bar < 4; bar++) {
  [...pat].forEach((c, i) => {
    const t = 4 + (bar * 8 + i) * e + (i % 2 ? 0.008 : 0);
    if (c === 'O') hit(t, 'open', 0.7 + 0.05 * (bar % 2));
    else hit(t, 'muted', 0.45 + (i === 0 ? 0.2 : 0));
  });
}

// 3. A roll inside the hanging corner, then sizes side by side.
hit(13, 'roll', 0.6, { roll: 2.6 });
hit(17, 'small', 0.75);
hit(18.6, 'open', 0.75);
hit(20.2, 'large', 0.75);

fadeOut([out], 1);
normalizePeak([out], -3);
writeWav(outPath('triangle.wav'), [out]);
const s = stats([out]);
console.log(`triangle.wav: ${(out.length / SR).toFixed(1)} s, peak ${s.peakDb.toFixed(2)} dBFS, rms ${s.rmsDb.toFixed(1)} dB, max jump ${s.maxJump.toFixed(4)}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
