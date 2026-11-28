# Effekt-Schläge (GM)

Schläge aus den General-MIDI-Effektklängen: Taiko, Tom, elektronische Trommel, rückwärts laufendes Becken und der Orchester-Hit aus Pop und Hip-Hop.

Aufgenommenes Instrument aus dem „MuseScore General SoundFont“ (Version 0.2) von S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill, MIT-Lizenz. Keine Synthese im Code: Der Player spielt die Samples ab.

Dateien:

- `instruments/gm-fx-perc.mjs`: das Instrument
- `instruments/sampled/maps/gm-fx-perc.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/gm-fx-perc/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE mit dem MIT-Text und allen Copyright-Hinweisen
- `scripts/sample-defs/musescore.mjs`: welches Preset gerendert wird, `scripts/sample-defs/_sf2.mjs`: der SoundFont-Leser

## Aufruf

```js
import { render, meta } from './instruments/gm-fx-perc.mjs';

const y = await render({ voice: 'taiko', velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `voice` | siehe unten | `'taiko'` | Pad |
| `velocity` | 0 bis 1 | 0,8 | Anschlagstärke, wählt auch die Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Ein unbekannter Pad oder eine nicht endliche Zahl wirft einen Fehler.

## Pads

| Pad | Name | Preset und Taste | Velocity-Stufen |
|---|---|---|---|
| `taiko` | Taiko | Taiko Drum (0:116), Taste C3 | 1 |
| `tomLow` | Tom tief | Melodic Tom (0:117), Taste A2 | 1 |
| `tomHigh` | Tom hoch | Melodic Tom (0:117), Taste A3 | 1 |
| `synthDrum` | Synth-Trommel | Synth Drum (0:118), Taste C3 | 1 |
| `reverseCymbal` | Becken rückwärts | Reverse Cymbal (0:119), Taste C4 | 1 |
| `orchestraHit` | Orchester-Hit | Orchestra Hit (0:55), Taste C4 | 1 |

## Herkunft

- Bibliothek: MuseScore General SoundFont, Version 0.2 vom 13. Mai 2020, https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/
- Urheber: S. Christian Collins (Bearbeitung für MuseScore), nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill
- Download: `MuseScore_General.sf2`, geprüft per SHA-256 `ee51d2c4b1525e70f19a45909c4fd7a2e26d91d115fa89dbf5a6bc413d8b9bf3`
- Presets: Taiko Drum (0:116), Melodic Tom (0:117), Synth Drum (0:118), Reverse Cymbal (0:119) und Orchestra Hit (0:55), jeweils an einer Taste
- Lizenz: MIT. Die Namensnennung ist Pflicht: Copyright-Hinweise und Lizenztext stehen in `samples/gm-fx-perc/LICENSE`, in der README daneben und in `THIRD_PARTY_NOTICES.md`. `build-samples.mjs` prüft die Lizenzdatei vor jedem Download.

## Aufbereitung

6 Samples für 6 Pads, zusammen 0,66 MB.

Die Samples liegen nicht als Dateien vor, sondern als Presets im SoundFont. `scripts/sample-defs/_sf2.mjs` liest die Datei ohne Abhängigkeiten, löst die Zonen des Presets auf (Tastenbereich, Velocity-Bereich, Grundton, Fein- und Grobstimmung, Schleife, Dämpfung, Tiefpass, Lautstärkehüllkurve) und rendert jeden Stützpunkt so, wie ein SoundFont-Player die Taste spielen würde. Alle Zonen, die bei dieser Taste klingen, werden zu Mono gemischt. Modulatoren und LFOs wertet der Leser nicht aus, Vibrato und Filterhüllkurven des Presets fehlen also.
