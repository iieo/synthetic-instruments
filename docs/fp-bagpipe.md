# Dudelsack (Spielpfeife)

Die Spielpfeife eines Dudelsacks in G, ohne die Bordunpfeifen. Ein durchdringender Ton, der steht, solange die Note läuft.

Aufgenommenes Instrument aus „FreePats Bagpipe“ von Gilles Sadowski, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-bagpipe.mjs`: das Instrument
- `instruments/sampled/maps/fp-bagpipe.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-bagpipe/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-bagpipe.mjs';

const y = await render({ midi: 72, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 60 bis 83 (C4 bis B5) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,15 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Bagpipe, http://freepats.zenvoid.org/Ethnic/bagpipe.html
- Urheber: Gilles Sadowski
- Repository: https://github.com/freepats/bagpipe
- Auswahl: `Bagpipe 20260806.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

5 Samples: 5 Stützpunkte (F4, A4, C5, D#5, F#5) mit einer Velocity-Stufe, zusammen 0,97 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.

Die Bordunpfeifen liegen in der SFZ auf den tiefen Tasten (G2 und G3) und sind weggelassen, weil sie unabhängig von der Melodie dauernd klingen. Von den Spielpfeifen-Tönen F4 bis G5 sind fünf als Stützpunkte behalten. Bei D#5 erkennt die Tonhöhenmessung des Build-Skripts einen Oberton, die Benennung aus der SFZ bleibt, und der Test misst den Ton richtig.
