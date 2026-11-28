import { SR, midiToHz, rng } from '../../lib/audio.mjs';
import { bowString } from '../strings-bowed/engine.mjs';
import { makeBody } from '../strings-bowed/body.mjs';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// cfg: beta, relief(f) (force factor per pitch), ear(midi) (cents), vMin, vMax, pressure, attack, muS, muD, v0, hfLoss,
//      t60, t60Release, bowNoise, torsion*, body, highpassHz, gain, tail
export function makeErhu(cfg) {
  const body = makeBody(cfg.body);

  // notes: [{ midi|null, dur, vel, velEnd?, slur?, slide?, from?, vib? }]
  //   slide: portamento time in seconds from the previous pitch (or from `from` semitones below
  //          the first note), the finger glides along the string, typical for the erhu.
  //   vib:   { cents, rate, delay } pressing vibrato of this note, cents 0 = none.
  function renderPhrase({ notes, seed = 1, tail = cfg.tail }) {
    const r = rng(seed * 7919 + 29);
    const total = notes.reduce((s, nt) => s + nt.dur, 0);
    const n = Math.round((total + tail) * SR);
    const f0 = new Float64Array(n), vb = new Float64Array(n), k = new Float64Array(n);
    const v0s = new Float64Array(n).fill(cfg.v0 * cfg.vMax);
    const damp = new Float64Array(n);
    const midiArr = new Float64Array(n), vibArr = new Float64Array(n), dyn = new Float64Array(n);

    const starts = [];
    let acc = 0;
    for (const nt of notes) { starts.push(Math.round(acc * SR)); acc += nt.dur; }
    const endPlay = Math.round(total * SR);
    const played = notes.filter((nt) => nt.midi != null).map((nt) => nt.midi);
    const lowest = played.length ? Math.min(...played) : 62;

    let last = null;
    const rates = new Float64Array(n);
    for (let j = 0; j < notes.length; j++) {
      const nt = notes[j];
      const s0 = starts[j], s1 = j + 1 < notes.length ? starts[j + 1] : endPlay, len = s1 - s0;
      const to = nt.midi ?? last ?? lowest;
      const from = last == null ? to - (nt.from ?? 0) : last;
      const glideSec = nt.slide ?? (nt.slur ? 0.05 : 0.014);
      const glide = Math.max(1, Math.round(glideSec * SR));
      const a = nt.vel ?? 0.7, b = nt.velEnd ?? a;
      const vib = nt.vib || { cents: 0, rate: 6, delay: 0.3 };
      const depth = vib.cents * (0.85 + 0.3 * r());
      for (let i = 0; i < len; i++) {
        // a slide accelerates into the target and settles softly, like a sliding finger
        const u = i / glide;
        const g = u >= 1 ? 1 : 1 - (1 - smooth(u)) ** 1.6;
        midiArr[s0 + i] = from + (to - from) * g;
        dyn[s0 + i] = nt.midi == null ? 0 : a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * i / len));
        const t = i / SR;
        const fadeIn = smooth((t - vib.delay - (nt.slide ?? 0)) / 0.3);
        const fadeOut = smooth((len - i) / (0.06 * SR));
        vibArr[s0 + i] = nt.midi == null || nt.dur < 0.3 ? 0 : depth * fadeIn * fadeOut;
        rates[s0 + i] = vib.rate;
      }
      last = to;
    }
    for (let i = endPlay; i < n; i++) { midiArr[i] = last ?? lowest; rates[i] = 6; }

    const aDyn = Math.exp(-1 / (0.025 * SR));
    let ds = notes[0]?.midi != null ? (notes[0].vel ?? 0.7) : 0;
    for (let i = 0; i < n; i++) { ds = (1 - aDyn) * dyn[i] + aDyn * ds; dyn[i] = ds; }

    // Pressing vibrato (rou xian): without a fingerboard the finger changes the string tension by
    // pressing harder and softer, so the swing is wider than on the violin.
    const wp = [r() * 6.28, r() * 6.28];
    const bp = [r() * 6.28, r() * 6.28, r() * 6.28];
    const bf = [0.85 + 0.35 * r(), 2.1 + 0.6 * r(), 4.2 + 0.8 * r()];
    const bowMod = cfg.bowMod ?? 0.16;
    const velExp = cfg.velExp ?? 1.55;
    const velHfLoss = cfg.velHfLoss ?? 0.40;
    const catchTime = cfg.catchTime ?? 0.012;
    const catchRatio = cfg.catchRatio ?? 0.30;
    const rosinAir = cfg.rosinAir ?? 0.012;
    const rosinCatch = cfg.rosinCatch ?? 0.028;
    const swellArr = new Float64Array(n);
    const catchEnv = new Float64Array(n);
    const vibSin = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (2 * Math.PI * rates[i] * (1 + 0.04 * Math.sin(0.8 * t + wp[0]))) / SR;
      const vs = Math.sin(ph);
      vibSin[i] = vs;
      const dep = vibArr[i] * (1 + 0.12 * Math.sin(1.3 * t + wp[1]));
      const vib = dep * vs;
      const drift = 0.8 * Math.sin(0.37 * t + wp[1]);
      f0[i] = midiToHz(midiArr[i] + (vib + drift + cfg.ear(midiArr[i])) / 100);
    }

    // bow strokes: slurred notes share a stroke, the direction alternates
    const strokes = [];
    let cur = null;
    for (let j = 0; j < notes.length; j++) {
      const nt = notes[j];
      if (nt.midi == null) { cur = null; continue; }
      if (!cur || !nt.slur) { cur = { s0: starts[j], s1: 0, j0: j, short: nt.dur < 0.35 }; strokes.push(cur); }
      cur.s1 = j + 1 < notes.length ? starts[j + 1] : endPlay;
    }
    let dir = 1;
    for (let si = 0; si < strokes.length; si++) {
      const st = strokes[si], next = strokes[si + 1], prev = strokes[si - 1];
      const joinedBefore = prev && prev.s1 === st.s0;
      const joinedAfter = next && next.s0 === st.s1;
      const fStart = midiToHz(notes[st.j0].midi);
      const strokeLen = (st.s1 - st.s0) / SR;
      const base = st.short ? 0.03 : joinedBefore ? 0.045 : Math.min(cfg.attack, Math.max(0.05, strokeLen * 0.45));
      const attack = Math.round(Math.max(base, (st.short ? 5 : 10) / fStart) * SR);
      const catchS = Math.max(1, Math.round(Math.min(catchTime, (attack / SR) * 0.35) * SR));
      const release = Math.round((joinedAfter ? 0.03 : 0.05) * SR);
      const lift = joinedAfter ? 0 : Math.round(0.03 * SR);
      for (let i = st.s0; i < st.s1 + lift && i < n; i++) {
        const tin = i - st.s0, tout = st.s1 - i;
        const tSec = tin / SR;
        // Two-stage bow onset: fast initial hair catch into Helmholtz motion, then expressive swell.
        const envCatch = smooth(tin / catchS);
        const envSwell = catchRatio + (1 - catchRatio) * smooth(tin / attack);
        const envIn = envCatch * envSwell;
        const envOut = joinedAfter ? smooth(tout / release) * 0.85 + 0.15 * smooth(tout / (release * 0.4)) : 1;
        const d = dyn[Math.min(i, n - 1)];
        const baseSpeed = cfg.vMin + (cfg.vMax - cfg.vMin) * d ** velExp;
        const modRamp = smooth(tSec / 0.14);
        const armWave = 0.55 * Math.sin(2 * Math.PI * bf[0] * tSec + bp[0])
          + 0.30 * Math.sin(2 * Math.PI * bf[1] * tSec + bp[1])
          + 0.15 * Math.sin(2 * Math.PI * bf[2] * tSec + bp[2]);
        const vibAmp = vibArr[i] > 0 ? 0.05 * vibSin[i] : 0;
        const modFactor = 1 + modRamp * (bowMod * armWave + vibAmp);
        const instSpeed = Math.max(cfg.vMin * 0.5, baseSpeed * envIn * envOut * modFactor);
        vb[i] = dir * instSpeed;
        swellArr[i] = envSwell * modFactor;
        catchEnv[i] = Math.exp(-tSec / 0.022) * (1 - Math.exp(-tSec / 0.002));
        v0s[i] = cfg.v0 * Math.max(cfg.vMin * 0.8, instSpeed);
        const press = cfg.pressure * cfg.relief(fStart) * (1 + (st.short ? 0.4 : 0.18) * (1 - smooth(tin / (attack * 1.5))));
        const fIn = smooth(tin / Math.max(1, Math.round(catchS * 1.15)));
        const fOut = joinedAfter ? 1 : smooth((st.s1 + lift - i) / lift);
        k[i] = (press * Math.max(cfg.vMin * 0.6, instSpeed) / cfg.beta) * fIn * fOut;
      }
      dir = -dir;
    }

    for (let i = endPlay; i < n; i++) damp[i] = smooth((i - endPlay) / (0.12 * SR));
    const loss = (f, i) => {
      const g = 10 ** (-3 / (cfg.t60 * f));
      const gd = damp[i] > 0 ? 10 ** ((-3 / (cfg.t60Release * f)) * damp[i]) : 1;
      const dEff = Math.min(1.15, dyn[i] * Math.max(0.3, swellArr[i]));
      const aB = Math.min(0.88, Math.max(0.08, cfg.hfLoss + velHfLoss * (0.78 - dEff)));
      return { g, a: aB, gN: 0.9995 * gd, aN: 0.02 };
    };
    const force = bowString({ f0, vb, k, v0s }, {
      beta: cfg.beta, noise: cfg.bowNoise, rnd: r, loss,
      muS: cfg.muS, muD: cfg.muD,
      torsion: cfg.torsion, torsionSpeed: cfg.torsionSpeed, torsionLoss: cfg.torsionLoss,
    });

    // Subtle bow-hair rosin air & initial catch transient injected into bridge force before body
    if (rosinAir > 0 || rosinCatch > 0) {
      let hp = 0, lp = 0, prevN = 0;
      const aHp = Math.exp((-2 * Math.PI * 1500) / SR);
      const aLp = Math.exp((-2 * Math.PI * 6800) / SR);
      for (let i = 0; i < n; i++) {
        const av = Math.abs(vb[i]);
        if (av <= 1e-6 && catchEnv[i] <= 1e-5) continue;
        const wn = (r() - 0.5) * 2;
        hp = aHp * (hp + wn - prevN);
        prevN = wn;
        lp = (1 - aLp) * hp + aLp * lp;
        const d = dyn[i];
        const env = rosinAir * av * (0.15 + 0.95 * d * d) + rosinCatch * catchEnv[i] * (cfg.vMin + (cfg.vMax - cfg.vMin) * d) * (0.3 + 0.7 * d);
        force[i] += lp * env;
      }
    }

    const y = body(force);

    // Dynamic velocity-to-brightness filter tracking instantaneous bow energy
    const lpMax = cfg.velLpMax ?? cfg.body.lowpassHz ?? 6500;
    const lpMin = cfg.velLpMin ?? Math.max(900, lpMax * 0.25);
    let vLp = 0;
    for (let i = 0; i < n; i++) {
      const dEff = Math.min(1, Math.max(0, dyn[i] * (0.55 + 0.45 * swellArr[i])));
      const fc = lpMin * (lpMax / lpMin) ** dEff;
      const a = Math.exp((-2 * Math.PI * fc) / SR);
      vLp = (1 - a) * y[i] + a * vLp;
      y[i] = vLp;
    }

    // the small resonator radiates little below its first membrane mode
    const w = (2 * Math.PI * cfg.highpassHz) / SR, al = Math.sin(w) / (2 * 0.707), cw = Math.cos(w);
    const a0 = 1 + al;
    const b0 = (1 + cw) / 2 / a0, b1 = -(1 + cw) / a0, a1 = (-2 * cw) / a0, a2 = (1 - al) / a0;
    for (let s = 0; s < 2; s++) {
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < n; i++) {
        const x = y[i];
        const v = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = v;
        y[i] = v;
      }
    }

    // Subtle early-reflection room warmth (4 damped taps, ~10-29ms)
    const roomMix = cfg.roomMix ?? 0.14;
    if (roomMix > 0) {
      const d1 = Math.round(0.0107 * SR), d2 = Math.round(0.0171 * SR);
      const d3 = Math.round(0.0229 * SR), d4 = Math.round(0.0297 * SR);
      const dry = Float64Array.from(y);
      const aRoom = Math.exp((-2 * Math.PI * 3800) / SR);
      let rLp = 0;
      for (let i = 0; i < n; i++) {
        let er = 0;
        if (i >= d1) er += 0.48 * dry[i - d1];
        if (i >= d2) er -= 0.36 * dry[i - d2];
        if (i >= d3) er += 0.28 * dry[i - d3];
        if (i >= d4) er -= 0.22 * dry[i - d4];
        rLp = (1 - aRoom) * er + aRoom * rLp;
        y[i] = dry[i] + roomMix * rLp;
      }
    }

    for (let i = 0; i < n; i++) y[i] *= cfg.gain;
    const fade = Math.round(0.03 * SR);
    for (let i = 0; i < fade; i++) y[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    y[0] = 0;
    y[n - 1] = 0;
    return y;
  }

  return { renderPhrase };
}
