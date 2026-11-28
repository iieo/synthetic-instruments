# Synth-Streicher 2

General-MIDI-Klang 52 (Synth Strings 2) aus ZynAddSubFX, eine zweite Streicherfläche mit eigenem Klangcharakter.

Aufgenommenes Instrument aus „FreePats Synth Strings #2“ von FreePats, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-synth-strings-2.mjs`: das Instrument
- `instruments/sampled/maps/fp-synth-strings-2.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-synth-strings-2/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-synth-strings-2.mjs';

const y = await render({ midi: 62, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 96 (E1 bis C7) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,6 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Strings #2, http://freepats.zenvoid.org/Synthesizer/synth-strings.html
- Urheber: FreePats
- Repository: https://github.com/freepats/synth-strings-2
- Auswahl: `SynthStrings2 20200528.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

9 Samples: 9 Stützpunkte (E1, C2, G#2, E3, C4, G#4, E5, C6, G#6) mit einer Velocity-Stufe, zusammen 2,23 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.
