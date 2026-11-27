// Measures the playing pitch of the chanter (every semitone of its range, equal temperament) and
// of the two drone pitches and writes tuning.mjs. The drones play mostly odd harmonics and start
// far from their target, so their pitch comes from the autocorrelation period instead.
// Run twice after any change to the model: node instruments/bagpipes/calibrate.mjs
import { writeFileSync, readFileSync } from 'node:fs';
import { midiToHz } from '../../lib/audio.mjs';
import { render, tune } from '../bagpipes.mjs';
import { droneVoice } from '../bassoon/reed.mjs';
import { calibrate } from '../french-horn/calib.mjs';
import { tableLookup } from '../french-horn/lips.mjs';
import { TABLE, VS as OLD_VS } from './tuning.mjs';

const VS = [0.05, 0.3, 0.55, 0.8, 1];
const current = tableLookup(TABLE, OLD_VS);
const rows = { chanter: [] };
for (let m = 67; m <= 81; m++) rows.chanter.push({ key: m, hz: midiToHz(m), args: { midi: m } });
const file = new URL('./tuning.mjs', import.meta.url);
calibrate({
  rows, VS, current,
  render: (a, v) => render({ ...a, preset: 'chanter', grace: 'off', scale: 'equal', velocity: v, duration: 1.4, seed: 3 }),
  file,
  header: 'pitch offset (cents) of the uncorrected bagpipe model: chanter per note and dynamic, drones.',
});

// Period by normalised autocorrelation with parabolic interpolation, averaged over windows.
function periodCents(x, hz) {
  const P0 = 48000 / hz, N = 4800, lags = [];
  for (let a = 48000; a + N + P0 * 1.3 < x.length - 4800; a += 9600) {
    const r = (L) => { let s = 0, e1 = 0, e2 = 0; for (let i = 0; i < N; i++) { s += x[a + i] * x[a + i + L]; e1 += x[a + i] ** 2; e2 += x[a + i + L] ** 2; } return s / Math.sqrt(e1 * e2 + 1e-30); };
    let bl = 0, br = -2;
    for (let L = Math.floor(P0 * 0.85); L < P0 * 1.2; L++) { const v = r(L); if (v > br) { br = v; bl = L; } }
    const y0 = r(bl - 1), y1 = br, y2 = r(bl + 1);
    lags.push(bl + 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2));
  }
  const L = lags.reduce((s, v) => s + v, 0) / lags.length;
  return 1200 * Math.log2(P0 / L);
}

const { DRONE_P } = await import('../bagpipes.mjs');
const src = readFileSync(file, 'utf8');
const table = JSON.parse(src.match(/export const TABLE = (.*);/)[1]);
for (const midi of [45, 57]) {
  const hz = midiToHz(midi);
  let c = current(`drone-${midi}`, midi, 0.5);
  for (let k = 0; k < 3; k++) {
    const err = periodCents(droneVoice({ ...DRONE_P, f: hz, duration: 3, seed: 3, cents: c }), hz);
    console.log('drone', midi, 'correction', c.toFixed(2), 'error', err.toFixed(2));
    c += err;
  }
  table[`drone-${midi}`] = { lo: midi, hi: midi, cents: [VS.map(() => +c.toFixed(2))] };
}
writeFileSync(file, src.replace(/export const TABLE = .*;/, `export const TABLE = ${JSON.stringify(table)};`));
tune.correct = true;
