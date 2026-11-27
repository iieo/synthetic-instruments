// Measures the playing pitch of the bassoon model per preset, note and dynamic and writes
// tuning.mjs. Run twice after any change to the model: node instruments/bassoon/calibrate.mjs
import { midiToHz } from '../../lib/audio.mjs';
import { render, meta } from '../bassoon.mjs';
import { PRESETS } from './presets.mjs';
import { calibrate } from '../french-horn/calib.mjs';
import { tableLookup } from '../french-horn/lips.mjs';
import { TABLE, VS as OLD_VS } from './tuning.mjs';

const VS = [0.05, 0.2, 0.4, 0.55, 0.7, 0.85, 1];
const rows = {};
for (const preset of meta.presets) {
  const [lo, hi] = PRESETS[preset].nominal;
  rows[preset] = [];
  for (let m = lo; m <= hi; m++) rows[preset].push({ key: m, hz: midiToHz(m), args: { preset, midi: m } });
}
calibrate({
  rows, VS, current: tableLookup(TABLE, OLD_VS),
  // The lowest contrabassoon notes keep rising by a few cents for about two seconds; the table
  // fits the window from 0.6 to 1.3 s, a typical note length.
  render: (a, v) => render({ ...a, velocity: v, duration: 1.4, vibrato: 0, breath: 0, seed: 3 }),
  file: new URL('./tuning.mjs', import.meta.url),
  header: 'pitch offset (cents) of the uncorrected bassoon model per preset, note and dynamic.',
});
