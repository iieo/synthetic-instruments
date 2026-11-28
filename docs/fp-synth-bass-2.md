# Synth-Bass 2 (DX7)

Der FM-Bass „BASS 1“ des Yamaha DX7, aus Hexter aufgenommen. Ein kurzer, perkussiver Anschlag, wie in vielen Popsongs der Achtziger.

Aufgenommenes Instrument aus „FreePats Synth Bass #2“ von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-synth-bass-2.mjs`: das Instrument
- `instruments/sampled/maps/fp-synth-bass-2.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-synth-bass-2/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-synth-bass-2.mjs';

const y = await render({ midi: 50, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 72 (E1 bis C5) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,15 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Bass #2, http://freepats.zenvoid.org/Synthesizer/synth-bass.html
- Urheber: Roberto (FreePats)
- Repository: https://github.com/freepats/synth-bass-2
- Auswahl: `SynthBass2 20210405.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

9 Samples: 9 Stützpunkte (C1, F#1, C2, F#2, C3, F#3, C4, F#4, C5) mit einer Velocity-Stufe, zusammen 1,27 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Samples klingen eine Oktave tiefer, als ihre Dateinamen sagen. Das Build-Skript hat die Benennung nach der gemessenen Tonhöhe um zwölf Halbtöne korrigiert.
