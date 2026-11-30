// 'fx-bitcrusher'  Stereo bit reduction and sample-and-hold downsampling.
// bits 1..16 (fractional values glide smoothly), downsample = hold factor 1..64 (fractional allowed).

const K = 'k-rate';
const fin = (x) => (x - x === 0 ? x : 0); // NaN, +-Infinity -> 0

class BitcrusherProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'bits', defaultValue: 8, minValue: 1, maxValue: 24, automationRate: K },
      { name: 'downsample', defaultValue: 1, minValue: 1, maxValue: 64, automationRate: K },
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; };
    this.ph = 0;
    this.hold = [0, 0];
  }

  process(inputs, outputs, p) {
    const input = inputs[0], out = outputs[0];
    const n = out[0].length, nc = input.length;
    const levels = Math.pow(2, p.bits[0] - 1);
    const factor = p.downsample[0];
    let ph = this.ph;
    const hold = this.hold;
    for (let i = 0; i < n; i++) {
      ph += 1;
      if (ph >= factor) {
        ph %= factor;
        for (let c = 0; c < 2; c++) {
          const x = nc ? fin(input[c < nc ? c : 0][i]) : 0;
          let q = Math.round(x * levels) / levels;
          if (q > 1) q = 1; else if (q < -1) q = -1;
          hold[c] = q;
        }
      }
      for (let c = 0; c < out.length; c++) out[c][i] = hold[c < 2 ? c : 1];
    }
    this.ph = Number.isFinite(ph) ? ph : 0;
    return this.alive;
  }
}

registerProcessor('fx-bitcrusher', BitcrusherProcessor);
