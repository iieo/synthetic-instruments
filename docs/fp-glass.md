# Wassergläser

Mit Wasser gefüllte Trinkgläser, chromatisch gestimmt und angeschlagen. Ein heller, gläserner Ton von A#4 bis F6.

Aufgenommenes Instrument aus „FreePats Glasses of water“ von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-glass.mjs`: das Instrument
- `instruments/sampled/maps/fp-glass.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-glass/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-glass.mjs';

const y = await render({ midi: 79, velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 65 bis 93 (F4 bis A6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Der Ton klingt frei aus. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Glasses of water, http://freepats.zenvoid.org/ChromaticPercussion/glass.html
- Urheber: Roberto (FreePats)
- Repository: https://github.com/freepats/glass
- Auswahl: `Glass-20191227.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

7 Samples: 7 Stützpunkte (A#4, C#5, E5, G5, A#5, C#6, E6) mit einer Velocity-Stufe, zusammen 1,00 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Gläser sind mit Wasser auf chromatische Töne gestimmt, die SFZ hat fünf Anschläge pro Ton. Übernommen ist jeweils der erste. Jeder Ton klingt frei aus, `duration` gibt es nicht.
