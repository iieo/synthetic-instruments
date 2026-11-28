// 'fx-transient'  Transient shaper like FL's Transient Processor. Below `split` Hz the signal
// passes unchanged (2-pole lowpass, the high band is the exact remainder, so the bands sum back
// to the input). The high band gets a gain from envelope differences: fast attack minus slow
// attack for transients, long release minus short release for the sustain. Linked stereo.
// `drive` blends in a peak-normalized saturation, so it never raises the peak level.

const K = 'k-rate';
const coef = (ms) => Math.exp(-1000 / (ms * sampleRate));
const toDb = (x) => (x > 1e-6 ? 8.685889638065035 * Math.log(x) : -120);
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0

class TransientProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'attack', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: K },
      { name: 'sustain', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: K },
      { name: 'split', defaultValue: 260, minValue: 5, maxValue: 2000, automationRate: K },
      { name: 'drive', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'output', defaultValue: 0, minValue: -24, maxValue: 12, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    this.f = -1;
    this.z = new Float64Array(4);
    this.e = new Float64Array(4); // fast attack, slow attack, short release, long release
    this.g = 1;
    this.out = 1;
    this.c = [coef(0.3), coef(20), coef(40), coef(40), coef(0.3), coef(25), coef(0.3), coef(350)];
  }

  setSplit(f) {
    if (f === this.f) return;
    this.f = f;
    const w = 2 * Math.PI * Math.min(f, sampleRate * 0.45) / sampleRate;
    const cs = Math.cos(w), alpha = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + alpha;
    this.b0 = (1 - cs) / 2 / a0; this.b1 = (1 - cs) / a0; this.b2 = this.b0;
    this.a1 = -2 * cs / a0; this.a2 = (1 - alpha) / a0;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length, nc = input.length;
    this.setSplit(p.split[0]);
    const att = p.attack[0], sus = p.sustain[0], drive = p.drive[0];
    const kd = 1 + drive * 7, kdn = 1 / Math.tanh(kd);
    const outT = Math.pow(10, p.output[0] / 20);
    const sm = coef(1);
    const { b0, b1, b2, a1, a2, z, e, c } = this;
    let g = this.g, og = this.out;
    for (let i = 0; i < n; i++) {
      const xl = nc ? fin(input[0][i]) : 0, xr = nc ? fin(input[nc > 1 ? 1 : 0][i]) : 0;
      let yl = b0 * xl + z[0]; z[0] = b1 * xl - a1 * yl + z[1]; z[1] = b2 * xl - a2 * yl;
      let yr = b0 * xr + z[2]; z[2] = b1 * xr - a1 * yr + z[3]; z[3] = b2 * xr - a2 * yr;
      const hl = xl - yl, hr = xr - yr;
      const lvl = Math.max(Math.abs(hl), Math.abs(hr));
      for (let k = 0; k < 4; k++) {
        const ca = c[k * 2], cr = c[k * 2 + 1];
        e[k] = lvl > e[k] ? ca * e[k] + (1 - ca) * lvl : cr * e[k] + (1 - cr) * lvl;
      }
      const tr = Math.max(0, toDb(e[0]) - toDb(e[1]));
      const st = Math.max(0, toDb(e[3]) - toDb(e[2]));
      let gdb = 0.6 * (att * tr + sus * st);
      if (gdb > 12) gdb = 12; else if (gdb < -24) gdb = -24;
      g = sm * g + (1 - sm) * Math.exp(gdb * 0.11512925464970229);
      og = sm * og + (1 - sm) * outT;
      let ol = yl + hl * g, or = yr + hr * g;
      if (drive > 0) {
        ol = (1 - drive) * ol + drive * Math.tanh(kd * ol) * kdn;
        or = (1 - drive) * or + drive * Math.tanh(kd * or) * kdn;
      }
      out[0][i] = ol * og;
      if (out.length > 1) out[1][i] = or * og;
    }
    if (!Number.isFinite(z[0] + z[1] + z[2] + z[3] + e[0] + e[1] + e[2] + e[3] + g + og)) {
      z.fill(0); e.fill(0); g = 1; og = outT;
    }
    this.g = g; this.out = og;
    return this.alive;
  }
}

registerProcessor('fx-transient', TransientProcessor);
