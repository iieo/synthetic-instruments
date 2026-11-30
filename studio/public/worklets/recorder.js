// Recorder: copies its input (raw, before any effect) to the main thread in blocks.
// Messages in:  { cmd: 'start', at }  start at context time `at` (or now, if that has passed)
//               { cmd: 'stop', at }   stop at context time `at`, flush, then post { type: 'end' }
// Messages out: { type: 'chunk', frame, data: Float32Array[] }  `frame` = context frame of data[0][0]
//               { type: 'end' }

const BLOCK = 16384;
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0
const atFrame = (at) => (Number.isFinite(at) ? Math.round(at * sampleRate) : currentFrame);

class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.startFrame = -1;
    this.stopFrame = Infinity;
    this.takeId = 0;
    this.buf = null;
    this.fill = 0;
    this.bufFrame = 0;
    this.channels = 1;
    this.alive = true;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.cmd === 'start') {
        if (this.startFrame >= 0) {
          this.flush();
          this.port.postMessage({ type: 'end', takeId: this.takeId });
        }
        this.takeId = m.takeId ?? 0;
        this.startFrame = Math.max(currentFrame, atFrame(m.at));
        this.stopFrame = Infinity;
        this.buf = null;
        this.fill = 0;
      } else if (m.cmd === 'stop') {
        if (this.startFrame < 0) { this.port.postMessage({ type: 'end', takeId: this.takeId }); return; }
        this.stopFrame = Math.max(currentFrame, atFrame(m.at));
      } else if (m.cmd === 'dispose') {
        this.alive = false;
      }
    };
  }

  flush() {
    if (!this.buf || this.fill === 0) return;
    const data = this.buf.map((c) => c.slice(0, this.fill));
    this.port.postMessage({ type: 'chunk', takeId: this.takeId, frame: this.bufFrame, data }, data.map((d) => d.buffer));
    this.buf = null;
    this.fill = 0;
  }

  process(inputs) {
    if (!this.alive) return false;
    if (this.startFrame < 0) return true;
    const input = inputs[0];
    const n = 128;
    const from = Math.max(0, this.startFrame - currentFrame);
    const to = Math.min(n, this.stopFrame - currentFrame);
    if (to > from) {
      const nch = Math.max(1, input.length);
      for (let i = from; i < to; i++) {
        if (!this.buf) {
          this.channels = nch;
          this.buf = Array.from({ length: nch }, () => new Float32Array(BLOCK));
          this.bufFrame = currentFrame + i;
        }
        for (let c = 0; c < this.channels; c++) {
          const src = input[c] || input[0];
          this.buf[c][this.fill] = src ? fin(src[i]) : 0;
        }
        if (++this.fill === BLOCK) this.flush();
      }
    }
    if (currentFrame + n >= this.stopFrame) {
      this.flush();
      this.port.postMessage({ type: 'end', takeId: this.takeId });
      this.startFrame = -1;
      this.stopFrame = Infinity;
    }
    return true;
  }
}

registerProcessor('recorder', RecorderProcessor);
