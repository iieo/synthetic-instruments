// Character and utility processors for the studio effects.
//
// 'fx-noisegate'  Gate / downward expander. Input 0 = audio, input 1 = sidechain. Output 0 = audio,
//                 output 1 = linear gain (mono, meter). Peak detector through an optional highpass,
//                 hold time, separate open (attack) and close (release) smoothing in dB.
// 'fx-deesser'    Sibilance compressor. Detector = highpass at `freq` on the mono sum. Split mode
//                 reduces only the band above `freq` with two cascaded first-order high shelves of
//                 sqrt(g) each (x + (k - 1) * hp1(x), never a boost, exact when g = 1), wideband mode
//                 the whole signal. Output 1 = linear gain.
// 'fx-tremolo'    Tremolo or auto-pan, free in Hz or synced to the song clock (bps, beatHi, beatLo
//                 as in tempo.js). Never boosts: tremolo dips from 1, the pan law keeps the centre at 0 dB.
// 'fx-pitch'      Delay-line pitch shifter: two taps sweep a window and crossfade with sin²/cos²,
//                 so their gains always sum to 1.
// 'fx-tape'       Tape and vinyl: wow and flutter (modulated delay around a fixed centre that the
//                 effect reports as latency), asymmetric tanh saturation, tone lowpass, lowcut,
//                 hiss and crackle. Noise follows the input envelope, so a silent input stays silent.

const K = 'k-rate';
const TAU = Math.PI * 2;
const dbToLin = (db) => Math.exp(db * 0.11512925464970229);
const linToDb = (x) => (x > 1e-9 ? 8.685889638065035 * Math.log(x) : -180);
const coef = (ms) => (ms <= 0 ? 0 : Math.exp(-1000 / (ms * sampleRate)));
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0
const CLOCK = [
  { name: 'bps', defaultValue: 2, minValue: 0.01, maxValue: 20, automationRate: K },
  { name: 'beatHi', defaultValue: 0, minValue: -1e8, maxValue: 1e8, automationRate: K },
  { name: 'beatLo', defaultValue: 0, minValue: -2, maxValue: 2, automationRate: K },
];
const beatAt = (p) => p.beatHi[0] + p.beatLo[0] + (currentFrame / sampleRate) * p.bps[0];

/** RBJ biquad (Direct Form II transposed) with coefficient cache, one state pair per channel. */
class Biquad {
  constructor(type, channels) {
    this.type = type;
    this.f = -1; this.q = -1;
    this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0;
    this.z = new Float64Array(channels * 2);
  }

  set(f, q) {
    if (f === this.f && q === this.q) return;
    this.f = f; this.q = q;
    const w = TAU * Math.min(Math.max(f, 5), sampleRate * 0.45) / sampleRate;
    const cs = Math.cos(w), alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    const k = this.type === 'lp' ? 1 - cs : 1 + cs;
    this.b0 = k / 2 / a0; this.b1 = (this.type === 'lp' ? k : -k) / a0; this.b2 = this.b0;
    this.a1 = -2 * cs / a0; this.a2 = (1 - alpha) / a0;
  }

  run(x, c) {
    const z = this.z, j = c * 2;
    const y = this.b0 * x + z[j];
    z[j] = this.b1 * x - this.a1 * y + z[j + 1];
    z[j + 1] = this.b2 * x - this.a2 * y;
    return y;
  }

  check() { if (!Number.isFinite(this.z.reduce((a, b) => a + b, 0))) this.z.fill(0); }
}

class Base extends AudioWorkletProcessor {
  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
  }
}

class NoiseGateProcessor extends Base {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -45, minValue: -100, maxValue: 0, automationRate: K },
      { name: 'ratio', defaultValue: 50, minValue: 1, maxValue: 100, automationRate: K },
      { name: 'range', defaultValue: 60, minValue: 0, maxValue: 100, automationRate: K },
      { name: 'attack', defaultValue: 1, minValue: 0, maxValue: 500, automationRate: K },
      { name: 'hold', defaultValue: 30, minValue: 0, maxValue: 2000, automationRate: K },
      { name: 'release', defaultValue: 120, minValue: 1, maxValue: 5000, automationRate: K },
      { name: 'sidechain', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'scHpf', defaultValue: 20, minValue: 10, maxValue: 20000, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.env = 0;
    this.gr = 0;
    this.held = 0;
    this.hp = new Biquad('hp', 2);
  }

  process(inputs, outputs, p) {
    const main = inputs[0], out = outputs[0], meter = outputs[1][0];
    const n = out[0].length;
    const t = p.threshold[0], ratio = Math.max(1, p.ratio[0]), range = -Math.max(0, p.range[0]);
    const aOpen = coef(p.attack[0]), aClose = coef(p.release[0]);
    const holdN = Math.round(p.hold[0] * 0.001 * sampleRate);
    const envRel = coef(8);
    const det = p.sidechain[0] >= 0.5 ? inputs[1] : main;
    const useHp = p.scHpf[0] > 20.5;
    if (useHp) this.hp.set(p.scHpf[0], Math.SQRT1_2);
    const dc = Math.min(2, det.length);
    let env = this.env, gr = this.gr, held = this.held;
    for (let i = 0; i < n; i++) {
      let peak = 0;
      for (let c = 0; c < dc; c++) {
        let x = fin(det[c][i]);
        if (useHp) x = this.hp.run(x, c);
        const a = x < 0 ? -x : x;
        if (a > peak) peak = a;
      }
      env = peak > env ? peak : envRel * env + (1 - envRel) * peak;
      const lvl = linToDb(env);
      let target;
      // 3 dB hysteresis: open above the threshold, close only below threshold - 3.
      if (lvl >= t || (gr > -0.5 && lvl >= t - 3)) { target = 0; held = holdN; }
      else if (held > 0) { target = 0; held--; }
      else target = Math.max(range, (lvl - t) * (ratio - 1));
      gr = target > gr ? aOpen * gr + (1 - aOpen) * target : aClose * gr + (1 - aClose) * target;
      const g = dbToLin(gr);
      meter[i] = g;
      for (let c = 0; c < out.length; c++) out[c][i] = c < main.length ? fin(main[c][i]) * g : 0;
    }
    if (!(Math.abs(gr) < 1e6)) gr = 0;
    if (!Number.isFinite(env)) env = 0;
    this.hp.check();
    this.env = env; this.gr = gr; this.held = held;
    return this.alive;
  }
}

class DeEsserProcessor extends Base {
  static get parameterDescriptors() {
    return [
      { name: 'freq', defaultValue: 6000, minValue: 1000, maxValue: 16000, automationRate: K },
      { name: 'threshold', defaultValue: -30, minValue: -80, maxValue: 0, automationRate: K },
      { name: 'range', defaultValue: 8, minValue: 0, maxValue: 40, automationRate: K },
      { name: 'mode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.env = 0;
    this.gr = 0;
    this.det = new Biquad('hp', 1);
    this.det2 = new Biquad('hp', 1);
    this.hf = -1;
    this.hb0 = 1; this.ha1 = 0;
    this.hz = new Float64Array(8); // 2 stages x 2 channels x (x1, y1)
  }

  process(inputs, outputs, p) {
    const main = inputs[0], out = outputs[0], meter = outputs[1][0];
    const n = out[0].length;
    const f = p.freq[0], t = p.threshold[0], range = -Math.max(0, p.range[0]);
    const wide = p.mode[0] >= 0.5;
    this.det.set(f, 0.5412); this.det2.set(f, 1.3066);
    if (f !== this.hf) {
      this.hf = f;
      const k = Math.tan(Math.PI * Math.min(f, sampleRate * 0.45) / sampleRate);
      this.hb0 = 1 / (1 + k); this.ha1 = (k - 1) / (k + 1);
    }
    const hb0 = this.hb0, ha1 = this.ha1, hz = this.hz;
    const eA = coef(0.3), eR = coef(40), gA = coef(1), gR = coef(70);
    const nc = Math.min(2, main.length);
    let env = this.env, gr = this.gr;
    for (let i = 0; i < n; i++) {
      const l = nc ? fin(main[0][i]) : 0, r = nc > 1 ? fin(main[1][i]) : l;
      const s = this.det2.run(this.det.run(0.5 * (l + r), 0), 0);
      const a = s < 0 ? -s : s;
      env = a > env ? eA * env + (1 - eA) * a : eR * env + (1 - eR) * a;
      const over = linToDb(env) - t;
      const target = over > 0 ? Math.max(range, -over * 0.75) : 0;
      gr = target < gr ? gA * gr + (1 - gA) * target : gR * gr + (1 - gR) * target;
      const g = dbToLin(gr);
      meter[i] = g;
      const sg = Math.sqrt(g) - 1;
      for (let c = 0; c < out.length; c++) {
        let x = c === 0 ? l : r;
        if (wide) { out[c][i] = x * g; continue; }
        for (let st = 0; st < 2; st++) {
          const j = (st * 2 + Math.min(c, 1)) * 2;
          const y = hb0 * (x - hz[j]) - ha1 * hz[j + 1];
          hz[j] = x; hz[j + 1] = y;
          x += sg * y;
        }
        out[c][i] = x;
      }
    }
    if (!(Math.abs(gr) < 1e6)) gr = 0;
    if (!Number.isFinite(env)) env = 0;
    for (const b of [this.det, this.det2]) b.check();
    if (!Number.isFinite(this.hz.reduce((a, b) => a + b, 0))) this.hz.fill(0);
    this.env = env; this.gr = gr;
    return this.alive;
  }
}

class TremoloProcessor extends Base {
  static get parameterDescriptors() {
    return [
      ...CLOCK,
      { name: 'mode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: K }, // 0 tremolo, 1 auto-pan
      { name: 'rate', defaultValue: 5, minValue: 0.01, maxValue: 40, automationRate: K },
      { name: 'sync', defaultValue: 0, minValue: 0, maxValue: 64, automationRate: K }, // beats per cycle, 0 = free
      { name: 'depth', defaultValue: 0.5, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'shape', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: K }, // sine, triangle, square
      { name: 'spread', defaultValue: 0, minValue: 0, maxValue: 0.5, automationRate: K }, // phase offset R, cycles
    ];
  }

  constructor() {
    super();
    this.phase = 0;
    this.s = null;
  }

  lfo(shape, ph) {
    ph -= Math.floor(ph);
    if (shape === 1) return ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph;
    if (shape === 2) return Math.tanh(6 * Math.sin(TAU * ph)) / Math.tanh(6); // square with soft edges
    return Math.sin(TAU * ph);
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length;
    const shape = Math.round(p.shape[0]), pan = p.mode[0] >= 0.5, sync = p.sync[0];
    const bps = p.bps[0], b0 = beatAt(p), inc = p.rate[0] / sampleRate;
    if (!this.s) this.s = { depth: p.depth[0], spread: p.spread[0] };
    const s = this.s, k = 1 - Math.exp(-1 / (0.01 * sampleRate));
    const nc = input.length;
    let ph = this.phase;
    for (let i = 0; i < n; i++) {
      s.depth += (p.depth[0] - s.depth) * k;
      s.spread += (p.spread[0] - s.spread) * k;
      if (sync > 0) ph = (b0 + (i / sampleRate) * bps) / sync;
      else { ph += inc; if (ph >= 1) ph -= 1; }
      const xl = nc ? fin(input[0][i]) : 0, xr = nc > 1 ? fin(input[1][i]) : xl;
      let gl, gr;
      if (pan) {
        const v = s.depth * this.lfo(shape, ph);
        gl = Math.min(1, 1 - v); gr = Math.min(1, 1 + v);
      } else {
        gl = 1 - s.depth * (0.5 - 0.5 * this.lfo(shape, ph));
        gr = 1 - s.depth * (0.5 - 0.5 * this.lfo(shape, ph + s.spread));
      }
      out[0][i] = xl * gl;
      if (out.length > 1) out[1][i] = xr * gr;
    }
    this.phase = sync > 0 ? 0 : (Number.isFinite(ph) ? ph - Math.floor(ph) : 0);
    if (!Number.isFinite(s.depth + s.spread)) this.s = null;
    return this.alive;
  }
}

class PitchProcessor extends Base {
  static get parameterDescriptors() {
    return [
      { name: 'semitones', defaultValue: 0, minValue: -24, maxValue: 24, automationRate: K },
      { name: 'cents', defaultValue: 0, minValue: -100, maxValue: 100, automationRate: K },
      { name: 'window', defaultValue: 50, minValue: 10, maxValue: 120, automationRate: K }, // ms
      { name: 'mix', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: K },
    ];
  }

  constructor() {
    super();
    let size = 1;
    while (size < 0.13 * sampleRate + 8) size <<= 1;
    this.mask = size - 1;
    this.buf = [new Float32Array(size), new Float32Array(size)];
    this.pos = 0;
    this.phase = 0;
    this.s = null;
  }

  read(buf, d) {
    const rp = this.pos - d, i = Math.floor(rp), f = rp - i, m = this.mask;
    const a = buf[i & m], b = buf[(i + 1) & m];
    return a + (b - a) * f;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length;
    const ratio = 2 ** ((p.semitones[0] + p.cents[0] / 100) / 12);
    const tW = p.window[0] * 0.001 * sampleRate;
    if (!this.s) this.s = { ratio, w: tW, mix: p.mix[0] };
    const s = this.s, k = 1 - Math.exp(-1 / (0.02 * sampleRate));
    const nc = input.length, mask = this.mask;
    const bl = this.buf[0], br = this.buf[1];
    let ph = this.phase;
    for (let i = 0; i < n; i++) {
      s.ratio += (ratio - s.ratio) * k; s.w += (tW - s.w) * k; s.mix += (p.mix[0] - s.mix) * k;
      const xl = nc ? fin(input[0][i]) : 0, xr = nc > 1 ? fin(input[1][i]) : xl;
      bl[this.pos] = xl; br[this.pos] = xr;
      ph += (1 - s.ratio) / s.w;
      ph -= Math.floor(ph);
      const ph2 = ph + 0.5 - Math.floor(ph + 0.5);
      const d1 = 2 + ph * s.w, d2 = 2 + ph2 * s.w;
      const w1 = Math.sin(Math.PI * ph) ** 2, w2 = 1 - w1;
      const wl = this.read(bl, d1) * w1 + this.read(bl, d2) * w2;
      const wr = this.read(br, d1) * w1 + this.read(br, d2) * w2;
      out[0][i] = xl * (1 - s.mix) + wl * s.mix;
      if (out.length > 1) out[1][i] = xr * (1 - s.mix) + wr * s.mix;
      this.pos = (this.pos + 1) & mask;
    }
    this.phase = Number.isFinite(ph) ? ph : 0;
    if (!Number.isFinite(s.ratio + s.w + s.mix)) this.s = null;
    return this.alive;
  }
}

// Fixed centre of the wow/flutter delay. TS side reports it as `latency` (keep in sync with tape.ts).
const TAPE_CENTER = 0.003;
const WOW_MAX = 0.0022;
const FLUTTER_MAX = 0.00018;

class TapeProcessor extends Base {
  static get parameterDescriptors() {
    return [
      { name: 'drive', defaultValue: 6, minValue: 0, maxValue: 30, automationRate: K }, // dB
      { name: 'wow', defaultValue: 0.2, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'flutter', defaultValue: 0.2, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'tone', defaultValue: 12000, minValue: 500, maxValue: 20000, automationRate: K },
      { name: 'lowcut', defaultValue: 30, minValue: 10, maxValue: 1000, automationRate: K },
      { name: 'hiss', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'crackle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: K },
      { name: 'output', defaultValue: 0, minValue: -48, maxValue: 24, automationRate: K },
    ];
  }

  constructor() {
    super();
    let size = 1;
    while (size < (TAPE_CENTER + WOW_MAX + FLUTTER_MAX) * sampleRate + 8) size <<= 1;
    this.mask = size - 1;
    this.buf = [new Float32Array(size), new Float32Array(size)];
    this.pos = 0;
    this.t = 0;
    this.drift = 0; this.driftT = 0; this.target = 0;
    this.env = 0;
    this.pop = 0;
    this.rng = 0x9e3779b9;
    this.lp1 = new Biquad('lp', 2); this.lp2 = new Biquad('lp', 2);
    this.hp = new Biquad('hp', 2);
    this.s = null;
  }

  rand() {
    let x = this.rng;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng / 4294967296;
  }

  read(buf, d) {
    const rp = this.pos - d, i = Math.floor(rp), f = rp - i, m = this.mask;
    const xm = buf[(i - 1) & m], x0 = buf[i & m], x1 = buf[(i + 1) & m], x2 = buf[(i + 2) & m];
    const c1 = 0.5 * (x1 - xm), c2 = xm - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm) + 1.5 * (x0 - x1);
    return ((c3 * f + c2) * f + c1) * f + x0;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length;
    if (!this.s) this.s = { drive: p.drive[0], wow: p.wow[0], flutter: p.flutter[0], hiss: p.hiss[0], out: p.output[0] };
    const s = this.s, k = 1 - Math.exp(-1 / (0.02 * sampleRate));
    this.lp1.set(p.tone[0], 0.5412); this.lp2.set(p.tone[0], 1.3066);
    this.hp.set(p.lowcut[0], Math.SQRT1_2);
    const crackle = p.crackle[0];
    const popP = crackle * crackle * 40 / sampleRate; // up to ~40 pops per second
    const popDecay = Math.exp(-1 / (0.00025 * sampleRate));
    const envA = coef(5), envR = coef(250);
    const driftK = 1 - Math.exp(-1 / (0.4 * sampleRate));
    const nc = input.length, mask = this.mask;
    const bl = this.buf[0], br = this.buf[1];
    const center = TAPE_CENTER * sampleRate;
    const bias = 0.12, tb = Math.tanh(bias);
    for (let i = 0; i < n; i++) {
      s.drive += (p.drive[0] - s.drive) * k; s.wow += (p.wow[0] - s.wow) * k; s.flutter += (p.flutter[0] - s.flutter) * k;
      s.hiss += (p.hiss[0] - s.hiss) * k; s.out += (p.output[0] - s.out) * k;
      const xl = nc ? fin(input[0][i]) : 0, xr = nc > 1 ? fin(input[1][i]) : xl;
      bl[this.pos] = xl; br[this.pos] = xr;
      const a = Math.max(Math.abs(xl), Math.abs(xr));
      this.env = a > this.env ? envA * this.env + (1 - envA) * a : envR * this.env + (1 - envR) * a;

      // Wow: slow sine plus a random drift that picks a new target about twice a second.
      this.t += 1 / sampleRate;
      if (this.t >= this.driftT) { this.driftT = this.t + 0.3 + this.rand() * 0.5; this.target = this.rand() * 2 - 1; }
      this.drift += (this.target - this.drift) * driftK;
      const wow = 0.65 * Math.sin(TAU * 0.55 * this.t) + 0.35 * this.drift;
      const flut = Math.sin(TAU * 6.3 * this.t) * 0.7 + Math.sin(TAU * 9.7 * this.t) * 0.3;
      const d = center + (s.wow * WOW_MAX * wow + s.flutter * FLUTTER_MAX * flut) * sampleRate;
      let yl = this.read(bl, d), yr = this.read(br, d);

      const g = dbToLin(s.drive), comp = dbToLin(s.out) / Math.sqrt(g);
      yl = (Math.tanh(g * yl + bias) - tb) * comp;
      yr = (Math.tanh(g * yr + bias) - tb) * comp;

      const gate = Math.min(1, this.env / 0.05);
      if (s.hiss > 1e-4) {
        const h = s.hiss * 0.025 * gate;
        yl += (this.rand() * 2 - 1) * h; yr += (this.rand() * 2 - 1) * h;
      }
      if (popP > 0) {
        if (this.rand() < popP) this.pop += (this.rand() < 0.5 ? -1 : 1) * (0.05 + 0.25 * this.rand() ** 3) * crackle;
        this.pop *= popDecay;
        const c = this.pop * gate;
        yl += c; yr += c * 0.85;
      }
      yl = this.hp.run(this.lp2.run(this.lp1.run(yl, 0), 0), 0);
      yr = this.hp.run(this.lp2.run(this.lp1.run(yr, 1), 1), 1);
      out[0][i] = yl;
      if (out.length > 1) out[1][i] = yr;
      this.pos = (this.pos + 1) & mask;
    }
    if (this.t > 3600) { this.t -= 3600; this.driftT -= 3600; }
    for (const b of [this.lp1, this.lp2, this.hp]) b.check();
    if (!Number.isFinite(this.env + this.pop + this.drift + s.drive + s.wow + s.flutter + s.hiss + s.out)) {
      this.env = 0; this.pop = 0; this.drift = 0; this.s = null;
    }
    return this.alive;
  }
}

registerProcessor('fx-noisegate', NoiseGateProcessor);
registerProcessor('fx-deesser', DeEsserProcessor);
registerProcessor('fx-tremolo', TremoloProcessor);
registerProcessor('fx-pitch', PitchProcessor);
registerProcessor('fx-tape', TapeProcessor);
