// Autotune: YIN pitch detection, pitch marks refined by cross-correlation, TD-PSOLA resynthesis
// with formant shift and up to three harmony voices. Fixed latency (processorOptions.latency).
// Pitch comes from the L+R sum; the corrected voice moves both channels with the same grains, the
// harmony voices are built from the sum and panned. Harmonies fade out in unvoiced parts.

const SCALES = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
  [0, 2, 3, 5, 7, 8, 11],
  [0, 2, 3, 5, 7, 9, 11],
  [0, 2, 4, 7, 9],
  [0, 3, 5, 7, 10],
  [0, 3, 5, 6, 7, 10],
  [0, 2, 3, 5, 7, 9, 10],
  [0, 2, 4, 5, 7, 9, 10],
  [],
];

const IN_SIZE = 16384, IM = IN_SIZE - 1;
const OUT_SIZE = 8192, OM = OUT_SIZE - 1;
const DEC_SIZE = 4096, DM = DEC_SIZE - 1;
const MK = 2048, MM = MK - 1;
const HOP = 256;
const YIN_W = 320;
const UNVOICED_SPACING = 256;
const VOICES = 4;
const WS_FLOOR = 0.25;
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0

const AP = [
  ['speed', 40, 0, 400], ['humanize', 0, 0, 100], ['gender', 0, -12, 12],
  ['harmonyLevel', 70, 0, 100], ['harmonyPan', 60, 0, 100], ['dry', 100, 0, 100],
];

function hermite(buf, ip, fr) {
  if (fr === 0) return buf[ip & IM];
  const xm1 = buf[(ip - 1) & IM], x0 = buf[ip & IM], x1 = buf[(ip + 1) & IM], x2 = buf[(ip + 2) & IM];
  const c1 = 0.5 * (x1 - xm1), c2 = xm1 - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1);
  return ((c3 * fr + c2) * fr + c1) * fr + x0;
}

class AutotuneProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return AP.map(([name, defaultValue, minValue, maxValue]) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' }));
  }

  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    const p = o.params || {};
    this.sr = sampleRate;
    this.L = Math.max(256, Math.round(o.latency || 0.025 * sampleRate));
    this.alive = true;

    this.key = p.key ?? 0;
    this.scale = p.scale ?? 1;
    this.notes = new Float32Array(12);
    for (let i = 0; i < 12; i++) this.notes[i] = p['n' + i] ?? 0;
    this.formant = p.formant ?? 1;
    this.minFreq = p.minFreq ?? 70;
    this.maxFreq = p.maxFreq ?? 1000;
    this.ref = p.ref ?? 440;
    this.h = new Float32Array([p.h1 ?? 0, p.h2 ?? 0, p.h3 ?? 0]);
    this.hLast = new Float32Array([2, 4, -3]);
    for (let v = 0; v < 3; v++) if (this.h[v]) this.hLast[v] = this.h[v];
    this.active = new Uint8Array(12);
    this.anyActive = false;
    this.updateActive();
    this.pending = [];

    this.in = new Float32Array(IN_SIZE); // (L + R) / 2, for detection and the harmony voices
    this.inL = new Float32Array(IN_SIZE);
    this.inR = new Float32Array(IN_SIZE);
    this.n = 0;

    // Anti-alias lowpass (biquad, 5 kHz) before decimating by 2 for YIN.
    const w0 = 2 * Math.PI * 5000 / this.sr, al = Math.sin(w0) / (2 * Math.SQRT1_2), cw = Math.cos(w0), a0 = 1 + al;
    this.lb0 = (1 - cw) / 2 / a0; this.lb1 = (1 - cw) / a0; this.lb2 = this.lb0;
    this.la1 = -2 * cw / a0; this.la2 = (1 - al) / a0;
    this.lz1 = 0; this.lz2 = 0;
    this.dec = new Float32Array(DEC_SIZE);
    this.decN = 0;
    this.yb = new Float32Array(2048);
    this.yd = new Float32Array(1024);
    this.voiced = false;
    this.period = 0;
    this.ph = new Float32Array(3);
    this.phN = 0;
    this.seg = new Float32Array(2048);

    this.mPos = new Float64Array(MK);
    this.mPer = new Float32Array(MK);
    this.mVoiced = new Uint8Array(MK);
    this.mCents = new Float32Array(MK);
    this.mHarm = new Float32Array(MK * 3);
    this.mTarget = new Float32Array(MK);
    this.mVs = new Float32Array(MK);
    this.mCount = 1;
    this.mPer[0] = UNVOICED_SPACING;

    this.cs = 0;
    this.hs = new Float32Array(3);
    this.vs = 0;
    this.hv = 0;
    this.target = -1;
    this.noteAvg = 0;
    this.prevVoiced = false;
    this.speed = 40; this.humanize = 0; this.gender = 0;

    this.ts = new Float64Array(VOICES);
    this.kLast = new Int32Array(VOICES);
    for (let v = 0; v < VOICES; v++) this.ts[v] = this.L;
    this.acc = new Float32Array(VOICES * OUT_SIZE);
    this.accR = new Float32Array(OUT_SIZE); // right channel of voice 0
    this.ws = new Float32Array(VOICES * OUT_SIZE);
    this.gl = new Float32Array(VOICES);
    this.gr = new Float32Array(VOICES);
    this.vOn = new Uint8Array(VOICES);
    this.gl[0] = this.gr[0] = (p.dry ?? 100) / 100;

    this.probeEvery = Math.round(this.sr / 30);
    this.probeCount = 0;
    this.pIn = 0; this.pOut = 0; this.pTarget = 0; this.pVoiced = 0;

    this.port.onmessage = (e) => {
      const d = e.data;
      if (!d) return;
      if (d.t === 'dispose') { this.alive = false; return; }
      if (d.t === 'set') {
        if (typeof d.id !== 'string' || !Number.isFinite(d.value)) return;
        if (!Number.isFinite(d.time)) d.time = 0;
        const q = this.pending;
        let i = q.length;
        while (i > 0 && q[i - 1].time > d.time) i--;
        q.splice(i, 0, d);
      }
    };
  }

  updateActive() {
    const base = SCALES[Math.max(0, Math.min(SCALES.length - 1, Math.round(this.scale)))] || SCALES[0];
    const k = ((Math.round(this.key) % 12) + 12) % 12;
    this.active.fill(0);
    for (const s of base) this.active[(s + k) % 12] = 1;
    let any = false;
    for (let i = 0; i < 12; i++) {
      const n = Math.round(this.notes[i]);
      if (n === 1) this.active[i] = 1;
      else if (n === 2) this.active[i] = 0;
      if (this.active[i]) any = true;
    }
    this.anyActive = any;
  }

  apply(id, v) {
    if (id === 'key') this.key = ((Math.round(v) % 12) + 12) % 12;
    else if (id === 'scale') this.scale = Math.max(0, Math.min(SCALES.length - 1, Math.round(v)));
    else if (id.length <= 3 && id[0] === 'n') { const i = +id.slice(1); if (i >= 0 && i < 12) this.notes[i] = v; }
    else if (id === 'formant') this.formant = Math.max(0, Math.min(100, v));
    else if (id === 'minFreq') this.minFreq = Math.max(20, Math.min(2000, v));
    else if (id === 'maxFreq') this.maxFreq = Math.max(50, Math.min(4000, v));
    else if (id === 'ref') this.ref = Math.max(100, Math.min(1000, v));
    else if (id === 'h1' || id === 'h2' || id === 'h3') {
      const i = id.charCodeAt(1) - 49;
      this.h[i] = Math.round(v);
      if (this.h[i]) this.hLast[i] = this.h[i];
      return;
    } else return;
    this.updateActive();
  }

  isActive(m) { return this.active[((m % 12) + 12) % 12] === 1; }

  nearestNote(x) {
    const m0 = Math.round(x);
    let best = m0, bd = 1e9;
    for (let k = 0; k <= 6; k++) {
      if (this.isActive(m0 - k) && Math.abs(x - (m0 - k)) < bd) { bd = Math.abs(x - (m0 - k)); best = m0 - k; }
      if (this.isActive(m0 + k) && Math.abs(x - (m0 + k)) < bd) { bd = Math.abs(x - (m0 + k)); best = m0 + k; }
    }
    return best;
  }

  stepNote(t, steps) {
    let m = t;
    const dir = steps > 0 ? 1 : -1;
    for (let s = 0; s < Math.abs(steps); s++) {
      let g = 0;
      do { m += dir; g++; } while (!this.isActive(m) && g < 12);
    }
    return m;
  }

  // YIN on the decimated signal (sr / 2).
  detect() {
    const dsr = this.sr / 2;
    const tauMin = Math.max(2, Math.floor(dsr / Math.max(this.maxFreq, this.minFreq + 1)));
    const tauMax = Math.min(1000, Math.ceil(dsr / this.minFreq) + 1);
    const W = YIN_W, len = W + tauMax;
    if (this.decN < len) return;
    const x = this.yb, d = this.yd, base = this.decN - len;
    for (let j = 0; j < len; j++) x[j] = this.dec[(base + j) & DM];
    let e = 0;
    for (let j = tauMax; j < len; j++) e += x[j] * x[j];
    const rms = Math.sqrt(e / W);
    let sum = 0;
    d[0] = 1;
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) { const df = x[j] - x[j + tau]; s += df * df; }
      sum += s;
      d[tau] = sum > 1e-12 ? s * tau / sum : 1;
    }
    let t = -1;
    for (let tau = tauMin; tau < tauMax; tau++) {
      if (d[tau] < 0.15) {
        while (tau + 1 < tauMax && d[tau + 1] < d[tau]) tau++;
        t = tau; break;
      }
    }
    if (t < 0) {
      let m = 1e9;
      for (let tau = tauMin; tau < tauMax; tau++) if (d[tau] < m) { m = d[tau]; t = tau; }
    }
    const dm = d[t];
    let tf = t;
    if (t > 1 && t < tauMax) {
      const a = d[t - 1], b = d[t], c = d[t + 1], den = a - 2 * b + c;
      if (den > 1e-9) tf = t + 0.5 * (a - c) / den;
    }
    const thrRms = this.voiced ? 0.002 : 0.003;
    const thrD = this.voiced ? 0.3 : 0.2;
    const v = rms > thrRms && dm < thrD;
    if (v) {
      const per = 2 * tf;
      if (!this.voiced) { this.phN = 0; }
      this.ph[this.phN % 3] = per; this.phN++;
      if (this.phN >= 3) {
        const a = this.ph[0], b = this.ph[1], c = this.ph[2];
        this.period = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
      } else this.period = per;
    }
    this.voiced = v;
  }

  // Creates pitch marks up to the input frontier and computes the correction for each.
  makeMarks(frontier) {
    const sr = this.sr;
    const pMin = sr / Math.max(this.maxFreq, this.minFreq + 1) * 0.9, pMax = sr / this.minFreq * 1.1;
    for (;;) {
      const li = (this.mCount - 1) & MM;
      const lp = this.mPos[li];
      const lastV = this.mVoiced[li] === 1;
      const voiced = this.voiced && this.period > 0;
      const P = voiced ? Math.max(pMin, Math.min(pMax, this.period)) : UNVOICED_SPACING;
      const r = voiced && lastV ? Math.max(2, Math.round(P * 0.12)) : 0;
      if (lp + P + r + 4 > frontier) break;
      let lag = P;
      if (r) lag = this.refine(lp, P, r, pMin, pMax);
      const k = this.mCount & MM;
      this.mPos[k] = lp + lag;
      this.mPer[k] = lag;
      this.mVoiced[k] = voiced ? 1 : 0;
      this.correct(k, voiced, lag);
      this.mCount++;
    }
  }

  refine(lp, P, r, pMin, pMax) {
    const ref = Math.round(lp);
    const len = Math.min(1024, Math.round(P));
    const a = this.seg, buf = this.in;
    let aa = 0;
    for (let j = 0; j < len; j++) { const s = buf[(ref - j) & IM]; a[j] = s; aa += s * s; }
    if (aa < 1e-9) return P;
    const c0 = Math.round(P);
    let best = -2, bi = 0;
    for (let dd = -r; dd <= r; dd++) {
      const c = ref + c0 + dd;
      let ab = 0, bb = 0;
      for (let j = 0; j < len; j++) { const b = buf[(c - j) & IM]; ab += a[j] * b; bb += b * b; }
      const sc = ab / Math.sqrt(aa * bb + 1e-12);
      if (sc > best) { best = sc; bi = dd; }
    }
    if (best < 0.5) return P;
    // Sub-sample position from the squared difference, which is close to a parabola at its minimum.
    const sm = this.ssd(ref, ref + c0 + bi - 1, len), s0 = this.ssd(ref, ref + c0 + bi, len), sp = this.ssd(ref, ref + c0 + bi + 1, len);
    const den = sm - 2 * s0 + sp;
    let delta = den > 1e-12 ? 0.5 * (sm - sp) / den : 0;
    if (delta > 1) delta = 1; else if (delta < -1) delta = -1;
    const lag = c0 + bi + delta;
    return Math.max(pMin, Math.min(pMax, lag));
  }

  ssd(a, b, len) {
    const buf = this.in;
    let s = 0;
    for (let j = 0; j < len; j++) { const d = buf[(a - j) & IM] - buf[(b - j) & IM]; s += d * d; }
    return s;
  }

  correct(k, voiced, lag) {
    const dt = lag / this.sr;
    const sp = this.speed;
    const alpha = sp <= 0.5 ? 1 : 1 - Math.exp(-dt * 1000 / sp);
    if (voiced && this.anyActive) {
      const inMidi = 69 + 12 * Math.log2(this.sr / lag / this.ref);
      let t = this.nearestNote(inMidi);
      if (this.prevVoiced && this.target >= 0 && t !== this.target && this.isActive(this.target)
        && Math.abs(inMidi - this.target) < Math.abs(inMidi - t) + 0.08) t = this.target;
      if (t !== this.target || !this.prevVoiced) this.noteAvg = inMidi;
      else this.noteAvg += (1 - Math.exp(-dt / 0.25)) * (inMidi - this.noteAvg);
      this.target = t;
      const dev = inMidi - this.noteAvg;
      const w = (this.humanize / 100) * Math.max(0, Math.min(1, (1 - Math.abs(dev)) / 0.4));
      const c = t + w * dev - inMidi;
      if (!this.prevVoiced && this.vs < 0.05) this.cs = c;
      else this.cs += alpha * (c - this.cs);
      for (let v = 0; v < 3; v++) {
        const st = this.h[v] || this.hLast[v];
        const hd = this.stepNote(t, st) - t;
        if (!this.prevVoiced && this.vs < 0.05) this.hs[v] = hd;
        else this.hs[v] += alpha * (hd - this.hs[v]);
      }
      this.vs += (1 - this.vs) * (1 - Math.exp(-dt / 0.02));
      this.hv += (1 - this.hv) * (1 - Math.exp(-dt / 0.015));
      this.mTarget[k] = t;
    } else {
      const a = 1 - Math.exp(-dt / 0.03);
      this.cs -= a * this.cs;
      this.vs -= this.vs * a;
      this.hv -= this.hv * (1 - Math.exp(-dt / 0.01));
      this.mTarget[k] = voiced ? -1 : 0;
      if (!voiced) this.target = -1;
    }
    this.prevVoiced = voiced;
    this.mCents[k] = this.cs;
    this.mHarm[k * 3] = this.hs[0]; this.mHarm[k * 3 + 1] = this.hs[1]; this.mHarm[k * 3 + 2] = this.hs[2];
    this.mVs[k] = this.hv;
  }

  ratio(k, v) {
    const semis = this.mCents[k & MM] + (v > 0 ? this.mHarm[(k & MM) * 3 + v - 1] : 0);
    return Math.pow(2, semis / 12);
  }

  hin(k, f, gF) {
    const P = this.mPer[k & MM];
    const cap = (this.L - 8 - 0.3 * P) / (1 + 1 / gF);
    return Math.max(32, Math.min(P, cap));
  }

  synth(v, blockStart, blockEnd, frontier, gG) {
    const L = this.L, acc = this.acc, ws = this.ws, off = v * OUT_SIZE;
    const stereo = v === 0, buf = stereo ? this.inL : this.in, bufR = this.inR, accR = this.accR;
    const avail = frontier - 3;
    const formant = this.formant >= 0.5;
    const oldest = Math.max(0, this.mCount - MK + 8);
    for (let guard = 0; guard < 64; guard++) {
      let ts = this.ts[v];
      const tt = ts - L;
      let k0 = Math.max(oldest, this.kLast[v] - 1);
      let best = -1, bd = 1e18;
      for (let k = k0; k < this.mCount; k++) {
        const pos = this.mPos[k & MM];
        const f = this.ratio(k, v);
        const gF = formant ? gG : gG * f;
        if (pos + this.hin(k, f, gF) > avail) break;
        const dd = Math.abs(pos - tt);
        if (dd < bd) { bd = dd; best = k; } else if (pos > tt) break;
      }
      if (best < 0) best = k0;
      const ki = best & MM;
      const f = this.ratio(best, v);
      const gF = formant ? gG : gG * f;
      let Hout = this.hin(best, f, gF) / gF;
      if (ts - Hout >= blockEnd) break;
      if (ts < blockStart + 16) ts = this.ts[v] = blockStart + Hout;
      else if (ts - Hout < blockStart) Hout = ts - blockStart;
      this.kLast[v] = best;
      const ta = this.mPos[ki];
      const amp = v === 0 ? 1 : this.mVs[ki];
      const i0 = Math.ceil(ts - Hout), i1 = Math.floor(ts + Hout);
      const inv = Math.PI / Hout;
      for (let i = i0; i <= i1; i++) {
        const x = i - ts;
        const w = 0.5 + 0.5 * Math.cos(x * inv);
        const p = ta + x * gF;
        const ip = Math.floor(p), fr = p - ip;
        const o = off + (i & OM);
        acc[o] += w * amp * hermite(buf, ip, fr);
        if (stereo) accR[i & OM] += w * hermite(bufR, ip, fr);
        ws[o] += w;
      }
      if (v === 0) {
        const vo = this.mVoiced[ki] === 1;
        this.pVoiced = vo ? 1 : 0;
        this.pIn = vo ? this.sr / this.mPer[ki] : 0;
        this.pOut = vo ? this.pIn * f : 0;
        this.pTarget = vo ? Math.max(0, this.mTarget[ki]) : 0;
      }
      const next = this.mVoiced[ki] === 1 || best + 1 >= this.mCount ? this.mPer[ki] : this.mPos[(best + 1) & MM] - ta;
      this.ts[v] = ts + Math.max(16, next / f);
    }
  }

  process(inputs, outputs, parameters) {
    if (!this.alive) return false;
    const out = outputs[0];
    const oL = out[0], oR = out[1] || out[0];
    if (!oL) return true;
    const bs = oL.length;
    const now = currentTime + 0.5 * bs / this.sr;
    const q = this.pending;
    while (q.length && q[0].time <= now) { const d = q.shift(); this.apply(d.id, d.value); }

    this.speed = parameters.speed[0];
    this.humanize = parameters.humanize[0];
    this.gender = parameters.gender[0];
    const hLevel = parameters.harmonyLevel[0] / 100, hPan = parameters.harmonyPan[0] / 100, dry = parameters.dry[0] / 100;

    const inp = inputs[0];
    const c0 = inp && inp[0], c1 = inp && inp[1];
    const n = this.n, buf = this.in, bL = this.inL, bR = this.inR;
    for (let i = 0; i < bs; i++) {
      const l = c0 ? fin(c0[i]) : 0, r = c1 ? fin(c1[i]) : l;
      const x = 0.5 * (l + r), j = (n + i) & IM;
      buf[j] = x; bL[j] = l; bR[j] = r;
      const y = this.lb0 * x + this.lz1;
      this.lz1 = this.lb1 * x - this.la1 * y + this.lz2;
      this.lz2 = this.lb2 * x - this.la2 * y;
      if (((n + i) & 1) === 0) { this.dec[this.decN & DM] = y; this.decN++; }
    }
    if (!Number.isFinite(this.lz1 + this.lz2)) { this.lz1 = 0; this.lz2 = 0; }
    const frontier = n + bs;
    if (Math.floor(frontier / HOP) !== Math.floor(n / HOP)) this.detect();
    if (!Number.isFinite(this.cs + this.hs[0] + this.hs[1] + this.hs[2] + this.vs + this.hv + this.noteAvg + this.period)) {
      this.cs = 0; this.hs.fill(0); this.vs = 0; this.hv = 0; this.noteAvg = 0; this.period = 0; this.voiced = false; this.target = -1;
    }
    this.makeMarks(frontier);

    const gG = Math.pow(2, this.gender / 12);
    for (let v = 0; v < VOICES; v++) {
      let tl, tr;
      if (v === 0) { tl = tr = dry; }
      else {
        const on = this.h[v - 1] !== 0;
        const pos = v === 1 ? -hPan : v === 2 ? hPan : 0;
        const g = on ? hLevel : 0;
        tl = g * (pos <= 0 ? 1 : 1 - pos); tr = g * (pos >= 0 ? 1 : 1 + pos);
        if (!on && this.gl[v] < 1e-4 && this.gr[v] < 1e-4) {
          if (this.vOn[v]) { this.acc.fill(0, v * OUT_SIZE, (v + 1) * OUT_SIZE); this.ws.fill(0, v * OUT_SIZE, (v + 1) * OUT_SIZE); }
          this.vOn[v] = 0; this.gl[v] = 0; this.gr[v] = 0;
          this.ts[v] = this.ts[0]; this.kLast[v] = this.kLast[0];
          continue;
        }
        if (!this.vOn[v]) { this.vOn[v] = 1; this.ts[v] = this.ts[0]; this.kLast[v] = this.kLast[0]; }
      }
      this.synth(v, n, frontier, frontier, gG);
      this.mixVoice(v, n, bs, oL, oR, tl, tr, v === 0);
    }

    // A non-finite grain time would stall a voice for good; restart it at the next block.
    for (let v = 0; v < VOICES; v++) if (!Number.isFinite(this.ts[v])) this.ts[v] = 0;
    this.n = frontier;
    this.probeCount += bs;
    if (this.probeCount >= this.probeEvery) {
      this.probeCount = 0;
      this.port.postMessage({ t: 'probe', inHz: this.pIn, outHz: this.pOut, targetMidi: this.pTarget, voiced: this.pVoiced });
    }
    return true;
  }

  mixVoice(v, n, bs, oL, oR, tl, tr, first) {
    const acc = this.acc, ws = this.ws, off = v * OUT_SIZE, accR = this.accR;
    const a = 1 - Math.exp(-1 / (0.01 * this.sr));
    let gl = this.gl[v], gr = this.gr[v];
    for (let i = 0; i < bs; i++) {
      const o = off + ((n + i) & OM);
      const w = ws[o];
      const nw = 1 / (w > WS_FLOOR ? w : WS_FLOOR);
      const s = acc[o] * nw;
      acc[o] = 0; ws[o] = 0;
      gl += a * (tl - gl); gr += a * (tr - gr);
      if (first) {
        const j = (n + i) & OM, sR = accR[j] * nw;
        accR[j] = 0;
        oL[i] = s * gl; if (oR !== oL) oR[i] = sR * gr;
      } else { oL[i] += s * gl; if (oR !== oL) oR[i] += s * gr; }
    }
    this.gl[v] = gl; this.gr[v] = gr;
  }
}

registerProcessor('autotune', AutotuneProcessor);
