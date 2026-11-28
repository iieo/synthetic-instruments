// Bore and reed data. Lengths in metres; x0 is the length of the missing cone tip (apex to reed),
// which in the bassoon includes the bent metal bocal between reed and wing joint.
const BASSOON = {
  nominal: [34, 75],      // B-flat 1 to E-flat 5
  second: 54, third: 64,  // first notes on the second resonance (flick keys) and of the third register
  x0: 0.2,
  latticeFc: 520, latticeSlope: 12, endHp: 8,
  wallLoss: 0.972,
  zeta: 1.1, gamma: [0.44, 0.66],
  reedRatio: 1.3, reedRatioLow: 1.15, reedQ: 4,
  holePos: 0.92, holeK: 5, apexMax: 0.25, apexFc: 6000, apexLoss: 0.997, leak: 2,
  kick: 0.6, kickT: 0.05, tongueAt: 0.01, tongueN: 0.004, legatoAttack: 0.035,
  turb: [500, 4000],
  // The bassoon's fixed formants: a strong one near 500 Hz, a weaker one near 1.2 kHz.
  formant: [[480, 1.35, 9.5], [1180, 1.9, 5.5], [2500, 2.4, 2]],
  radHp: 220, lp: 4600,
  dynLp: [180, 4400], breathMod: 0.025, roomWet: 0.18, roomDamp: 1600,
  vib: 0.45, vibRate: 4.9,
  ring: 0.3, slide: 0.004,
};

export const PRESETS = {
  bassoon: BASSOON,
  // Contrabassoon: an octave lower, about 5.9 m of conical tubing folded four times, a wider reed
  // and a metal bell. Its tone-hole lattice cuts off lower, so the sound is darker and buzzier.
  contrabassoon: {
    ...BASSOON,
    nominal: [22, 58],
    second: 42, third: 54,
    x0: 0.32,
    // A wider, stiffer reed blown harder: the lowest notes still need about half a second to speak.
    zeta: 1.35, gamma: [0.5, 0.7],
    latticeFc: 300, latticeSlope: 8, endHp: 4,
    formant: [[250, 1.3, 8], [650, 1.8, 5], [1500, 2, 2]],
    radHp: 90, lp: 2600, dynLp: [280, 2200],
    kick: 0.7, kickT: 0.07, legatoAttack: 0.045,
    vib: 0.25, vibRate: 4.6,
    ring: 0.4,
  },
};
