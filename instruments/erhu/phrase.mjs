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
    let ds = 0;
    for (let i = 0; i < n; i++) { ds = (1 - aDyn) * dyn[i] + aDyn * ds; dyn[i] = ds; }

    // Pressing vibrato (rou xian): without a fingerboard the finger changes the string tension by
    // pressing harder and softer, so the swing is wider than on the violin.
    const wp = [r() * 6.28, r() * 6.28];
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (2 * Math.PI * rates[i] * (1 + 0.04 * Math.sin(0.8 * t + wp[0]))) / SR;
      const dep = vibArr[i] * (1 + 0.12 * Math.sin(1.3 * t + wp[1]));
      const vib = dep * Math.sin(ph);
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
      const base = st.short ? 0.03 : joinedBefore ? 0.045 : cfg.attack;
      const attack = Math.round(Math.max(base, (st.short ? 5 : 12) / fStart) * SR);
      const release = Math.round((joinedAfter ? 0.03 : 0.05) * SR);
      const lift = joinedAfter ? 0 : Math.round(0.03 * SR);
      for (let i = st.s0; i < st.s1 + lift && i < n; i++) {
        const tin = i - st.s0, tout = st.s1 - i;
        const envIn = smooth(tin / attack);
        const envOut = joinedAfter ? smooth(tout / release) * 0.85 + 0.15 * smooth(tout / (release * 0.4)) : 1;
        const d = dyn[Math.min(i, n - 1)];
        const speed = cfg.vMin + (cfg.vMax - cfg.vMin) * d ** 1.4;
        vb[i] = dir * speed * envIn * envOut;
        v0s[i] = cfg.v0 * speed;
        const press = cfg.pressure * cfg.relief(fStart) * (1 + (st.short ? 0.5 : 0.3) * (1 - smooth(tin / (attack * 2))));
        const fIn = smooth(tin / Math.max(1, Math.round(attack * (joinedBefore ? 0.2 : 0.3))));
        const fOut = joinedAfter ? 1 : smooth((st.s1 + lift - i) / lift);
        k[i] = (press * speed / cfg.beta) * fIn * fOut;
      }
      dir = -dir;
    }

    for (let i = endPlay; i < n; i++) damp[i] = smooth((i - endPlay) / (0.12 * SR));
    const loss = (f, i) => {
      const g = 10 ** (-3 / (cfg.t60 * f));
      const gd = damp[i] > 0 ? 10 ** ((-3 / (cfg.t60Release * f)) * damp[i]) : 1;
      return { g, a: cfg.hfLoss, gN: 0.9995 * gd, aN: 0.02 };
    };
    const force = bowString({ f0, vb, k, v0s }, {
      beta: cfg.beta, noise: cfg.bowNoise, rnd: r, loss,
      muS: cfg.muS, muD: cfg.muD,
      torsion: cfg.torsion, torsionSpeed: cfg.torsionSpeed, torsionLoss: cfg.torsionLoss,
    });

    const y = body(force);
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
    for (let i = 0; i < n; i++) y[i] *= cfg.gain;
    const fade = Math.round(0.03 * SR);
    for (let i = 0; i < fade; i++) y[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    y[n - 1] = 0;
    return y;
  }

  return { renderPhrase };
}
