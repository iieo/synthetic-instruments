# Ukulele (aufgenommen)

Eine aufgenommene Tenor-Ukulele, ein Ton pro Griffposition. Kurz und hell, jeder Ton klingt frei aus.

Aufgenommenes Instrument aus „FreePats Ukulele“ von Mateusz Dąbrowski, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-ukulele.mjs`: das Instrument
- `instruments/sampled/maps/fp-ukulele.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-ukulele/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-ukulele.mjs';

const y = await render({ midi: 73, velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 57 bis 89 (A3 bis F6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Der Ton klingt frei aus. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Ukulele, http://freepats.zenvoid.org/
- Urheber: Mateusz Dąbrowski
- Repository: https://github.com/freepats/ukulele1
- Auswahl: `Ukulele 20260811.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

7 Samples: 7 Stützpunkte (C4, E4, G4, B4, D#5, G5, C6) mit einer Velocity-Stufe, zusammen 1,01 MB. Zwischen den Stützpunkten stimmt der Player um.

Die beiden perkussiven Samples der Bibliothek (Klopfen auf den Korpus und ein gedämpfter Schlag, Tasten 47 und 48 der SFZ) sind nicht übernommen. Jeder Ton klingt frei aus, `duration` gibt es deshalb nicht.
