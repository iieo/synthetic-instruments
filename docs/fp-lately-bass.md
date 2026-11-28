# Lately Bass

Nachbau des bekannten TX81Z-Patches „Lately Bass“ mit Dexed. Ein knackiger FM-Bass mit kurzem Ausklang.

Aufgenommenes Instrument aus „FreePats Lately Bass“ von Yingchun Soul (迎春心情), bearbeitet von FreePats, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-lately-bass.mjs`: das Instrument
- `instruments/sampled/maps/fp-lately-bass.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-lately-bass/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-lately-bass.mjs';

const y = await render({ midi: 47, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 21 bis 72 (A0 bis C5) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,12 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Lately Bass, http://freepats.zenvoid.org/Synthesizer/synth-bass.html
- Urheber: Yingchun Soul (迎春心情), bearbeitet von FreePats
- Repository: https://github.com/freepats/lately-bass
- Auswahl: `LatelyBass 20240409.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

11 Samples: 11 Stützpunkte (C0, F#0, C1, F#1, C2, F#2, C3, F#3, C4, F#4, C5) mit einer Velocity-Stufe, zusammen 1,55 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Samples klingen eine Oktave tiefer, als ihre Dateinamen sagen. Das Build-Skript hat die Benennung nach der gemessenen Tonhöhe um zwölf Halbtöne korrigiert.
