# Pad gestrichen

General-MIDI-Klang 93 (Synth Pad 5, bowed), eine Fläche aus ZynAddSubFX vom Strix SoundFont Team. Linker und rechter Kanal sind zu Mono gemischt.

Aufgenommenes Instrument aus „FreePats Synth Pad Bowed“ von Strix SoundFont Team, angepasst von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-pad-bowed.mjs`: das Instrument
- `instruments/sampled/maps/fp-pad-bowed.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-pad-bowed/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-pad-bowed.mjs';

const y = await render({ midi: 66, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 96 (C2 bis C7) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 1 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Pad Bowed, http://freepats.zenvoid.org/Synthesizer/synth-pad.html
- Urheber: Strix SoundFont Team, angepasst von Roberto (FreePats)
- Repository: https://github.com/freepats/synth-pad-bowed
- Auswahl: `SynthPadBowed 20190719.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

8 Samples: 8 Stützpunkte (C2, G#2, E3, C4, G#4, E5, C6, G#6) mit einer Velocity-Stufe, zusammen 1,61 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.

Die Bibliothek hat für jeden Ton ein linkes und ein rechtes Sample. Beide sind zu einem Mono-Sample zusammengemischt.
