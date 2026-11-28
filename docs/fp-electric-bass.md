# E-Bass Finger (YR)

Ein aufgenommener Yamaha-RBX-E-Bass, mit den Fingern gespielt. Die Aufnahme deckt E1 bis D#2 ab, spielbar ist B0 bis F#2.

Aufgenommenes Instrument aus „FreePats Finger Bass YR“ von Andrea Biasior, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-electric-bass.mjs`: das Instrument
- `instruments/sampled/maps/fp-electric-bass.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-electric-bass/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-electric-bass.mjs';

const y = await render({ midi: 33, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 23 bis 42 (B0 bis F#2) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,12 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Finger Bass YR, http://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html
- Urheber: Andrea Biasior
- Repository: https://github.com/freepats/electric-bass-YR
- Auswahl: `FingerBassYR 20190930.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

4 Samples: 4 Stützpunkte (E1, G1, A#1, C#2) mit einer Velocity-Stufe, zusammen 0,85 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Bibliothek enthält nur die tiefe Oktave E1 bis D#2. Der Player stimmt höchstens fünf Halbtöne über den obersten Stützpunkt hinaus, deshalb endet der Umfang bei F#2. Für höhere Basslinien passt `meatbass` oder ein Synth-Bass.
