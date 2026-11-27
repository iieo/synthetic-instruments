import { SR } from '../../lib/audio.mjs';
import { Biquad } from '../rave/dsp.mjs';

function hermite(buf, mask, pos) {
  const i = Math.floor(pos), f = pos - i;
  const xm1 = buf[(i - 1) & mask], x0 = buf[i & mask], x1 = buf[(i + 1) & mask], x2 = buf[(i + 2) & mask];
  const c1 = 0.5 * (x1 - xm1), c2 = xm1 - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1);
  return ((c3 * f + c2) * f + c1) * f + x0;
}

// Three bucket-brigade lines fed by the same signal. Each line's clock is swept by the sum of a slow
// and a fast sine, and the three lines sit 120 degrees apart on both, so the summed pitch wobble
// nearly cancels while the timbre keeps moving. Every line has the BBD's anti-aliasing and
// reconstruction low-passes and a soft compander limit at the input.
// Returns the three wet lines; the caller matrixes them to stereo.
export function ensemble(x, { base = 0.0062, slow = 0.63, slowDepth = 0.0015, fast = 6.1, fastDepth = 0.00021, lp = 9000, phase = 0 } = {}) {
  const size = 2048, mask = size - 1, n = x.length;
  const buf = new Float64Array(size);
  const pre = [Biquad.lowpass(lp, 0.54), Biquad.lowpass(lp, 1.31)];
  const lines = [0, 1, 2].map(() => new Float64Array(n));
  const post = [0, 1, 2].map(() => [Biquad.lowpass(lp, 0.54), Biquad.lowpass(lp, 1.31)]);
  const ws = 2 * Math.PI * slow / SR, wf = 2 * Math.PI * fast / SR;
  const off = [0, 2 * Math.PI / 3, 4 * Math.PI / 3];
  for (let i = 0; i < n; i++) {
    const v = pre[1].tick(pre[0].tick(x[i]));
    buf[i & mask] = 1.6 * Math.tanh(v / 1.6);
    for (let k = 0; k < 3; k++) {
      const d = base + slowDepth * Math.sin(ws * i + off[k] + phase) + fastDepth * Math.sin(wf * i + off[k] + 1.7 * phase);
      const f = post[k];
      lines[k][i] = f[1].tick(f[0].tick(hermite(buf, mask, i - d * SR)));
    }
  }
  return lines;
}
