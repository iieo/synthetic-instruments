# Synth-Bass 1

Ein subtraktiver Synth-Bass aus ZynAddSubFX. Der Ton steht, solange die Note gehalten wird.

Aufgenommenes Instrument aus „FreePats Synth Bass #1“ von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-synth-bass-1.mjs`: das Instrument
- `instruments/sampled/maps/fp-synth-bass-1.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-synth-bass-1/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-synth-bass-1.mjs';

const y = await render({ midi: 48, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 24 bis 72 (C1 bis C5) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,15 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Bass #1, http://freepats.zenvoid.org/Synthesizer/synth-bass.html
- Urheber: Roberto (FreePats)
- Repository: https://github.com/freepats/synth-bass-1
- Auswahl: `SynthBass1 20190723.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

15 Samples: 15 Stützpunkte (E1, G#1, C2, E2, G#2, C3, E3, G#3, C4, E4, G#4, C5, E5, G#5, C6) mit einer Velocity-Stufe, zusammen 2,45 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.
