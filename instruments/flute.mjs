import { SR, midiToHz, rng } from '../lib/audio.mjs';
import { DelayLine, OnePole, onePolePhaseDelay, DcBlock, dcBlockPhaseDelay, Wander, Resonator, breathEnvelope, fadeEdges } from './winds/dsp.mjs';

export const meta = { name: 'flute', range: [60, 96] };

// The jet's own phase lag (and its low-pass) pulls the regime flat of the bore resonance.
// Offsets measured on this model and compensated by shortening the bore.
function tuningOffsetCents(midi, mode, v) {
  if (mode === 3) return 1.3 + 0.13 * (midi - 86);
  if (mode === 2) return -8.7 - 0.9 * v + 0.11 * (midi - 76);
  return -14.1 - 0.4 * v - Math.max(0, midi - 65) * (0.55 + 0.3 * v);
}

export function render({ midi = 72, velocity = 0.8, duration = 1, seed = 1, vibrato = true, articulation = 'tongue' } = {}) {
  midi = Math.max(meta.range[0], Math.min(meta.range[1], midi));
  duration = Math.max(0.01, duration);
  const f = midiToHz(midi);
  const v = Math.max(0.05, Math.min(1, velocity));
  // Fingered tube length: first octave on the fundamental, second octave overblown on the
  // second mode of the same tube, third octave on the third mode.
  const mode = midi >= 86 ? 3 : midi >= 74 ? 2 : 1;

  // Bore round trip (open at both ends, so the two inverting reflections cancel), with losses.
  const hiReg = Math.max(0, Math.min(1, (midi - 68) / 8));
  const boreLp = new OnePole(4000 + 40 * (midi - 60));
  const boreGain = 0.92;
  const dcIn = new DcBlock(40);
  const w = 2 * Math.PI * f / SR;
  const stretch = 2 ** (tuningOffsetCents(midi, mode, v) / 1200);
  const D = mode * SR / f * stretch - onePolePhaseDelay(boreLp.p, w) - dcBlockPhaseDelay(dcIn.r, w);
  const bore = new DelayLine(Math.ceil(D * 1.03) + 64);

  // Jet travel time from lip to labium as a fraction of the period. The player sets the lip
  // distance so that the wanted mode is favoured; harder blowing makes the jet faster.
  const tau0 = (mode === 3 ? 0.45 : 0.55) * SR / f;
  const jet = new DelayLine(Math.ceil(tau0 * 1.35) + 64);
  // Jet receptivity falls off at high frequency (the shear-layer waves are damped).
  const jetLp = new OnePole(3 * f), jetLp2 = new OnePole(3 * f);

  const release = 0.08, ring = 0.08;
  const n = Math.round((duration + release + ring) * SR);
  const tongued = articulation !== 'legato';
  // Keep jet pressure ramp fast enough to establish clean oscillation immediately,
  // then shape the natural breath swell & tone bloom on the radiated output.
  const env = breathEnvelope(n, tongued ? 0.025 : 0.045, duration, release);
  const P0 = 0.5 + 0.5 * v;
  const jetGain = 0.4, jetSlope = 1.5, jetBias = 0.8, noiseAmt = 0.04;

  const r = rng(seed * 104729 + midi);
  const turb = new Resonator(1500 + 2 * f, 0.6);
  const breathRes = new Resonator(2400, 0.6);
  const breathAmt = 0.013 - 0.004 * hiReg;
  const wanderP = new Wander(seed * 17 + 3, 1.3), wanderT = new Wander(seed * 17 + 4, 0.7);
  const vibOn = vibrato !== false && vibrato !== 0;
  const vibDepth = typeof vibrato === 'number' ? vibrato : 1;
  const vibRate = 5.0 + 0.5 * r();
  const vibDelay = 0.14, vibRise = 0.28;
  // Mid/high concert flute is pure and warm (mostly H1 + gentle H2, steep rolloff above H2).
  // Low register retains richer H2/H3 woody presence.
  const outFcBase = hiReg > 0.01
    ? (1 - hiReg) * (2100 + 500 * v) + hiReg * (1.22 * f + 150 * v)
    : 2100 + 500 * v;
  const outDc = new DcBlock(30);
  const outLp = new OnePole(outFcBase), outLp2 = new OnePole(outFcBase), outLp3 = new OnePole(outFcBase * 1.25);
  const puffN = Math.round(0.005 * SR);
  const holdN = duration * SR;
  const bloomSec = tongued ? 0.28 : 0.36;

  const y = new Float64Array(n);
  let prevOut = 0, qPrev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const vibEnv = vibOn && i < holdN ? Math.min(1, Math.max(0, (t - vibDelay) / vibRise)) : 0;
    const vib = vibEnv * vibDepth * Math.sin(2 * Math.PI * vibRate * t);
    const wP = wanderP.tick();
    const wT = wanderT.tick();
    // Breath pressure: stay comfortably in the stable oscillating regime.
    const P = env[i] * P0 * (1 + 0.025 * wP + (0.075 - 0.035 * hiReg) * vib + (tongued ? 0.15 * Math.exp(-t / 0.03) : 0));
    const U = Math.sqrt(Math.max(P, 1e-6));
    // Coupled bore + jet pitch vibrato (~4-8 cents, slightly wider in high register like real flute).
    const pitchMod = 1 + (0.0024 + 0.0022 * hiReg) * vib + 0.0005 * wT;
    const tau = (tau0 / pitchMod) * Math.min(1.25, Math.sqrt(P0) / Math.max(U, 1e-3)) * (1 + 0.002 * wT);

    // Tongue release: subtle chiff turbulence and gentle pressure puff into the bore.
    const chiff = 1 + (tongued ? 1.6 : 0.6) * Math.exp(-t / 0.02);
    const puff = i < puffN ? (tongued ? 1.8 : 0.3) * U * Math.sin(Math.PI * i / puffN) : 0;

    const nz = r() * 2 - 1;
    const turbulence = turb.tick(nz) * P * chiff;

    const e = boreGain * boreLp.tick(bore.read(D / pitchMod));
    const eta = jetLp2.tick(jetLp.tick(jet.read(tau)));
    // Jet deflection at the labium splits the flow; the offset puts the jet slightly off-centre,
    // which is what produces the even harmonics.
    const q = U * Math.tanh(jetSlope * (eta + noiseAmt * turbulence) + jetBias);
    // Jet drive: the injected flow acts as a pressure source, partly proportional to dq/dt.
    const drive = -jetGain * (q + 0.3 * (q - qPrev) * SR / (2 * Math.PI * f));
    qPrev = q;
    const sb = dcIn.tick(e + drive + puff);
    bore.write(sb);
    jet.write(e);

    // Natural breath bloom & dynamic tone opening (earlyCentroid <= midCentroid).
    const bNorm = Math.min(1, t / bloomSec);
    const bloom = bNorm * bNorm * (3 - 2 * bNorm);
    const bloomGain = 0.24 + 0.76 * bloom;
    const ampVib = 1 + (0.22 - 0.14 * hiReg) * vib + 0.025 * wP;
    if ((i & 31) === 0) {
      // Tone opens smoothly during the bloom and shimmers subtly with vibrato.
      const fcNow = outFcBase * (0.52 + 0.48 * bloom) * (1 + 0.10 * vib);
      outLp.set(fcNow);
      outLp2.set(fcNow);
      outLp3.set(fcNow * 1.25);
    }

    // Radiated pressure ~ d/dt of the volume flow leaving the embouchure and the open end.
    const o = sb + 0.5 * jetGain * q;
    const toneSig = outDc.tick(outLp3.tick(outLp2.tick(outLp.tick(o - prevOut))));
    y[i] = (toneSig + breathAmt * breathRes.tick(nz) * P * chiff) * bloomGain * ampVib;
    prevOut = o;
  }
  // Low notes radiate less efficiently than the differentiated model suggests (partial compensation).
  // Players also shape loudness with lip opening, which the jet model leaves out.
  const g = (262 / f) ** 0.32 * (0.04 + 0.96 * v ** 1.4) * (0.88 + 0.32 * hiReg);
  for (let i = 0; i < n; i++) y[i] *= g;
  return fadeEdges(y, 1, 25);
}
