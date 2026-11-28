# Klavier (Upright KW)

Ein aufgenommenes Kawai-Klavier, ein Upright. Zwei Velocity-Stufen über den ganzen Tonumfang, beim Loslassen dämpft der Filz die Saiten.

Aufgenommenes Instrument aus „FreePats Upright Piano KW“ von Roberto und Gonzalo (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/upright-piano-kw.mjs`: das Instrument
- `instruments/sampled/maps/upright-piano-kw.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/upright-piano-kw/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/upright-piano-kw.mjs';

const y = await render({ midi: 60, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 21 bis 108 (A0 bis C8) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,35 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Upright Piano KW, https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html
- Urheber: Roberto und Gonzalo (FreePats)
- Repository: https://github.com/freepats/upright-piano-KW
- Auswahl: nach Dateinamen, `samples/<Note>vL.flac` und `samples/<Note>vH.flac`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

58 Samples: 30 Stützpunkte im Abstand kleiner Terzen (A0, C1, D#1, F#1 und so weiter bis C8) mit den Velocity-Stufen vL und vH, zusammen 14,32 MB. A2 und C4 gibt es nur in der Stufe vL, dort wählt `velocity` nur die Lautstärke. Zwischen den Stützpunkten stimmt der Player um.

Die Töne sind je nach Lage auf höchstens 4,5 s (unter C3), 3,5 s (unter C5), 2,6 s (unter E6) und 1,8 s darüber gekürzt und blenden dann aus. Ab A4 sind die Aufnahmen meist selbst kürzer als diese Grenzen, ab D#7 nur noch 0,3 bis 0,7 s lang.
