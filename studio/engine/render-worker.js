// Plain module worker, served unbundled from /engine/. Mirrors ui/worker.mjs and renderWav() in ui/server.mjs.
const SR = 48000;
const modules = new Map();

function load(id, version) {
  const key = `${id}@${version}`;
  if (!modules.has(key)) {
    const p = import(`./instruments/${id}.mjs?v=${encodeURIComponent(version || '0')}`).then((mod) => {
      if (typeof mod.render !== 'function') throw new Error('kein render() exportiert');
      return mod;
    });
    p.catch(() => modules.delete(key));
    modules.set(key, p);
  }
  return modules.get(key);
}

function toChannels(out) {
  const isNum = (a) => ArrayBuffer.isView(a) || (Array.isArray(a) && typeof a[0] === 'number');
  let chans;
  if (isNum(out)) chans = [out];
  else if (Array.isArray(out) && out.length && out.every(isNum)) chans = out.slice(0, 2);
  else if (out && isNum(out.left) && isNum(out.right)) chans = [out.left, out.right];
  else throw new Error('render() hat kein Audio zurückgegeben');
  const len = Math.min(...chans.map((c) => c.length));
  if (len === 0) throw new Error('render() hat leeres Audio zurückgegeben');
  return chans.map((c) => {
    const f = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const v = c[i];
      if (!Number.isFinite(v)) throw new Error(`ungültiger Samplewert bei ${i}`);
      f[i] = v;
    }
    return f;
  });
}

const peakOf = (chans) => {
  let p = 0;
  for (const c of chans) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > p) p = a; }
  return p;
};

// Gain, trailing-silence trim and a short fade, always returned as stereo.
function finish(chans, gain, maxLen) {
  let n = chans[0].length;
  let last = 0;
  for (const c of chans) for (let i = n - 1; i > last; i--) if (Math.abs(c[i] * gain) > 1e-4) { last = i; break; }
  n = Math.max(1, Math.min(last + Math.round(0.02 * SR), n));
  const cut = n > maxLen;
  if (cut) n = maxLen;
  const fade = Math.min(n, Math.round((cut ? 0.4 : 0.02) * SR));
  const out = chans.map((c) => {
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = c[i] * gain;
    for (let i = 0; i < fade; i++) y[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    return y;
  });
  if (out.length === 1) out.push(out[0].slice());
  return out;
}

self.onmessage = async ({ data: task }) => {
  const { jobId } = task;
  try {
    const mod = await load(task.instrumentId, task.version);
    const chans = toChannels(await mod.render(task.args));
    if (task.type === 'peak') {
      self.postMessage({ jobId, peak: peakOf(chans) });
      return;
    }
    const out = finish(chans, task.gain, task.maxSamples);
    self.postMessage({ jobId, channels: out }, out.map((c) => c.buffer));
  } catch (e) {
    self.postMessage({ jobId, error: String(e && e.message ? e.message : e) });
  }
};
