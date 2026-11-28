import { SR, rng } from '../lib/audio.mjs';

export const meta = {
  name: 'Cabasa & Guiro',
  voices: ['shake', 'twist', 'accent', 'guiroLong', 'guiroShort', 'afuche'],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashSeed(seed, tag) {
  let h = (Math.floor(seed) ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < tag.length; i++) {
    h = Math.imul(h ^ tag.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h || 1;
}

function makeBiquad(type, freq, q) {
  const f = clamp(freq, 20, SR * 0.45);
  const w0 = (2 * Math.PI * f) / SR;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.1, q));
  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  if (type === 'lp') {
    b0 = (1 - cos) * 0.5;
    b1 = 1 - cos;
    b2 = (1 - cos) * 0.5;
  } else if (type === 'hp') {
    b0 = (1 + cos) * 0.5;
    b1 = -(1 + cos);
    b2 = (1 + cos) * 0.5;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
  };
}

function stepBiquad(st, x) {
  const y = st.b0 * x + st.b1 * st.x1 + st.b2 * st.x2 - st.a1 * st.y1 - st.a2 * st.y2;
  st.x2 = st.x1;
  st.x1 = x;
  st.y2 = st.y1;
  st.y1 = y;
  return y;
}

function softCeiling(x, thresh) {
  const ax = Math.abs(x);
  if (ax <= thresh) return x;
  const over = ax - thresh;
  const head = 0.9 - thresh;
  return Math.sign(x) * (thresh + head * Math.tanh(over / head));
}

function addEarlyReflections(buf, wet) {
  const n = buf.length;
  const taps = [
    [Math.round(0.0059 * SR), 0.34],
    [Math.round(0.0123 * SR), 0.24],
    [Math.round(0.0197 * SR), 0.16],
    [Math.round(0.0289 * SR), 0.1],
  ];
  const ref = new Float64Array(n);
  const lp = makeBiquad('lp', 6800, 0.7);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let t = 0; t < taps.length; t++) {
      const idx = i - taps[t][0];
      if (idx >= 0) s += buf[idx] * taps[t][1];
    }
    ref[i] = stepBiquad(lp, s);
  }
  for (let i = 0; i < n; i++) buf[i] += ref[i] * wet;
}

// Micro-grain steel bead chain excitation over a corrugated stainless cylinder
function renderCabasa({ lenSec, envFn, density, vel, rand, gain }) {
  const n = Math.ceil(lenSec * SR);
  const exc = new Float64Array(n);
  const out = new Float64Array(n);

  // Sparse-to-dense micro-bead impulse train
  const numBeads = Math.round(lenSec * density * (0.75 + 0.5 * vel));
  for (let b = 0; b < numBeads; b++) {
    const tNorm = rand();
    const env = envFn(tNorm);
    if (env <= 0.01) continue;
    const pos = Math.floor(tNorm * (n - 32));
    const amp = env * (0.35 + 0.95 * rand() ** 1.4);
    const sign = rand() < 0.5 ? 1 : -1;
    // Tiny damped 3-sample steel click grain
    exc[pos] += sign * amp;
    exc[pos + 1] -= sign * amp * 0.55;
    exc[pos + 2] += sign * amp * 0.22;
  }

  // Continuous fine steel-bead scrape friction bed
  for (let i = 0; i < n; i++) {
    const env = envFn(i / n);
    exc[i] += (rand() * 2 - 1) * env * 0.22;
  }

  // Corrugated steel cylinder + wooden handle resonant filter bank
  const res = [
    [makeBiquad('bp', 680 + rand() * 80, 4.5), 0.18],
    [makeBiquad('bp', 2850 + rand() * 180, 5.2), 0.42],
    [makeBiquad('bp', 4700 + rand() * 260, 4.6), 0.65],
    [makeBiquad('bp', 6900 + rand() * 340, 3.8), 0.78],
    [makeBiquad('bp', 9600 + rand() * 450, 3.2), 0.62],
  ];

  const lpCutoff = clamp(2400 + 12500 * vel ** 1.3, 2400, 15800);
  const lp = makeBiquad('lp', lpCutoff, 0.7);
  const hp = makeBiquad('hp', 280, 0.7);
  const velAmp = 0.04 + 0.96 * vel ** 1.2;

  for (let i = 0; i < n; i++) {
    const x = exc[i];
    let s = 0;
    for (let r = 0; r < res.length; r++) {
      s += stepBiquad(res[r][0], x) * res[r][1];
    }
    out[i] = stepBiquad(hp, stepBiquad(lp, s)) * velAmp * gain;
  }
  return out;
}

// Notched hollow wooden gourd scraped by a wooden stick
function renderGuiro({ lenSec, startRate, endRate, vel, rand, gain }) {
  const n = Math.ceil(lenSec * SR);
  const exc = new Float64Array(n);
  const out = new Float64Array(n);

  // Notch impulse train with smooth hand-scrape speed curve
  let t = 0.004;
  const activeLen = lenSec - 0.045;
  while (t < activeLen) {
    const u = clamp(t / activeLen, 0, 1);
    const rate = startRate + (endRate - startRate) * (u * u * (3 - 2 * u));
    const env = Math.sin(Math.PI * clamp(u * 0.96 + 0.02, 0, 1)) ** 0.55;
    const pos = Math.round(t * SR);
    if (pos + 24 < n) {
      const amp = env * (0.72 + 0.52 * rand());
      // Crisp wooden notch tap (short bipolar impulse + wood splinter micro-tail)
      for (let j = 0; j < 18; j++) {
        const w = Math.exp(-j / 4.2) * Math.cos(j * 0.95);
        exc[pos + j] += amp * w * (0.85 + 0.3 * (rand() * 2 - 1));
      }
    }
    const step = (1 / rate) * (0.86 + 0.28 * rand());
    t += step;
  }

  // Subtle stick-on-gourd dry scraping friction
  for (let i = 0; i < Math.round(activeLen * SR); i++) {
    const u = i / (activeLen * SR);
    const env = Math.sin(Math.PI * u) ** 0.7;
    exc[i] += (rand() * 2 - 1) * env * 0.09;
  }

  // Hollow gourd cavity formants + dry wood body resonances
  const res = [
    [makeBiquad('bp', 440 + rand() * 30, 6.5), 0.45],
    [makeBiquad('bp', 860 + rand() * 55, 7.2), 0.72],
    [makeBiquad('bp', 1480 + rand() * 90, 6.0), 0.85],
    [makeBiquad('bp', 2380 + rand() * 120, 5.2), 0.74],
    [makeBiquad('bp', 3650 + rand() * 180, 4.4), 0.48],
  ];

  const lpCutoff = clamp(1800 + 11200 * vel ** 1.35, 1800, 14800);
  const lp = makeBiquad('lp', lpCutoff, 0.72);
  const hp = makeBiquad('hp', 160, 0.7);
  const velAmp = 0.04 + 0.96 * vel ** 1.3;

  for (let i = 0; i < n; i++) {
    const x = exc[i];
    let s = 0;
    for (let r = 0; r < res.length; r++) {
      s += stepBiquad(res[r][0], x) * res[r][1];
    }
    out[i] = stepBiquad(hp, stepBiquad(lp, s)) * velAmp * gain;
  }
  return out;
}

export function render({ voice = 'shake', velocity = 0.8, seed = 1 } = {}) {
  const vName = meta.voices.includes(voice) ? voice : 'shake';
  const vel = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.02, 1.0);
  const rand = rng(hashSeed(seed, `cabasa-${vName}`));
  let out;

  if (vName === 'shake') {
    out = renderCabasa({
      lenSec: 0.42,
      density: 1150,
      vel,
      rand,
      gain: 3.4,
      envFn: (u) => {
        if (u > 0.88) return 0;
        const a = Math.sin(Math.PI * clamp(u / 0.88, 0, 1)) ** 1.2;
        const pulse = 0.68 + 0.32 * Math.sin(u * Math.PI * 3.1);
        return a * pulse;
      },
    });
  } else if (vName === 'twist') {
    out = renderCabasa({
      lenSec: 0.56,
      density: 1450,
      vel,
      rand,
      gain: 3.0,
      envFn: (u) => {
        if (u > 0.92) return 0;
        const rise = clamp(u / 0.14, 0, 1);
        const fall = clamp((0.92 - u) / 0.34, 0, 1);
        return rise ** 0.7 * fall ** 1.15 * (0.82 + 0.18 * Math.sin(u * 26));
      },
    });
  } else if (vName === 'accent') {
    out = renderCabasa({
      lenSec: 0.24,
      density: 1850,
      vel,
      rand,
      gain: 3.8,
      envFn: (u) => {
        if (u > 0.82) return 0;
        const rise = clamp(u / 0.06, 0, 1);
        return rise * Math.exp(-u * 5.2);
      },
    });
  } else if (vName === 'afuche') {
    // Classic 2-stroke afuche: light preparatory pull + accented forward twist
    out = renderCabasa({
      lenSec: 0.48,
      density: 1400,
      vel,
      rand,
      gain: 3.4,
      envFn: (u) => {
        const s1 = u < 0.3 ? Math.sin((Math.PI * u) / 0.3) * 0.48 : 0;
        const s2 = u >= 0.26 && u < 0.9 ? Math.sin((Math.PI * (u - 0.26)) / 0.64) ** 0.9 : 0;
        return Math.max(s1, s2);
      },
    });
  } else if (vName === 'guiroLong') {
    out = renderGuiro({
      lenSec: 0.6,
      startRate: 56 + 10 * vel,
      endRate: 112 + 18 * vel,
      vel,
      rand,
      gain: 5.2,
    });
  } else {
    // guiroShort
    out = renderGuiro({
      lenSec: 0.24,
      startRate: 88 + 14 * vel,
      endRate: 148 + 20 * vel,
      vel,
      rand,
      gain: 5.5,
    });
  }

  addEarlyReflections(out, 0.14);

  const n = out.length;
  const fadeOut = Math.min(n, Math.round(0.024 * SR));
  for (let i = 0; i < n; i++) {
    let s = softCeiling(out[i], 0.78);
    if (i < 10) s *= i / 10;
    if (i >= n - fadeOut) {
      const u = (n - 1 - i) / fadeOut;
      s *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    out[i] = s;
  }
  if (n > 0) out[0] = 0;
  return out;
}
