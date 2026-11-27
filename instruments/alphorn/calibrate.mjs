// Measures the playing pitch of the alphorn model per preset, key, partial and dynamic and writes
// tuning.mjs. The target is the exact natural tone n times the pedal frequency.
// Run twice after any change to the model: node instruments/alphorn/calibrate.mjs
import { midiToHz } from '../../lib/audio.mjs';
import { render, meta, KEYS } from '../alphorn.mjs';
import { calibrate } from '../french-horn/calib.mjs';
import { tableLookup } from '../french-horn/lips.mjs';
import { TABLE, VS as OLD_VS } from './tuning.mjs';

const VS = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.925, 1];
const rows = {};
for (const preset of meta.presets) {
  for (const key of meta.key) {
    const list = rows[`${preset}:${key}`] = [];
    for (let n = 2; n <= 16; n++) {
      const m = KEYS[key] + 12 * Math.log2(n);
      list.push({ key: n, hz: midiToHz(m), args: { preset, key, midi: m } });
    }
  }
}
calibrate({
  rows, VS, current: tableLookup(TABLE, OLD_VS),
  render: (a, v) => render({ ...a, velocity: v, duration: 1.4, vibrato: 0, seed: 3 }),
  file: new URL('./tuning.mjs', import.meta.url),
  header: 'pitch offset (cents) of the uncorrected alphorn model per preset and key, partial and dynamic.',
});
