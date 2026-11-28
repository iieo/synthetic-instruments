// Tempo-synced processors. Every one reads the musical clock from the k-rate params
// bps, beatHi and beatLo: beat(t) = beatHi + beatLo + t * bps (quarter notes).
//
// 'fx-modsrc'  Mono control output in cents for BiquadFilterNode.detune: LFO (free in Hz or synced
//              to a note value, phase-locked to the song) plus an envelope follower of input 0.
// 'fx-gate'    Stereo volume gate with 12 tempo-synced patterns (Gross-Beat-like).
// 'fx-pump'    Stereo sidechain-style ducking, phase-locked to the beat.

const K = 'k-rate';
const CLOCK = [
  { name: 'bps', defaultValue: 2, minValue: 0.01, maxValue: 20, automationRate: K },
  { name: 'beatHi', defaultValue: 0, minValue: -1e8, maxValue: 1e8, automationRate: K },
  { name: 'beatLo', defaultValue: 0, minValue: -2, maxValue: 2, automationRate: K },
];
const TAU = Math.PI * 2;
const coef = (ms) => (ms <= 0 ? 0 : Math.exp(-1000 / (ms * sampleRate)));
const frac = (x) => x - Math.floor(x);
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0
const beatAt = (p) => p.beatHi[0] + p.beatLo[0] + (currentFrame / sampleRate) * p.bps[0];

function hash(n) {
  let x = (n | 0) * 2654435761;
  x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13;
  return ((x >>> 0) / 4294967295) * 2 - 1;
}

// Bipolar LFO shapes, phase 0..1: sine, triangle, saw up, saw down, square, random step.
function lfoShape(shape, ph, cycle) {
  switch (shape) {
    case 1: return ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph;
    case 2: return 2 * ph - 1;
    case 3: return 1 - 2 * ph;
    case 4: return ph < 0.5 ? 1 : -1;
    case 5: return hash(cycle);
    default: return Math.sin(TAU * ph);
  }
}

class ModSourceProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      ...CLOCK,
      { name: 'rate', defaultValue: 1, minValue: 0.001, maxValue: 100, automationRate: K },
      { name: 'sync', defaultValue: 0, minValue: 0, maxValue: 64, automationRate: K }, // beats per cycle, 0 = free
      { name: 'shape', defaultValue: 0, minValue: 0, maxValue: 5, automationRate: K },
      { name: 'lfoDepth', defaultValue: 0, minValue: 0, maxValue: 10, automationRate: K }, // octaves
      { name: 'envDepth', defaultValue: 0, minValue: -10, maxValue: 10, automationRate: K }, // octaves
      { name: 'envAttack', defaultValue: 5, minValue: 0.1, maxValue: 2000, automationRate: K },
      { name: 'envRelease', defaultValue: 150, minValue: 1, maxValue: 5000, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    this.phase = 0;
    this.cycle = 0;
    this.env = 0;
    this.out = 0;
  }

  process(inputs, outputs, p) {
    const out = outputs[0][0], input = inputs[0];
    const n = out.length;
    const shape = Math.round(p.shape[0]), lfoD = p.lfoDepth[0] * 1200, envD = p.envDepth[0] * 1200;
    const sync = p.sync[0];
    const aA = coef(p.envAttack[0]), aR = coef(p.envRelease[0]);
    const sm = coef(shape >= 4 ? 2 : 0.5);
    const bps = p.bps[0], b0 = beatAt(p);
    const inc = p.rate[0] / sampleRate;
    const nc = input.length;
    let ph = this.phase, cycle = this.cycle, env = this.env, y = this.out;
    for (let i = 0; i < n; i++) {
      if (sync > 0) {
        const pos = (b0 + (i / sampleRate) * bps) / sync;
        cycle = Math.floor(pos);
        ph = pos - cycle;
      } else {
        ph += inc;
        if (ph >= 1) { ph -= Math.floor(ph); cycle++; }
      }
      let lvl = 0;
      for (let c = 0; c < nc; c++) { const a = Math.abs(fin(input[c][i])); if (a > lvl) lvl = a; }
      env = lvl > env ? aA * env + (1 - aA) * lvl : aR * env + (1 - aR) * lvl;
      // Envelope in dB, -48..0 dBFS mapped to 0..1.
      const e = env > 0.003981 ? Math.min(1, 1 + Math.log10(env) * 20 / 48) : 0;
      const target = (lfoD ? lfoD * lfoShape(shape, ph, cycle) : 0) + envD * e;
      y = sm * y + (1 - sm) * target;
      out[i] = y;
    }
    if (!Number.isFinite(ph + cycle + env + y)) { ph = 0; cycle = 0; env = 0; y = 0; }
    this.phase = ph; this.cycle = cycle; this.env = env; this.out = y;
    return this.alive;
  }
}

// Gate patterns over one cycle (phase p 0..1). Names refer to a cycle of one bar.
const SYNCOPE = [1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0];
function gateLevel(pattern, p) {
  const u = p * 16;
  switch (pattern) {
    case 0: return (u % 2) < 1 ? 1 : 0; // eighth gate
    case 1: return frac(u) < 0.5 ? 1 : 0; // sixteenth gate
    case 2: return (u % 4) < 2 ? 1 : 0; // quarter gate
    case 3: return p < 0.5 ? 1 : 0; // half bar
    case 4: return SYNCOPE[Math.floor(u) & 15]; // tresillo syncopation
    case 5: return frac(p * 12) < 0.5 ? 1 : 0; // eighth triplets
    case 6: return u < 12 ? 1 : (frac(p * 32) < 0.5 ? 1 : 0); // trap stutter on the last beat
    case 7: return (u % 4) >= 2 ? 1 : 0; // offbeat
    case 8: return p; // fade in
    case 9: return 1 - p; // fade out
    case 10: return frac(p * 4); // rising ramp per quarter
    case 11: return 0.5 + 0.5 * Math.cos(TAU * p * 8); // tremolo in eighths
    default: return 1;
  }
}

class GateProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      ...CLOCK,
      { name: 'pattern', defaultValue: 0, minValue: 0, maxValue: 11, automationRate: K },
      { name: 'length', defaultValue: 4, minValue: 0.25, maxValue: 64, automationRate: K }, // beats per cycle
      { name: 'smooth', defaultValue: 3, minValue: 0, maxValue: 200, automationRate: K }, // ms
      { name: 'depth', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    this.g = 1;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length;
    const pattern = Math.round(p.pattern[0]), len = p.length[0], depth = p.depth[0];
    const sm = coef(Math.max(0.5, p.smooth[0]));
    const bps = p.bps[0], b0 = beatAt(p);
    const nc = input.length;
    let g = this.g;
    for (let i = 0; i < n; i++) {
      const ph = frac((b0 + (i / sampleRate) * bps) / len);
      const target = 1 - depth * (1 - gateLevel(pattern, ph));
      g = sm * g + (1 - sm) * target;
      for (let c = 0; c < out.length; c++) out[c][i] = nc ? fin(input[c < nc ? c : 0][i]) * g : 0;
    }
    this.g = Number.isFinite(g) ? g : 1;
    return this.alive;
  }
}

// Recovery curves, q 0..1 -> how far the gain has come back.
function recover(shape, q) {
  switch (shape) {
    case 1: { const r = 1 - q; return 1 - r * r * r; } // exponential-like: fast, then slow
    case 2: return 0.5 - 0.5 * Math.cos(Math.PI * q); // soft S
    case 3: return q * q * q; // hard: stays down, then snaps back
    default: return q;
  }
}

class PumpProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      ...CLOCK,
      { name: 'rate', defaultValue: 1, minValue: 0.125, maxValue: 16, automationRate: K }, // beats per duck
      { name: 'depth', defaultValue: 12, minValue: 0, maxValue: 60, automationRate: K }, // dB
      { name: 'shape', defaultValue: 1, minValue: 0, maxValue: 3, automationRate: K },
      { name: 'attack', defaultValue: 2, minValue: 0, maxValue: 200, automationRate: K }, // ms
      { name: 'release', defaultValue: 0.6, minValue: 0.02, maxValue: 1, automationRate: K }, // share of the period
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    this.g = 1;
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length;
    const rate = p.rate[0], depth = p.depth[0], shape = Math.round(p.shape[0]);
    const bps = p.bps[0], b0 = beatAt(p);
    const period = rate / bps;
    const att = Math.min(p.attack[0] * 0.001, period * 0.5);
    const rel = Math.max(1e-3, p.release[0] * period - att);
    const sm = coef(0.7);
    const nc = input.length;
    let g = this.g;
    for (let i = 0; i < n; i++) {
      const t = frac((b0 + (i / sampleRate) * bps) / rate) * period;
      let env;
      if (t < att) env = t / att;
      else { const q = (t - att) / rel; env = q >= 1 ? 0 : 1 - recover(shape, q); }
      const target = Math.exp(-depth * env * 0.11512925464970229);
      g = sm * g + (1 - sm) * target;
      for (let c = 0; c < out.length; c++) out[c][i] = nc ? fin(input[c < nc ? c : 0][i]) * g : 0;
    }
    this.g = Number.isFinite(g) ? g : 1;
    return this.alive;
  }
}

registerProcessor('fx-modsrc', ModSourceProcessor);
registerProcessor('fx-gate', GateProcessor);
registerProcessor('fx-pump', PumpProcessor);
