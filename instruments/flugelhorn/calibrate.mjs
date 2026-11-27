// Measures the playing pitch of the flugelhorn model per preset, note and dynamic and writes
// tuning.mjs. Run twice after any change to the model: node instruments/flugelhorn/calibrate.mjs
import { midiToHz } from '../../lib/audio.mjs';
import { render, meta } from '../flugelhorn.mjs';
import { calibrate } from '../french-horn/calib.mjs';
import { tableLookup } from '../french-horn/lips.mjs';
import { TABLE, VS as OLD_VS } from './tuning.mjs';

const VS = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.925, 1];
const rows = {};
for (const preset of meta.presets) {
  rows[preset] = [];
  for (let m = meta.range[0]; m <= meta.range[1]; m++) rows[preset].push({ key: m, hz: midiToHz(m), args: { preset, midi: m } });
}
calibrate({
  rows, VS, current: tableLookup(TABLE, OLD_VS),
  render: (a, v) => render({ ...a, velocity: v, duration: 1.4, vibrato: 0, seed: 3 }),
  file: new URL('./tuning.mjs', import.meta.url),
  header: 'pitch offset (cents) of the uncorrected flugelhorn model per preset, note and dynamic.',
});
