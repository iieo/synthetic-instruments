# Calliope-Lead

General-MIDI-Klang 83 (Synth Lead 3, calliope), aus Hexter und ZynAddSubFX gemischt. Ein flötenartiger Lead nach Art einer Dampforgel.

Aufgenommenes Instrument aus „FreePats Synth Lead Calliope“ von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-calliope.mjs`: das Instrument
- `instruments/sampled/maps/fp-calliope.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-calliope/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-calliope.mjs';

const y = await render({ midi: 67, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 97 (C2 bis C#7) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,2 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Lead Calliope, http://freepats.zenvoid.org/Synthesizer/synth-lead.html
- Urheber: Roberto (FreePats)
- Repository: https://github.com/freepats/synth-calliope
- Auswahl: `SynthCalliope 20200512.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

8 Samples: 8 Stützpunkte (C2, G#2, E3, C4, G#4, E5, C6, G#6) mit einer Velocity-Stufe, zusammen 1,12 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.
