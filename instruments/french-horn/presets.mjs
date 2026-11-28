// Triple horn: F side with about 3.7 m of tubing (pedal F1), B-flat side with about 2.7 m (pedal
// B-flat 1) and a high F side with about 1.9 m (pedal F2). Three valves add 0 to 6 semitones.
// Players switch to the B-flat side from about sounding C4 and to the high F side from A4 upwards.
export const SIDES = { F: 29, Bb: 34, highF: 41 };
const sideOf = (midi) => (midi < 60 ? 'F' : midi < 69 ? 'Bb' : 'highF');
const PARTIALS = [2, 3, 4, 5, 6, 8, 9, 10, 12];

export function fingering(midi) {
  const side = sideOf(midi), pedal = SIDES[side];
  let best = null;
  for (const n of PARTIALS) {
    const s = pedal + 12 * Math.log2(n) - midi;
    if (s < -0.5 || s > 6.5) continue;
    const valves = Math.max(0, Math.round(s));
    if (!best || valves < best.valves) best = { n, valves, side };
  }
  return best ?? { n: 2, valves: 6, side };
}

const OPEN = {
  boreR: 0.006, lipW: 0.011, stiff: 2.6e6, lam: 0.88, qLip: 7, qHi: 3,
  nlLen: 1.0, gR: 0.93, bellFc: 800, bellQ: 0.6, lowRad: 0.0,
  p0: 700, p1: 5200, pSlope: 0.02, fRef: 175,
  kick: 0.85, over: 0.08, attack: 0.058,
  noise: 0.02, noiseLo: 200, noiseHi: 2200,
  vib: 0, vibRate: 5,
  wanderP: 0.045, wanderL: 0.0045, boreDrift: 0.0009, breathMod: 0.042,
  // The bell points backwards and the right hand sits in it: weak low radiation below ~260 Hz,
  // golden horn resonance around 500-650 Hz, and steep velocity-sensitive rolloff above ~1 kHz.
  rad: [['hp1', 260], ['lp', 1100, 0.65], ['peak', 540, 0.8, 5.5]],
  dynLp: [280, 1450], dynLpTrack: 1.9,
  roomWet: 0.24, roomDamp: 1400,
  outLp: 4200,
  gain: 1, tilt: 0.8,
};

export const PRESETS = {
  open: OPEN,
  // Hand pushed fully into the throat: the bell barely radiates, the bore reflects nearly
  // everything up to a high cutoff and only the small leak past the hand radiates. That leak
  // favours a band around 3 kHz, which gives the thin, buzzing sound.
  stopped: {
    ...OPEN,
    gR: 0.9, bellFc: 1500, bellQ: 0.8, lowRad: 0, nlLen: 1.2,
    p1: 3500, pSlope: 0.008, qHi: 6,
    // The leak past the hand radiates almost nothing below 1 kHz; low stopped notes would
    // otherwise be 20 dB quieter than high ones.
    tilt: 0.9,
    rad: [['hp1', 900], ['peak', 3000, 1.6, 12], ['peak', 1800, 1.4, 5]],
    outLp: 7500,
  },
  // Forced, brassy playing: much higher blowing pressure, the waves in the long narrow tube
  // steepen into shocks.
  cuivre: {
    ...OPEN,
    nlLen: 3.5, p0: 1500, p1: 5000, pSlope: 0.006, tilt: 0.15,
    rad: [['lp', 3200, 0.7], ['peak', 1200, 1, 4]],
    outLp: 9000,
  },
};
