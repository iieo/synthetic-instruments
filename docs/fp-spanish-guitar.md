# Konzertgitarre (FreePats)

Eine aufgenommene spanische Konzertgitarre mit Nylonsaiten. Warm und etwas gedämpft, die Aufnahme von 2008 wurde für FreePats entrauscht.

Aufgenommenes Instrument aus „FreePats Spanish Classical Guitar“ von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-spanish-guitar.mjs`: das Instrument
- `instruments/sampled/maps/fp-spanish-guitar.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-spanish-guitar/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-spanish-guitar.mjs';

const y = await render({ midi: 57, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 86 (E1 bis D6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,3 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Spanish Classical Guitar, http://freepats.zenvoid.org/Guitar/acoustic-guitar.html
- Urheber: Roberto (FreePats)
- Repository: https://github.com/freepats/spanish-classical-guitar
- Auswahl: `SpanishClassicalGuitar-20190618.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

13 Samples: 13 Stützpunkte (G1, B1, D#2, G2, B2, E3, G#3, C4, E4, A4, C#5, F5, A5) mit einer Velocity-Stufe, zusammen 2,33 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Bibliothek hat fast jeden Halbton von G1 bis C6. Behalten ist etwa jeder vierte, die Länge ist auf 2,4 s im Bass bis 1,5 s in der Höhe begrenzt.
