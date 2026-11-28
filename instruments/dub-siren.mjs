import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { clamp, polyblep, SVF, OnePole, decimate, dcBlock, fadeIn, fadeOut, ceilPeak, noteSeed } from './synth/dsp.mjs';

const OS = 4;

export const LFOS = ['square', 'triangle', 'saw', 'saw-down'];

// wave: 'square' (timer chip, 50 % duty) or 'triangle' (integrator); lfo: shape on the pitch;
// rate in Hz; depth in semitones above the root; slew: RC smoothing of the control voltage in s;
// feedback and mix of the tape echo; tone: low-pass after the oscillator.
const PRESETS = {
  classic: { wave: 'square', lfo: 'triangle', rate: 2.6, depth: 7, slew: 0.004, feedback: 0.55, mix: 0.5, tone: 3800, gain: 0.32 },
  alarm: { wave: 'square', lfo: 'square', rate: 2.2, depth: 5, slew: 0.008, feedback: 0.5, mix: 0.45, tone: 3200, gain: 0.32 },
  whoop: { wave: 'triangle', lfo: 'saw', rate: 0.9, depth: 12, slew: 0.01, feedback: 0.62, mix: 0.5, tone: 4500, gain: 0.5 },
  laser: { wave: 'square', lfo: 'saw-down', rate: 7, depth: 24, slew: 0.002, feedback: 0.68, mix: 0.55, tone: 5000, gain: 0.3 },
  trill: { wave: 'triangle', lfo: 'square', rate: 11, depth: 2, slew: 0.006, feedback: 0.45, mix: 0.4, tone: 4000, gain: 0.5 },
};

export const meta = { name: 'Dub-Sirene', range: [36, 96], presets: Object.keys(PRESETS), lfo: LFOS };

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`dub-siren: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

// Unipolar LFO in [0, 1]; every shape starts at the root.
function lfoValue(shape, p) {
  if (shape === 'square') return p < 0.5 ? 0 : 1;
  if (shape === 'triangle') return p < 0.5 ? 2 * p : 2 - 2 * p;
  if (shape === 'saw') return p;
  return p === 0 ? 0 : 1 - p;
}

function hermite(buf, mask, pos) {
  const i = Math.floor(pos), f = pos - i;
  const xm1 = buf[(i - 1) & mask], x0 = buf[i & mask], x1 = buf[(i + 1) & mask], x2 = buf[(i + 2) & mask];
  const c1 = 0.5 * (x1 - xm1), c2 = xm1 - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1);
  return ((c3 * f + c2) * f + c1) * f + x0;
}

/**
 * A siren box into a tape echo. `midi` is the root, the LFO (`lfo`, `rate` Hz, `depth` semitones)
 * sweeps the pitch above it. The echo time is a dotted eighth at `bpm`; `feedback` (0..0.95) sets
 * how long it repeats, the tail stops after at most 8 s. Returns [left, right]: the record head
 * feeds back from the first playback head (left), a second head at 1.5 times the delay goes right.
 */
export function render({
  midi = 69, velocity = 0.8, duration = 1, seed = 1, preset = 'classic', bpm = 75, lfo, rate, depth, feedback,
} = {}) {
  if (preset == null) preset = 'classic';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`dub-siren: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  midi = num('midi', midi, 69, ...meta.range);
  const vel = num('velocity', velocity, 0.8, 0, 1);
  const dur = num('duration', duration, 1, 0.02, 30);
  num('seed', seed, 1, -Infinity, Infinity);
  const tempo = num('bpm', bpm, 75, 50, 200);
  const shape = lfo == null ? P.lfo : lfo;
  if (!LFOS.includes(shape)) throw new Error(`dub-siren: unknown lfo ${lfo}, use one of ${LFOS.join(', ')}`);
  const lRate = num('rate', rate, P.rate, 0.05, 30);
  const lDepth = num('depth', depth, P.depth, 0, 36);
  const fb = num('feedback', feedback, P.feedback, 0, 0.95);

  const rand = rng(noteSeed(seed, [midi], `dub-siren-${preset}`));
  const delay = clamp(0.75 * 60 / tempo, 0.08, 1.2);
  // Repeats until the loop gain has taken them 40 dB down, with some allowance for the saturation.
  const repeats = fb > 0.01 ? Math.log(0.01) / Math.log(fb * 0.97) : 0;
  const tail = Math.min(8, repeats * delay + 1.5 * delay + 0.1);
  const n = Math.round((dur + 0.03 + tail) * SR), gate = Math.round(dur * SR);

  // Siren box: LFO -> RC slew -> exponential VCO (4x oversampled) -> tone low-pass, keyed by a
  // short envelope.
  const oscEnd = gate + Math.round(0.03 * SR), FS = OS * SR;
  const osc = new Float64Array(oscEnd * OS);
  const slew = 1 - Math.exp(-1 / (P.slew * FS));
  const f0 = midiToHz(midi), leak = 1 - 2 * Math.PI * 4 / FS;
  let lp = 0, cv = 0, ph = rand(), tri = 0;
  for (let i = 0; i < osc.length; i++) {
    lp += lRate / FS; if (lp >= 1) lp -= 1;
    cv += slew * (lDepth * lfoValue(shape, lp) - cv);
    const dt = Math.min(0.45, f0 * 2 ** (cv / 12) / FS);
    ph += dt; if (ph >= 1) ph -= 1;
    let t2 = ph + 0.5; if (t2 >= 1) t2 -= 1;
    const sq = (ph < 0.5 ? 1 : -1) + polyblep(ph, dt) - polyblep(t2, dt);
    // Leaky integration of the band-limited square gives the triangle.
    if (P.wave === 'triangle') { tri = tri * leak + 4 * dt * sq; osc[i] = tri; } else osc[i] = sq;
  }
  const down = decimate(osc, OS), dry = new Float64Array(n);
  const tone = new SVF(); tone.set(P.tone * (0.32 + 0.8 * vel), 0.6);
  const atk = 1 - Math.exp(-1 / (0.003 * SR)), relK = 1 - Math.exp(-1 / (0.012 * SR));
  let env = 0;
  for (let i = 0; i < down.length; i++) {
    env += ((i < gate ? 1 : 0) - env) * (i < gate ? atk : relK);
    dry[i] = tone.tick(down[i]) * env;
  }
  dcBlock(dry, 20);

  // Tape echo. One record head, two playback heads. In the loop: wow and flutter on the tape speed,
  // head-gap and tape losses (low-pass), a coupling high-pass and tape saturation.
  const size = 1 << Math.ceil(Math.log2(1.6 * delay * SR + 64)), mask = size - 1, tape = new Float64Array(size);
  const loss = new OnePole(3200), loss2 = new OnePole(5200), hp = new OnePole(110), lossB = new OnePole(3200);
  const wowR = 0.55 + 0.2 * rand(), flR = 6.5 + rand(), wowP = rand(), flP = rand();
  const L = new Float64Array(n), R = new Float64Array(n);
  const drive = 0.9 + 0.8 * vel, g = P.gain * 1.15 * (0.05 + 0.95 * vel ** 1.3);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // Delay offsets sized so the speed (and pitch) wanders by about 0.3 % with wow, 0.06 % with flutter.
    const wob = 0.0008 * Math.sin(2 * Math.PI * (wowR * t + wowP)) + 0.000014 * Math.sin(2 * Math.PI * (flR * t + flP));
    const dA = (delay + wob) * SR, dB = (1.5 * delay + wob) * SR;
    const headA = hermite(tape, mask, i - dA), headB = hermite(tape, mask, i - dB);
    const back = hp.hp(loss2.lp(loss.lp(headA)));
    tape[i & mask] = Math.tanh(drive * (dry[i] + fb * back)) / drive;
    L[i] = g * (dry[i] + P.mix * 1.4 * back);
    R[i] = g * (dry[i] + P.mix * 1.4 * lossB.lp(headB));
  }
  dcBlock(L, 10); dcBlock(R, 10);
  fadeIn([L, R], 0.001);
  fadeOut([L, R], Math.min(0.3, tail));
  ceilPeak([L, R], -1);
  return [L, R];
}
