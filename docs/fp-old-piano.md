# Altes Klavier (Piano FB)

Ein historisches Francis-Bacon-Pianola, aufgenommen von Piotr Barcz. Es klingt nach Honky-Tonk, die Saitenchöre schweben gegeneinander.

Aufgenommenes Instrument aus „FreePats Piano FB“ von Piotr Barcz, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-old-piano.mjs`: das Instrument
- `instruments/sampled/maps/fp-old-piano.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-old-piano/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-old-piano.mjs';

const y = await render({ midi: 65, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 21 bis 108 (A0 bis C8) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,35 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Piano FB, http://freepats.zenvoid.org/Piano/honky-tonk-piano.html
- Urheber: Piotr Barcz
- Repository: https://github.com/freepats/old-piano-FB
- Auswahl: `PianoFB 20200401.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

17 Samples: 17 Stützpunkte (G#0, D#1, G#1, C#2, G#2, C#3, F#3, B3, E4, A4, D5, G5, C6, F6, A#6, D#7, G#7) mit einer Velocity-Stufe, zusammen 2,69 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Saitenchöre sind gegeneinander verstimmt. Das gehört zum Honky-Tonk-Klang, die Tonhöhenprüfung findet deshalb bis zu 50 Cent Abweichung in einzelnen Lagen.
