import { SR, rng } from '../lib/audio.mjs';
import { clamp, SVF, decimate, dcBlock, fadeIn, fadeOut, ceilPeak, noteSeed } from './synth/dsp.mjs';
import { adlerStep, detector } from './theremin/heterodyne.mjs';
import { gongModes, palmeStrings } from './ondes/speakers.mjs';

const OS = 4, FS = SR * OS;
const W69 = 2 * Math.PI * 440, LN2_12 = Math.LN2 / 12;

// Timbre switches after the beat oscillator: drive and asymmetry of the tube stage, then fixed
// filters. drive: grid swing; asym: 0 symmetric (odd harmonics, hollow), towards 1 a single-ended
// triode (all harmonics). bands: [Hz, Q, gain] resonances; lp: final low-pass.
const TIMBRES = {
  onde: { drive: 0.6, asym: 0.35, lp: 4000, bands: [], gain: 1 },
  creux: { drive: 3.2, asym: 0, lp: 3200, bands: [], gain: 0.55 },
  gambe: { drive: 4.5, asym: 0.8, lp: 6500, bands: [[1800, 1.5, 0.5]], gain: 0.5 },
  nasillard: { drive: 4, asym: 0.6, lp: 5000, bands: [[1250, 5, 1.2], [2700, 6, 0.8]], gain: 0.45, thin: 300 },
};

// One preset per loudspeaker. timbre and vibrato are the player's defaults for that speaker.
const PRESETS = {
  principal: { timbre: 'gambe', vibrato: 0.18, gain: 0.6 },
  metallique: { timbre: 'onde', vibrato: 0.12, gain: 0.6 },
  palme: { timbre: 'creux', vibrato: 0.15, gain: 0.45 },
};

export const meta = { name: 'Ondes Martenot', range: [24, 96], presets: Object.keys(PRESETS), timbre: Object.keys(TIMBRES) };

function num(name, v, def, lo, hi) {
  if (v === undefined || v === null) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`ondes: ${name} must be a finite number, got ${v}`);
  return clamp(v, lo, hi);
}

// Triode-like transfer, zero at zero: the positive grid swing saturates harder than the negative.
function tube(x, d, a) {
  const pos = Math.tanh(d * (1 + a) * x) / (1 + a), neg = Math.tanh(d * (1 - 0.5 * a) * x) / (1 - 0.5 * a);
  return (x > 0 ? pos : neg) / Math.tanh(d);
}

/**
 * One note on the ring or the keyboard. `glissando` starts the ring that many semitones away and
 * slides it to `midi` in `glide` seconds; `vibrato` is the finger's depth in semitones; `timbre`
 * picks the waveform switch ('onde', 'creux', 'gambe', 'nasillard'). The preset picks the
 * loudspeaker. Velocity is the pressure on the touche. Mono.
 */
export function render({
  midi = 60, velocity = 0.8, duration = 1, seed = 1, preset = 'principal', timbre, vibrato, glissando = 0, glide = 0.15,
} = {}) {
  if (preset == null) preset = 'principal';
  const P = typeof preset === 'string' && Object.hasOwn(PRESETS, preset) ? PRESETS[preset] : null;
  if (!P) throw new Error(`ondes: unknown preset ${preset}, use one of ${meta.presets.join(', ')}`);
  const tName = timbre == null ? P.timbre : timbre;
  const T = typeof tName === 'string' && Object.hasOwn(TIMBRES, tName) ? TIMBRES[tName] : null;
  if (!T) throw new Error(`ondes: unknown timbre ${timbre}, use one of ${meta.timbre.join(', ')}`);
  midi = num('midi', midi, 60, ...meta.range);
  const vel = num('velocity', velocity, 0.8, 0, 1);
  const dur = num('duration', duration, 1, 0.02, 30);
  num('seed', seed, 1, -Infinity, Infinity);
  const vib = num('vibrato', vibrato, P.vibrato, 0, 1);
  const gl = num('glissando', glissando, 0, -36, 36);
  const glt = num('glide', glide, 0.15, 0.01, 3);

  const rand = rng(noteSeed(seed, [midi], `ondes-${preset}-${tName}`));
  const rel = 0.09;
  const tail = preset === 'principal' ? 0.02 : preset === 'metallique' ? 0.8 : 2.4;
  const nOsc = Math.round((dur + rel + 0.005) * FS);
  const x = new Float64Array(nOsc);

  // Touche: harder pressure opens faster and further. A slow swell continues while it is held.
  const tauA = 0.13 - 0.11 * vel, level = 0.05 + 0.95 * vel ** 1.3;
  const tubeDrive = T.drive * (0.35 + 0.8 * vel);
  const kAtk = 1 - Math.exp(-1 / (tauA * FS)), kRel = 1 - Math.exp(-1 / (rel / 4 * FS));
  const vibRate = 5.3 + 0.8 * rand(), vibPh0 = rand();
  const start = midi + gl, ka = 1 - Math.exp(-1 / (glt / 3 * FS));
  let semis = start, phi = 2 * Math.PI * rand(), env = 0, wander = 0;
  const wanderK = 1 - Math.exp(-1 / (0.4 * FS));
  for (let i = 0; i < nOsc; i++) {
    const t = i / FS;
    semis += ka * (midi - semis);
    // The finger rocks the ring: vibrato fades in after the note settles, plus a slow wander.
    const vIn = clamp((t - 0.25) / 0.45, 0, 1);
    if ((i & 63) === 0) wander += 64 * wanderK * ((rand() - 0.5) * 0.06 - wander);
    const s = semis + vib * vIn * Math.sin(2 * Math.PI * (vibRate * t + vibPh0)) + wander * vIn;
    // Two radio-frequency tube oscillators; the audio tone is their beat, almost a pure sine.
    phi = adlerStep(phi, W69 * Math.exp(LN2_12 * (s - 69)), 0.05, 1 / FS);
    if (phi > 2 * Math.PI) phi -= 2 * Math.PI;
    const r = 0.22, beat = (detector(phi, r) - (1 + 0.25 * r * r)) / r;

    const target = t < dur ? level * (1 + 0.06 * clamp((t - 0.3) / 1.5, 0, 1)) : 0;
    env += (target - env) * (t < dur ? kAtk : kRel);
    x[i] = tube(beat, tubeDrive, T.asym) * env;
  }
  const y = decimate(x, OS);

  const filters = [];
  if (T.thin) { const h = new SVF(); h.set(T.thin, 0.6); filters.push((v) => { h.tick(v); return h.hp; }); }
  const lp = new SVF(); lp.set(T.lp * (0.28 + 0.82 * vel), 0.7);
  const bands = T.bands.map(([f, q, g]) => { const b = new SVF(); b.set(f, q); return { b, g: g / q }; });
  for (let i = 0; i < y.length; i++) {
    let v = y[i];
    for (const f of filters) v = f(v);
    let o = lp.tick(v);
    for (const { b, g } of bands) { b.tick(v); o += g * b.bp; }
    y[i] = o * T.gain;
  }

  const out = new Float64Array(y.length + Math.round(tail * SR));
  out.set(y);
  if (preset === 'principal') {
    // Moving-coil cone in a closed cabinet: bass roll-off, a box resonance and the cone break-up.
    const hp = new SVF(), box = new SVF(), cone = new SVF(), top = new SVF();
    hp.set(75, 0.8); box.set(140, 2); cone.set(2400, 2.5); top.set(6000, 0.7);
    for (let i = 0; i < out.length; i++) {
      hp.tick(out[i]); const v = hp.hp;
      box.tick(v); cone.tick(v);
      out[i] = top.tick(v + 0.25 * box.bp + 0.2 * cone.bp);
    }
  } else if (preset === 'metallique') gongModes(out);
  else palmeStrings(out);

  for (let i = 0; i < out.length; i++) out[i] *= P.gain * 0.68;
  dcBlock(out, 10);
  fadeIn([out], 0.001);
  fadeOut([out], Math.min(0.3, tail));
  ceilPeak([out], -1);
  return out;
}
