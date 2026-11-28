// 'fx-reverb'  Algorithmic stereo reverb, wet signal only (predelay, low cut and dry/wet live
// outside in native nodes). Input diffusion (4 allpasses per side) into an 8-line feedback delay
// network with a Householder matrix, one-pole damping and RT60-matched decay per line, slow delay
// modulation against metallic ringing, M/S width on the output. Every param is smoothed, so size,
// decay and damping can be automated without clicks.

const K = 'k-rate';
const LINES_MS = [31.7, 37.3, 41.9, 47.9, 53.3, 59.9, 67.1, 73.7];
const MOD_HZ = [0.31, 0.43, 0.53, 0.37, 0.61, 0.47, 0.29, 0.57];
const AP_L = [229, 172, 611, 446];
const AP_R = [241, 181, 628, 467];
const AP_G = 0.6;
const sizeScale = (s) => 0.35 + 1.3 * s;
// NaN and +-Infinity become 0 (x - x is NaN for both).
const fin = (x) => (x - x === 0 ? x : 0);

class ReverbProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'size', defaultValue: 0.6, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'decay', defaultValue: 2, minValue: 0.1, maxValue: 30, automationRate: K }, // RT60 s
      { name: 'damping', defaultValue: 6000, minValue: 500, maxValue: 20000, automationRate: K }, // Hz
      { name: 'width', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    const sr = sampleRate, scale = sr / 48000;
    const maxLen = (LINES_MS[7] * sizeScale(1) + 2) * sr / 1000 + 8;
    let size = 1;
    while (size < maxLen) size <<= 1;
    this.mask = size - 1;
    this.lines = LINES_MS.map(() => new Float32Array(size));
    this.len = new Float64Array(8);
    this.lp = new Float64Array(8);
    this.gain = new Float64Array(8);
    this.s = new Float64Array(8);
    this.modPh = new Float64Array(8).map((_, i) => i / 8);
    this.pos = 0;
    this.ap = [AP_L, AP_R].map((lens) => lens.map((l) => {
      const n = Math.max(2, Math.round(l * scale));
      return { buf: new Float32Array(n), i: 0 };
    }));
    this.size = -1;
    this.damp = 0;
    this.width = 1;
    this.decay = 2;
  }

  reset() {
    for (const b of this.lines) b.fill(0);
    for (const side of this.ap) for (const st of side) st.buf.fill(0);
    this.lp.fill(0);
    this.size = -1;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length, sr = sampleRate;
    const tSize = p.size[0], tDecay = p.decay[0], tWidth = p.width[0];
    const tDamp = 1 - Math.exp(-2 * Math.PI * Math.min(p.damping[0], sr * 0.45) / sr);
    if (this.size < 0) { this.size = tSize; this.damp = tDamp; this.width = tWidth; this.decay = tDecay; }
    // Block-rate smoothing (about 60 ms) of the structural params.
    const kb = 1 - Math.exp(-n / (0.06 * sr));
    this.size += (tSize - this.size) * kb;
    this.decay += (tDecay - this.decay) * kb;
    this.damp += (tDamp - this.damp) * kb;
    this.width += (tWidth - this.width) * kb;
    const sc = sizeScale(this.size), modDepth = 0.3 * sr / 1000;
    for (let j = 0; j < 8; j++) {
      this.len[j] = LINES_MS[j] * sc * sr / 1000;
      // 1.15: the damping filters shorten the tail, measured RT60 lands on target this way.
      this.gain[j] = Math.pow(10, -3 * this.len[j] / (this.decay * 1.15 * sr));
    }
    // Wet level falls with longer tails so the reverb stays near input level.
    const norm = 0.55 * Math.sqrt(sc / (1 + this.decay));
    const lines = this.lines, len = this.len, lp = this.lp, gain = this.gain, s = this.s, mask = this.mask;
    const damp = this.damp, w = this.width, apL = this.ap[0], apR = this.ap[1];
    const nc = input.length;
    let pos = this.pos;
    for (let i = 0; i < n; i++) {
      let xl = nc ? fin(input[0][i]) : 0, xr = nc ? fin(input[nc > 1 ? 1 : 0][i]) : 0;
      for (let a = 0; a < 4; a++) {
        let st = apL[a], d = st.buf[st.i], y = d - AP_G * xl;
        st.buf[st.i] = xl + AP_G * y; st.i = st.i + 1 === st.buf.length ? 0 : st.i + 1; xl = y;
        st = apR[a]; d = st.buf[st.i]; y = d - AP_G * xr;
        st.buf[st.i] = xr + AP_G * y; st.i = st.i + 1 === st.buf.length ? 0 : st.i + 1; xr = y;
      }
      let sum = 0, ol = 0, or = 0;
      for (let j = 0; j < 8; j++) {
        const ph = this.modPh[j] + MOD_HZ[j] / sr;
        this.modPh[j] = ph >= 1 ? ph - 1 : ph;
        const rp = pos - (len[j] + modDepth * Math.sin(2 * Math.PI * ph));
        const k = Math.floor(rp), f = rp - k;
        const buf = lines[j];
        const tap = buf[k & mask] * (1 - f) + buf[(k + 1) & mask] * f;
        lp[j] += damp * (tap - lp[j]);
        const v = lp[j] * gain[j];
        s[j] = v;
        sum += v;
        if (j & 1) or += (j & 2 ? -v : v); else ol += (j & 2 ? -v : v);
      }
      sum *= 0.25; // Householder: x - (2 / N) * sum
      for (let j = 0; j < 8; j++) lines[j][pos] = s[j] - sum + (j & 1 ? xr : xl);
      const m = (ol + or) * 0.5, sd = (ol - or) * 0.5 * w;
      out[0][i] = (m + sd) * norm;
      if (out.length > 1) out[1][i] = (m - sd) * norm;
      pos = (pos + 1) & mask;
    }
    let ok = Number.isFinite(this.size + this.decay + this.damp + this.width);
    for (let j = 0; j < 8; j++) {
      if (Math.abs(lp[j]) < 1e-20) lp[j] = 0;
      else if (!Number.isFinite(lp[j]) || !Number.isFinite(lines[j][(pos - 1) & mask])) ok = false;
    }
    if (!ok) this.reset();
    else this.pos = pos;
    return this.alive;
  }
}

registerProcessor('fx-reverb', ReverbProcessor);
