import { SR, midiToHz } from '../../lib/audio.mjs';
import { noteSeed } from '../synth/dsp.mjs';
import { fadeEdges, OnePole, Wander } from '../winds/dsp.mjs';
import { RS, breath, wander, edgeTone, vesselTone } from './jet.mjs';

// Bilinear lookup in a measured tuning table { lo, vel: [...], cents: [[per midi] per velocity] }.
export function tableCents(T, midi, v) {
  if (!T) return 0;
  const len = T.cents[0].length;
  const x = Math.min(len - 1, Math.max(0, midi - T.lo)), i = Math.min(len - 2, Math.floor(x)), fx = len > 1 ? x - i : 0;
  const at = (row) => (len > 1 ? row[i] * (1 - fx) + row[i + 1] * fx : row[0]);
  const vs = T.vel;
  if (v <= vs[0]) return at(T.cents[0]);
  for (let k = 1; k < vs.length; k++) {
    if (v <= vs[k]) { const a = (v - vs[k - 1]) / (vs[k] - vs[k - 1]); return at(T.cents[k - 1]) * (1 - a) + at(T.cents[k]) * a; }
  }
  return at(T.cents[vs.length - 1]);
}

/**
 * One note of an air-jet instrument. P holds the preset (engine and articulation parameters),
 * note the per-note values: midi, v (0..1), duration, seed, vibrato depth, tongued, mode, stopped,
 * cents (tuning correction), bend (seconds -> semitones, or null), yuri (pitch vibrato depth in
 * semitones), gain and engine (the parameters handed to edgeTone or vesselTone).
 */
export function jetNote(name, P, note) {
  const { midi, v, duration, seed, mode = 1, stopped = false, cents = 0, bend = null, gain } = note;
  const tongued = note.tongued;
  const f = midiToHz(midi) * 2 ** (cents / 1200);
  const release = P.release, ring = P.ring;
  const n = Math.round((duration + release + ring) * RS);
  const env = breath(n, tongued ? P.attack : P.attack * 1.8, duration, release);
  const s = noteSeed(seed, [midi], name);
  const wP = wander(s + 3, 1.2);
  const vibDepth = note.vibrato;
  const vibRate = P.vibRate + 0.3 * ((s % 1000) / 1000 - 0.5);
  const yuri = note.yuri || 0;
  const holdN = duration * RS;
  const P0 = P.p0 + P.p1 * v;

  const pressure = new Float64Array(n), chiff = new Float64Array(n), puff = new Float64Array(n);
  const pitchWander = P.pitchWander || 0;
  const wPitch = pitchWander ? wander(s + 19, 0.8) : null;
  const ratio = bend || yuri || pitchWander ? new Float64Array(n) : null;
  const puffN = Math.round(P.puffT * RS);
  const kick = tongued ? P.kick : P.kick * 0.25;
  const chiffAmt = tongued ? P.chiff : P.chiff * 0.3;
  for (let i = 0; i < n; i++) {
    const t = i / RS;
    const vibEnv = vibDepth > 0 && i < holdN ? Math.min(1, Math.max(0, (t - P.vibDelay) / P.vibRise)) : 0;
    const vib = vibEnv * vibDepth * Math.sin(2 * Math.PI * vibRate * t);
    pressure[i] = env[i] * P0 * (1 + P.wander * wP.tick() + P.vibP * vib + kick * Math.exp(-t / P.kickT));
    chiff[i] = 1 + chiffAmt * Math.exp(-t / P.chiffT);
    puff[i] = i < puffN ? (tongued ? P.puff : 0.1 * P.puff) * Math.sin(Math.PI * i / puffN) : 0;
    if (ratio) {
      const yv = yuri && i < holdN ? yuri * Math.min(1, Math.max(0, (t - 0.3) / 0.5)) * Math.sin(2 * Math.PI * P.yuriRate * t) : 0;
      const pw = wPitch ? pitchWander * wPitch.tick() : 0;
      ratio[i] = 2 ** (((bend ? bend(t) : 0) + yv) / 12) * (1 + pw);
    }
  }
  const engine = P.vessel ? vesselTone : edgeTone;
  const y = engine({ ...note.engine, f, fH: f, mode, stopped, pressure, chiff, puff, ratio, P0, seed: s });
  const dynLp = note.dynLp ? new OnePole(note.dynLp[0]) : null;
  const breathMod = P.breathMod || 0;
  const vibAmp = P.vibAmp || 0;
  if (dynLp || breathMod || vibAmp) {
    const wB = new Wander(s + 41, 1.4);
    const bRate = 1.6 + 0.7 * ((s % 997) / 997);
    const bPhase = 2 * Math.PI * ((s % 751) / 751);
    const bloomTc = Math.max(0.04, P.attack * 2.5);
    const bloomA = 1 - Math.exp(-1 / (bloomTc * SR));
    let bloom = 0;
    for (let i = 0; i < y.length; i++) {
      const t = i / SR;
      const sounding = t < duration;
      bloom += ((sounding ? 1 : 0.55) - bloom) * bloomA;
      const wb = wB.tick();
      const bEnv = Math.min(1, t / 0.18);
      const br = breathMod ? breathMod * bEnv * (Math.sin(2 * Math.PI * bRate * t + bPhase) + 0.45 * wb) : 0;
      const vEnv = vibAmp && vibDepth > 0 && sounding ? Math.min(1, Math.max(0, (t - P.vibDelay) / P.vibRise)) : 0;
      const va = vEnv ? vibAmp * vEnv * vibDepth * Math.sin(2 * Math.PI * vibRate * t) : 0;
      let o = y[i];
      if (dynLp) {
        if ((i & 15) === 0) {
          const [loFc, hiFc] = note.dynLp;
          const fc = Math.max(250, (loFc + (hiFc - loFc) * v ** 1.5) * (0.68 + 0.32 * bloom) * (1 + 0.18 * br + 0.08 * wb + 0.35 * va));
          dynLp.set(fc);
        }
        o = dynLp.tick(o);
      }
      y[i] = o * (1 + br + va);
    }
  }
  for (let i = 0; i < y.length; i++) y[i] *= gain;
  if (P.roomWet) {
    const erD1 = Math.round(0.011 * SR), erD2 = Math.round(0.019 * SR), erD3 = Math.round(0.031 * SR);
    const erLp = new OnePole(P.roomDamp || 2000);
    const dry = Float64Array.from(y);
    for (let i = 0; i < y.length; i++) {
      const r1 = i >= erD1 ? dry[i - erD1] : 0;
      const r2 = i >= erD2 ? dry[i - erD2] : 0;
      const r3 = i >= erD3 ? dry[i - erD3] : 0;
      y[i] = dry[i] + P.roomWet * erLp.tick(0.55 * r1 - 0.42 * r2 + 0.32 * r3);
    }
  }
  return fadeEdges(y, 1, 20);
}
