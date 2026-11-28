# Synth-Streicher 1

General-MIDI-Klang 51 (Synth Strings 1) aus ZynAddSubFX. Eine Streicherfläche, die steht, solange die Note läuft.

Aufgenommenes Instrument aus „FreePats Synth Strings #1“ von FreePats, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-synth-strings-1.mjs`: das Instrument
- `instruments/sampled/maps/fp-synth-strings-1.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-synth-strings-1/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-synth-strings-1.mjs';

const y = await render({ midi: 63, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 30 bis 96 (F#1 bis C7) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,6 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Strings #1, http://freepats.zenvoid.org/Synthesizer/synth-strings.html
- Urheber: FreePats
- Repository: https://github.com/freepats/synth-strings-1
- Auswahl: `SynthStrings1 20200528.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

12 Samples: 12 Stützpunkte (F#1, C2, F#2, C3, F#3, C4, F#4, C5, F#5, C6, F#6, C7) mit einer Velocity-Stufe, zusammen 2,00 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.
