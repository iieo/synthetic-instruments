// 'fx-moddelay'  Stereo modulated delay for chorus and flanger. Output = dry * (1 - mix) + wet * mix.
// Delay per voice = delay + depth * (0.5 + 0.5 * sin), voices spread evenly over the LFO cycle,
// the right channel offset by `spread` degrees. Feedback runs per sample (no render-quantum limit),
// so short flanger delays with feedback work. Hermite interpolation, all params smoothed per sample.
// A change of `voices` fades voices in and out and glides the phase offsets of the sounding ones,
// so the LFO never jumps.

const K = 'k-rate';
const TAU = Math.PI * 2;
const MAX_VOICES = 4;
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0

class ModDelayProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rate', defaultValue: 0.8, minValue: 0.001, maxValue: 20, automationRate: K },
      { name: 'depth', defaultValue: 3, minValue: 0, maxValue: 20, automationRate: K }, // ms
      { name: 'delay', defaultValue: 8, minValue: 0.05, maxValue: 40, automationRate: K }, // ms
      { name: 'feedback', defaultValue: 0, minValue: -0.95, maxValue: 0.95, automationRate: K },
      { name: 'spread', defaultValue: 90, minValue: 0, maxValue: 180, automationRate: K }, // degrees
      { name: 'voices', defaultValue: 2, minValue: 1, maxValue: MAX_VOICES, automationRate: K },
      { name: 'mix', defaultValue: 0.5, minValue: 0, maxValue: 1, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    let size = 1;
    while (size < (0.065 * sampleRate) + 8) size <<= 1;
    this.mask = size - 1;
    this.buf = [new Float32Array(size), new Float32Array(size)];
    this.pos = 0;
    this.phase = 0;
    this.s = null; // smoothed params, set on the first block
    this.vg = new Float64Array(MAX_VOICES).fill(0);
    this.off = new Float64Array(MAX_VOICES); // LFO phase offset per voice
  }

  reset() {
    this.buf[0].fill(0); this.buf[1].fill(0);
    this.phase = 0;
    this.s = null;
  }

  read(buf, d) {
    const mask = this.mask;
    const rp = this.pos - d;
    const i = Math.floor(rp), f = rp - i;
    const xm = buf[(i - 1) & mask], x0 = buf[i & mask], x1 = buf[(i + 1) & mask], x2 = buf[(i + 2) & mask];
    const c1 = 0.5 * (x1 - xm), c2 = xm - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm) + 1.5 * (x0 - x1);
    return ((c3 * f + c2) * f + c1) * f + x0;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length;
    const msr = sampleRate * 0.001;
    const tDelay = p.delay[0] * msr, tDepth = p.depth[0] * msr, tFb = p.feedback[0];
    const tSpread = p.spread[0] / 360, tMix = p.mix[0];
    const nv = Math.max(1, Math.min(MAX_VOICES, Math.round(p.voices[0])));
    if (!this.s) {
      this.s = { delay: tDelay, depth: tDepth, fb: tFb, spread: tSpread, mix: tMix };
      for (let v = 0; v < MAX_VOICES; v++) { this.vg[v] = v < nv ? 1 : 0; this.off[v] = v < nv ? v / nv : 0; }
    }
    const s = this.s, vg = this.vg, off = this.off;
    const k = 1 - Math.exp(-1 / (0.02 * sampleRate));
    // Slow glide (300 ms), so a sounding voice bends its pitch only slightly.
    const kOff = 1 - Math.exp(-1 / (0.3 * sampleRate));
    for (let v = 0; v < nv; v++) if (vg[v] < 1e-3) off[v] = v / nv;
    const inc = p.rate[0] / sampleRate;
    const nc = input.length;
    const bufL = this.buf[0], bufR = this.buf[1], mask = this.mask;
    for (let i = 0; i < n; i++) {
      s.delay += (tDelay - s.delay) * k; s.depth += (tDepth - s.depth) * k; s.fb += (tFb - s.fb) * k;
      s.spread += (tSpread - s.spread) * k; s.mix += (tMix - s.mix) * k;
      let norm = 0;
      for (let v = 0; v < MAX_VOICES; v++) { vg[v] += ((v < nv ? 1 : 0) - vg[v]) * k; norm += vg[v]; }
      norm = norm > 1e-6 ? 1 / Math.sqrt(norm) : 0;
      const minD = 2; // Hermite reads one sample ahead
      let wl = 0, wr = 0, fbl = 0, fbr = 0;
      for (let v = 0; v < MAX_VOICES; v++) {
        if (v < nv) { let d = v / nv - off[v]; d -= Math.round(d); off[v] += d * kOff; }
        if (vg[v] < 1e-4) continue;
        const ph = this.phase + off[v];
        const dl = Math.max(minD, s.delay + s.depth * (0.5 + 0.5 * Math.sin(TAU * ph)));
        const dr = Math.max(minD, s.delay + s.depth * (0.5 + 0.5 * Math.sin(TAU * (ph + s.spread))));
        const tl = this.read(bufL, dl), tr = this.read(bufR, dr);
        wl += tl * vg[v]; wr += tr * vg[v];
        if (v === 0) { fbl = tl; fbr = tr; }
      }
      const xl = nc ? fin(input[0][i]) : 0, xr = nc ? fin(input[nc > 1 ? 1 : 0][i]) : 0;
      // Power-normalized feedback keeps the average level steady at high feedback.
      const fbIn = Math.sqrt(1 - s.fb * s.fb);
      bufL[this.pos] = xl * fbIn + s.fb * fbl;
      bufR[this.pos] = xr * fbIn + s.fb * fbr;
      const dry = 1 - s.mix;
      out[0][i] = xl * dry + wl * norm * s.mix;
      if (out.length > 1) out[1][i] = xr * dry + wr * norm * s.mix;
      this.pos = (this.pos + 1) & mask;
      this.phase += inc;
      if (this.phase >= 1) this.phase -= 1;
    }
    const last = (this.pos - 1) & mask;
    if (!Number.isFinite(bufL[last] + bufR[last] + s.delay + s.depth + s.fb + s.spread + s.mix + this.phase)) this.reset();
    return this.alive;
  }
}

registerProcessor('fx-moddelay', ModDelayProcessor);
