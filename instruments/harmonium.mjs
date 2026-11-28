import { SR, rng, midiToHz } from '../lib/audio.mjs';
import { clamp, noteSeed, SVF, decimate } from './synth/dsp.mjs';
import { biquad } from './drums/dsp.mjs';
import { noiseBurst } from './harpsichord/board.mjs';

export const meta = {
  name: 'Harmonium', range: [36, 96], presets: ['diapason', 'oboe', 'bourdon', 'celeste', 'full'], tremolo: ['off', 'on'],
};

export const RANGE = { velocity: [0.01, 1], duration: [0.02, 30] };

const OS = 4;
const FS = SR * OS;

// One rank of free reeds. `e` is how far the tip has to swing before it clears the slot (in units of
// the full swing), `back` how much the slot opens on the return side, `cell` the voicing of the
// reed cell as [low-pass Hz, formant Hz, formant Q, formant gain, high-pass Hz].
const RANKS = {
  bourdon16: { shift: -12, cents: 0, e: 0.3, back: 0.6, cell: [1600, 420, 1.5, 0.6, 30], gain: 1.1 },
  diapason8: { shift: 0, cents: 0, e: 0.38, back: 0.45, cell: [3200, 950, 1.8, 0.7, 60], gain: 1 },
  celeste8: { shift: 0, cents: 6, e: 0.38, back: 0.45, cell: [3000, 1000, 1.8, 0.7, 60], gain: 0.85 },
  oboe8: { shift: 0, cents: 0, e: 0.68, back: 0.12, cell: [6500, 1900, 3, 1.6, 260], gain: 0.8 },
  clairon4: { shift: 12, cents: 0, e: 0.5, back: 0.3, cell: [5200, 2400, 2, 0.6, 120], gain: 0.7 },
};

// Registers drawn per preset, and an overall level in dB so the presets match.
const PRESETS = {
  diapason: { ranks: ['diapason8'], level: 13.9 },
  oboe: { ranks: ['oboe8'], level: 11.5 },
  bourdon: { ranks: ['bourdon16', 'diapason8'], level: 8.8 },
  celeste: { ranks: ['diapason8', 'celeste8'], level: 8.6 },
  full: { ranks: ['bourdon16', 'diapason8', 'oboe8', 'clairon4'], level: 5.2 },
};

const OUT_GAIN = 0.044;
// Rounding of the slot edges: the flow does not switch on abruptly when the tip clears the slot.
const EDGE = 0.07;

function num(name, v, def, [lo, hi]) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`harmonium: ${name} must be a finite number, got ${String(v)}`);
  return clamp(v, lo, hi);
}

function onOff(name, v, def) {
  if (v === undefined || v === null) return def;
  if (v === true || v === 'on') return true;
  if (v === false || v === 'off') return false;
  throw new Error(`harmonium: ${name} must be 'on' or 'off', got ${String(v)}`);
}

const soft = (y) => 0.5 * (y + Math.sqrt(y * y + EDGE * EDGE));

/**
 * One key. `velocity` is the wind pressure the player keeps up with the treadles (expression),
 * `duration` how long the key is held, `tremolo` switches the tremulant.
 */
export function render({
  midi = 60, velocity = 0.8, duration = 1, preset = 'diapason', tremolo = 'off', seed = 1,
} = {}) {
  if (preset == null) preset = 'diapason';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`harmonium: unknown preset ${String(preset)}, use one of ${meta.presets.join(', ')}`);
  midi = Math.round(num('midi', midi, 60, meta.range));
  const vel = num('velocity', velocity, 0.8, RANGE.velocity);
  const dur = num('duration', duration, 1, RANGE.duration);
  num('seed', seed, 1, [-Infinity, Infinity]);
  const trem = onOff('tremolo', tremolo, false);
  const rand = rng(noteSeed(seed, [midi], `harmonium-${preset}`));

  const p0 = 0.12 + 0.88 * vel ** 1.25;
  const tauOn = 0.008 + 0.012 * (1 - vel), tauOff = 0.025 + 0.02 * (130 / midiToHz(midi)) ** 0.4;
  const nOut = Math.round((dur + 7 * tauOff + 0.02) * SR);
  const n = nOut * OS;
  const gate = Math.round(dur * FS);

  // Wind in the reservoir: steady pressure with organic treadle/bellows drift, optional tremulant.
  const pump = 0.85 + 0.45 * rand(), pumpPh = 2 * Math.PI * rand();
  const pump2 = 2.1 + 0.8 * rand(), pumpPh2 = 2 * Math.PI * rand();
  const press = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / FS;
    const valve = i < gate ? 1 - Math.exp(-t / tauOn) : (1 - Math.exp(-gate / FS / tauOn)) * Math.exp(-(i - gate) / FS / tauOff);
    const drift = 1 + 0.045 * Math.sin(2 * Math.PI * pump * t + pumpPh) + 0.02 * Math.sin(2 * Math.PI * pump2 * t + pumpPh2);
    let p = p0 * valve * drift;
    if (trem) p *= 1 + 0.12 * Math.sin(2 * Math.PI * 5.6 * t);
    press[i] = p;
  }

  const sum = new Float64Array(n);
  for (const name of P.ranks) {
    const R = RANKS[name];
    const f = midiToHz(midi + R.shift) * 2 ** (R.cents / 1200);
    const dphi = f / FS;
    // Slight sympathetic/detuned twin (~4–7 cents) for organic wooden-reed-box beating.
    const twinCents = 4.5 + 3.2 * rand();
    const dphi2 = (f * 2 ** (twinCents / 1200)) / FS;
    // A self-excited reed grows like a van der Pol oscillator: logistic in the squared amplitude.
    const sigma = 8 * Math.sqrt(f) * (0.6 + 0.4 * p0), a0 = 0.02;
    const k0 = 1 / (a0 * a0) - 1;
    const [lpHz, fmHz, fmQ, fmG, hpHz] = R.cell;
    const lp = new SVF(FS), fm = new SVF(FS), hp = new SVF(FS);
    lp.set(lpHz * (0.16 + 0.96 * vel ** 1.5), 0.65); fm.set(fmHz, fmQ); hp.set(hpHz, 0.6);
    const effFmG = fmG * (0.35 + 0.9 * vel);
    let phi = rand(), phi2 = rand(), prev = 0;
    // Bass reeds are wider and longer, their slots pass more air per swing.
    const g = R.gain * (261.6 / f) ** 0.85;
    for (let i = 0; i < n; i++) {
      const p = press[i];
      const grow = 1 / Math.sqrt(1 + k0 * Math.exp(-2 * sigma * i / FS));
      const pRatio = Math.max(p, 0) / p0;
      const A = (0.72 + 0.78 * p) * Math.sqrt(pRatio) * grow;
      // Free reeds flatten slightly under higher bellows pressure; subtle pitch breathing.
      const pMod = 1 - 0.0022 * (p - p0);
      const x = A * (Math.sin(2 * Math.PI * phi) + 0.26 * Math.sin(2 * Math.PI * phi2));
      phi += dphi * pMod; if (phi >= 1) phi -= 1;
      phi2 += dphi2 * pMod; if (phi2 >= 1) phi2 -= 1;
      const area = 0.02 + soft(x - R.e) + R.back * soft(-x - R.e);
      const U = area * Math.sqrt(Math.max(p, 0));
      // Radiated pressure follows the change of volume flow through the slot, plus subtle reed-slot air.
      let v = (U - prev) * (FS / (2 * Math.PI * 440)) + 0.015 * Math.sqrt(Math.max(p, 0)) * (2 * rand() - 1);
      prev = U;
      hp.tick(v); v = hp.hp;
      fm.tick(v);
      v += effFmG * fm.bp;
      sum[i] += g * lp.tick(v);
    }
  }

  let y = decimate(sum, OS);
  // The cabinet: a little warmth from the case around 200 Hz, the felt-lined swell box opens with velocity.
  y = biquad(y, 'peak', 210, 1.2, 2.5);
  y = biquad(y, 'lp', 420 + 7000 * vel ** 1.7, 0.7);
  y = biquad(y, 'hp', 30, 0.7);
  noiseBurst(y, 1, Math.round(0.01 * SR), 0.004 * p0, 80, 1200, rand);
  if (gate / OS < nOut) noiseBurst(y, Math.round(gate / OS), Math.round(0.012 * SR), 0.003, 80, 1000, rand);

  // Subtle room early reflections for warm wooden-case depth.
  const d1 = Math.round(0.012 * SR), d2 = Math.round(0.021 * SR), d3 = Math.round(0.032 * SR);
  const dry = Float64Array.from(y);
  let rLp = 0;
  for (let i = 0; i < y.length; i++) {
    const refl = (i >= d1 ? 0.14 * dry[i - d1] : 0) + (i >= d2 ? 0.09 * dry[i - d2] : 0) + (i >= d3 ? 0.06 * dry[i - d3] : 0);
    rLp += 0.28 * (refl - rLp);
    y[i] = dry[i] + rLp;
  }

  const out = new Float64Array(nOut);
  const gain = OUT_GAIN * (0.62 + 0.38 * vel ** 0.5) * 10 ** (P.level / 20);
  for (let i = 0; i < nOut && i < y.length; i++) {
    const s = y[i] * gain;
    out[i] = Math.abs(s) > 0.85 ? Math.sign(s) * (0.85 + 0.08 * Math.tanh((Math.abs(s) - 0.85) / 0.08)) : s;
  }
  const fade = Math.round(0.01 * SR);
  for (let i = 0; i < fade; i++) out[nOut - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
  out[0] = 0;
  return out;
}
