// Measures the playing pitch of the horn model per preset, note and dynamic and writes tuning.mjs.
// Run twice after any change to the model: node instruments/french-horn/calibrate.mjs
import { midiToHz } from '../../lib/audio.mjs';
import { render, meta, tune } from '../french-horn.mjs';
import { calibrate } from './calib.mjs';
import { TABLE, VS as OLD_VS } from './tuning.mjs';
import { tableLookup } from './lips.mjs';

const VS = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.925, 1];
const current = tableLookup(TABLE, OLD_VS);
const rows = {};
for (const preset of meta.presets) {
  rows[preset] = [];
  for (let m = meta.range[0]; m <= meta.range[1]; m++) rows[preset].push({ key: m, hz: midiToHz(m), args: { preset, midi: m } });
}
tune.correct = true;
calibrate({
  rows, VS, current,
  render: (a, v) => render({ ...a, velocity: v, duration: 1.4, vibrato: 0, seed: 3 }),
  file: new URL('./tuning.mjs', import.meta.url),
  header: 'pitch offset (cents) of the uncorrected horn model per preset, note and dynamic.',
});
