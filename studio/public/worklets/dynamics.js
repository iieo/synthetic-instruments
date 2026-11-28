// Dynamics processors for the studio effects.
//
// 'fx-compressor'  input 0 = main signal, input 1 = sidechain. Output 0 = processed audio,
//                  output 1 = linear gain reduction (mono, for the meter).
//                  Feed-forward, peak detector, soft knee in the dB domain, attack/release on the
//                  gain reduction (decoupled smoothing). The detector runs on the sidechain input
//                  when `sidechain` >= 0.5, else on the main signal, both through a 2-pole highpass.
// 'fx-limiter'     Brickwall lookahead limiter. Output 0 = audio, output 1 = linear gain.
//                  processorOptions.delay = fixed latency in samples (max lookahead + 7).
//                  Detection uses sample peaks plus a 4x polyphase interpolation (true-peak near),
//                  a sliding minimum over the lookahead, release smoothing and a box filter of the
//                  lookahead length, so the gain has reached its target when the peak arrives.
//                  A final clamp at the ceiling guarantees the output never exceeds it.

const dbToLin = (db) => Math.exp(db * 0.11512925464970229);
const linToDb = (x) => (x > 1e-9 ? 8.685889638065035 * Math.log(x) : -180);
const coef = (ms) => (ms <= 0 ? 0 : Math.exp(-1000 / (ms * sampleRate)));
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0

function computeGain(x, t, r, knee) {
  const over = x - t;
  if (knee > 0 && 2 * Math.abs(over) <= knee) {
    const k = over + knee / 2;
    return (1 / r - 1) * k * k / (2 * knee);
  }
  return over > 0 ? over / r - over : 0;
}

class CompressorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = 'k-rate';
    return [
      { name: 'threshold', defaultValue: -18, minValue: -80, maxValue: 0, automationRate: k },
      { name: 'ratio', defaultValue: 4, minValue: 1, maxValue: 100, automationRate: k },
      { name: 'attack', defaultValue: 10, minValue: 0, maxValue: 1000, automationRate: k },
      { name: 'release', defaultValue: 120, minValue: 1, maxValue: 5000, automationRate: k },
      { name: 'knee', defaultValue: 6, minValue: 0, maxValue: 36, automationRate: k },
      { name: 'makeup', defaultValue: 0, minValue: -48, maxValue: 48, automationRate: k },
      { name: 'auto', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'sidechain', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'scHpf', defaultValue: 20, minValue: 10, maxValue: 20000, automationRate: k },
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    this.gr = 0;
    this.makeup = 1;
    this.hpF = -1;
    this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0;
    this.z = new Float64Array(4); // two channels x two states
  }

  updateHp(f) {
    if (f === this.hpF) return;
    this.hpF = f;
    const w = 2 * Math.PI * Math.min(f, sampleRate * 0.45) / sampleRate;
    const cs = Math.cos(w), alpha = Math.sin(w) / (2 * Math.SQRT1_2);
    const a0 = 1 + alpha;
    this.b0 = (1 + cs) / 2 / a0; this.b1 = -(1 + cs) / a0; this.b2 = this.b0;
    this.a1 = -2 * cs / a0; this.a2 = (1 - alpha) / a0;
  }

  process(inputs, outputs, p) {
    const main = inputs[0], out = outputs[0], meter = outputs[1][0];
    const n = out[0].length;
    const t = p.threshold[0], r = Math.max(1, p.ratio[0]), knee = p.knee[0];
    const aA = coef(p.attack[0]), aR = coef(p.release[0]);
    const auto = p.auto[0] >= 0.5 ? -0.5 * computeGain(0, t, r, knee) : 0;
    const mkTarget = dbToLin(p.makeup[0] + auto);
    const mkC = coef(5);
    const det = p.sidechain[0] >= 0.5 ? inputs[1] : main;
    const useHp = p.scHpf[0] > 20.5;
    if (useHp) this.updateHp(p.scHpf[0]);
    const z = this.z, b0 = this.b0, b1 = this.b1, b2 = this.b2, a1 = this.a1, a2 = this.a2;
    const dc = Math.min(2, det.length);
    let gr = this.gr, mk = this.makeup;
    for (let i = 0; i < n; i++) {
      let peak = 0;
      for (let c = 0; c < dc; c++) {
        let x = fin(det[c][i]);
        if (useHp) {
          const j = c * 2;
          const y = b0 * x + z[j];
          z[j] = b1 * x - a1 * y + z[j + 1];
          z[j + 1] = b2 * x - a2 * y;
          x = y;
        }
        const a = x < 0 ? -x : x;
        if (a > peak) peak = a;
      }
      const target = computeGain(linToDb(peak), t, r, knee);
      gr = target < gr ? aA * gr + (1 - aA) * target : aR * gr + (1 - aR) * target;
      mk = mkC * mk + (1 - mkC) * mkTarget;
      const g = dbToLin(gr);
      meter[i] = g;
      const gain = g * mk;
      for (let c = 0; c < out.length; c++) out[c][i] = c < main.length ? fin(main[c][i]) * gain : 0;
    }
    if (!(Math.abs(gr) < 1e6)) gr = 0;
    if (!Number.isFinite(mk)) mk = mkTarget;
    if (!Number.isFinite(z[0] + z[1] + z[2] + z[3])) z.fill(0);
    this.gr = gr;
    this.makeup = mk;
    return this.alive;
  }
}

// 4x oversampling for true-peak detection: phases 1/4, 2/4, 3/4 between x[n-8] and x[n-7],
// 16-tap Hann-windowed sinc, each phase normalized to unity DC gain.
const TP_TAPS = 16, TP_LAG = 8;
const TP = [1, 2, 3].map((k) => {
  const t = k / 4, h = new Float64Array(TP_TAPS);
  let s = 0;
  for (let j = 0; j < TP_TAPS; j++) {
    const x = t - (j - (TP_TAPS / 2 - 1)); // tap j reads x[n - 15 + j]; j = 7 is x[n-8]
    const w = 0.5 + 0.5 * Math.cos(Math.PI * x / (TP_TAPS / 2 + 1));
    h[j] = (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w;
    s += h[j];
  }
  for (let j = 0; j < TP_TAPS; j++) h[j] /= s;
  return h;
});

class LimiterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = 'k-rate';
    return [
      { name: 'gain', defaultValue: 0, minValue: -24, maxValue: 36, automationRate: k },
      { name: 'ceiling', defaultValue: -1, minValue: -24, maxValue: 0, automationRate: k },
      { name: 'release', defaultValue: 80, minValue: 1, maxValue: 3000, automationRate: k },
      { name: 'lookahead', defaultValue: 5, minValue: 0, maxValue: 10, automationRate: k },
    ];
  }

  constructor(options) {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    // Fixed latency: max lookahead plus the detector lag, so lookahead changes never move the audio.
    const opt = options && options.processorOptions;
    this.delay = Math.max(TP_LAG, (opt && opt.delay) || Math.ceil(0.01 * sampleRate) + TP_LAG - 1);
    let size = 1;
    while (size < this.delay + TP_TAPS + 4) size <<= 1;
    this.mask = size - 1;
    this.audio = [new Float32Array(size), new Float32Array(size)];
    this.gains = new Float64Array(size).fill(1);
    this.rHist = new Float64Array(size).fill(1);
    this.dqVal = new Float64Array(size);
    this.dqIdx = new Float64Array(size);
    this.dqHead = 0;
    this.dqTail = 0;
    this.pos = 0;
    this.age = 0;
    this.r = 1;
    this.box = 1;
    this.sum = 1;
    this.inGain = 1;
  }

  setBox(b) {
    if (b === this.box) return;
    this.box = b;
    let s = 0;
    for (let k = 0; k < b; k++) s += this.rHist[(this.pos - 1 - k) & this.mask];
    this.sum = s;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0], meter = outputs[1][0];
    const n = out[0].length;
    const ceil = dbToLin(p.ceiling[0]);
    const relC = coef(p.release[0]);
    const gainTarget = dbToLin(p.gain[0]);
    const D = this.delay;
    // Detection at time n covers samples n-8..n, so the gain must be fully down LAG-1 samples
    // after the box window: audio delay = box + LAG - 1, hold = box + LAG.
    this.setBox(Math.max(1, Math.min(D - TP_LAG + 1, Math.round(p.lookahead[0] * 0.001 * sampleRate))));
    const box = this.box, gDelay = D - (box + TP_LAG - 1), hold = box + TP_LAG;
    const mask = this.mask, audio = this.audio, gains = this.gains, rHist = this.rHist;
    const dqVal = this.dqVal, dqIdx = this.dqIdx;
    const h1 = TP[0], h2 = TP[1], h3 = TP[2];
    const inC = coef(5);
    const nc = input.length;
    let pos = this.pos, age = this.age, r = this.r, sum = this.sum, head = this.dqHead, tail = this.dqTail, ig = this.inGain;
    for (let i = 0; i < n; i++) {
      ig = inC * ig + (1 - inC) * gainTarget;
      let peak = 0;
      for (let c = 0; c < 2; c++) {
        const x = nc === 0 ? 0 : fin(input[c < nc ? c : 0][i]) * ig;
        const buf = audio[c];
        buf[pos] = x;
        let m = x < 0 ? -x : x;
        let v1 = 0, v2 = 0, v3 = 0;
        for (let j = 0; j < TP_TAPS; j++) {
          const s = buf[(pos - (TP_TAPS - 1) + j) & mask];
          v1 += h1[j] * s; v2 += h2[j] * s; v3 += h3[j] * s;
        }
        if (v1 < 0) v1 = -v1; if (v2 < 0) v2 = -v2; if (v3 < 0) v3 = -v3;
        if (v1 > m) m = v1; if (v2 > m) m = v2; if (v3 > m) m = v3;
        if (m > peak) peak = m;
      }
      const req = peak > ceil ? ceil / peak : 1;
      // Sliding minimum of req over the last `hold` samples (monotonic deque).
      while (tail > head && dqVal[(tail - 1) & mask] >= req) tail--;
      dqVal[tail & mask] = req;
      dqIdx[tail & mask] = age;
      tail++;
      while (dqIdx[head & mask] <= age - hold) head++;
      const held = dqVal[head & mask];
      // Instant attack, smooth release; r never exceeds the held minimum.
      r = held < r ? held : held + (r - held) * relC;
      sum += r - rHist[(pos - box) & mask];
      rHist[pos] = r;
      gains[pos] = sum / box;
      const g = Math.min(1, gains[(pos - gDelay) & mask]);
      const rd = (pos - D) & mask;
      for (let c = 0; c < out.length; c++) {
        let y = audio[c < 2 ? c : 1][rd] * g;
        if (y > ceil) y = ceil; else if (y < -ceil) y = -ceil;
        out[c][i] = y;
      }
      meter[i] = g;
      pos = (pos + 1) & mask;
      age++;
    }
    if (tail - head > 0 && head > 1e15) { head = 0; tail = 0; }
    if (!Number.isFinite(r + sum + ig)) {
      // Reset to unity gain; the audio buffer only holds finite samples, so it can stay.
      r = 1; ig = gainTarget; gains.fill(1); rHist.fill(1); sum = box; head = 0; tail = 0;
    }
    this.pos = pos; this.age = age; this.r = r; this.sum = sum; this.dqHead = head; this.dqTail = tail; this.inGain = ig;
    return this.alive;
  }
}

registerProcessor('fx-compressor', CompressorProcessor);
registerProcessor('fx-limiter', LimiterProcessor);
