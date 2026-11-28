# Hang in d-Moll

Ein aufgenommenes Hang, mit den Händen gespielt. Die Bibliothek enthält neun Töne des echten Instruments: A3, D4, E4, F4, G4, A4, Bb4, C5 und D5. Tasten dazwischen stimmt der Player aus dem nächsten Ton.

Aufgenommenes Instrument aus „FreePats Hang D minor“ von Gonzalo und Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-hang.mjs`: das Instrument
- `instruments/sampled/maps/fp-hang.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-hang/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-hang.mjs';

const y = await render({ midi: 66, velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 55 bis 76 (G3 bis E5) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Der Ton klingt frei aus. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Hang D minor, http://freepats.zenvoid.org/ChromaticPercussion/hang.html
- Urheber: Gonzalo und Roberto (FreePats)
- Repository: https://github.com/freepats/hang-D-minor
- Auswahl: `Hang-D-minor 20220330.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

9 Samples: 9 Stützpunkte (A3, D4, E4, F4, G4, A4, A#4, C5, D5) mit einer Velocity-Stufe, zusammen 1,87 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Bibliothek bittet ausdrücklich darum, keine Zwischentöne zu erfinden. Ihre Readme nennt zehn Töne, im Repository liegen neun, C4 fehlt. Alle neun sind Stützpunkte. Tasten dazwischen spielt der Player trotzdem, indem er den nächsten Ton umstimmt. Wer nur das echte Instrument will, spielt A3, D4, E4, F4, G4, A4, Bb4, C5 und D5. Jeder Ton klingt frei aus, `duration` gibt es nicht.
