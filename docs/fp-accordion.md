# Knopfakkordeon

Ein aufgenommenes Hohner-Knopfakkordeon, Einzeltöne der Melodieseite von B2 bis G5. Der Ton steht, solange die Note gehalten wird.

Aufgenommenes Instrument aus „FreePats Button Accordion HN“ von Jeff Stauffer (Aufnahme), michael02022 (Bearbeitung), FreePats, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-accordion.mjs`: das Instrument
- `instruments/sampled/maps/fp-accordion.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-accordion/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-accordion.mjs';

const y = await render({ midi: 63, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 42 bis 84 (F#2 bis C6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,12 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Button Accordion HN, http://freepats.zenvoid.org/
- Urheber: Jeff Stauffer (Aufnahme), michael02022 (Bearbeitung), FreePats
- Repository: https://github.com/freepats/button-accordion-HN
- Auswahl: `PRESET Button Accordion HN tuned.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

10 Samples: 10 Stützpunkte (B2, D3, F#3, A3, C4, E4, G4, B4, D5, G5) mit einer Velocity-Stufe, zusammen 1,35 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.

Die SFZ enthält zu jedem Ton ein Loslass-Geräusch (trigger=release). Das ist nicht übernommen, der Ton endet mit einer kurzen Ausblende. Die Dateinamen der Bibliothek zählen die Oktave um eins höher (B3 ist hier B2), maßgeblich ist die gemessene Tonhöhe.
