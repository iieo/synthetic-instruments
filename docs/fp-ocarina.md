# Okarina (aufgenommen)

Eine aufgenommene Okarina. Ein runder, fast obertonfreier Flötenton, der steht, solange die Note läuft.

Aufgenommenes Instrument aus „FreePats Ocarina“ von Xavimart, Gonzalo und Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-ocarina.mjs`: das Instrument
- `instruments/sampled/maps/fp-ocarina.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-ocarina/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-ocarina.mjs';

const y = await render({ midi: 77, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 61 bis 93 (C#4 bis A6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,2 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Ocarina, http://freepats.zenvoid.org/Wind/ocarina.html
- Urheber: Xavimart, Gonzalo und Roberto (FreePats)
- Repository: https://github.com/freepats/ocarina1
- Auswahl: `Ocarina 20241002.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

6 Samples: 6 Stützpunkte (F#4, C#5, E5, G5, A#5, E6) mit einer Velocity-Stufe, zusammen 0,85 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.
