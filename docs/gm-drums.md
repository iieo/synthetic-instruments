# Schlagzeug (GM)

Das Standard-Schlagzeug des MuseScore-SoundFonts: Kick, Snare, Hi-Hat, Toms, Becken und etwas Percussion, wie es ein Pop- oder Rocksong braucht.

Aufgenommenes Instrument aus dem „MuseScore General SoundFont“ (Version 0.2) von S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill, MIT-Lizenz. Keine Synthese im Code: Der Player spielt die Samples ab.

Dateien:

- `instruments/gm-drums.mjs`: das Instrument
- `instruments/sampled/maps/gm-drums.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/gm-drums/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE mit dem MIT-Text und allen Copyright-Hinweisen
- `scripts/sample-defs/musescore.mjs`: welches Preset gerendert wird, `scripts/sample-defs/_sf2.mjs`: der SoundFont-Leser

## Aufruf

```js
import { render, meta } from './instruments/gm-drums.mjs';

const y = await render({ voice: 'kick', velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `voice` | siehe unten | `'kick'` | Pad |
| `velocity` | 0 bis 1 | 0,8 | Anschlagstärke, wählt auch die Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Ein unbekannter Pad oder eine nicht endliche Zahl wirft einen Fehler.

## Pads

| Pad | Name | GM-Taste | Velocity-Stufen |
|---|---|---|---|
| `kick` | Kick | 36 (C2) | 2 |
| `snare` | Snare | 38 (D2) | 2 |
| `crossstick` | Cross-Stick | 37 (C#2) | 1 |
| `clap` | Clap | 39 (D#2) | 1 |
| `hihatClosed` | Hi-Hat zu | 42 (F#2) | 1 |
| `hihatPedal` | Hi-Hat Pedal | 44 (G#2) | 1 |
| `hihatOpen` | Hi-Hat offen | 46 (A#2) | 1 |
| `tomLow` | Tom tief | 41 (F2) | 1 |
| `tomMid` | Tom mittel | 45 (A2) | 1 |
| `tomHigh` | Tom hoch | 48 (C3) | 1 |
| `crash` | Crash | 49 (C#3) | 1 |
| `ride` | Ride | 51 (D#3) | 1 |
| `rideBell` | Ride-Glocke | 53 (F3) | 1 |
| `splash` | Splash | 55 (G3) | 1 |
| `china` | China | 52 (E3) | 1 |
| `tambourine` | Tamburin | 54 (F#3) | 1 |
| `cowbell` | Cowbell | 56 (G#3) | 1 |

## Herkunft

- Bibliothek: MuseScore General SoundFont, Version 0.2 vom 13. Mai 2020, https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/
- Urheber: S. Christian Collins (Bearbeitung für MuseScore), nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill
- Download: `MuseScore_General.sf2`, geprüft per SHA-256 `ee51d2c4b1525e70f19a45909c4fd7a2e26d91d115fa89dbf5a6bc413d8b9bf3`
- Preset: „Standard“, Bank 128, Programm 0
- Lizenz: MIT. Die Namensnennung ist Pflicht: Copyright-Hinweise und Lizenztext stehen in `samples/gm-drums/LICENSE`, in der README daneben und in `THIRD_PARTY_NOTICES.md`. `build-samples.mjs` prüft die Lizenzdatei vor jedem Download.

## Aufbereitung

19 Samples für 17 Pads, zusammen 1,67 MB.

Die Samples liegen nicht als Dateien vor, sondern als Presets im SoundFont. `scripts/sample-defs/_sf2.mjs` liest die Datei ohne Abhängigkeiten, löst die Zonen des Presets auf (Tastenbereich, Velocity-Bereich, Grundton, Fein- und Grobstimmung, Schleife, Dämpfung, Tiefpass, Lautstärkehüllkurve) und rendert jeden Stützpunkt so, wie ein SoundFont-Player die Taste spielen würde. Alle Zonen, die bei dieser Taste klingen, werden zu Mono gemischt. Modulatoren und LFOs wertet der Leser nicht aus, Vibrato und Filterhüllkurven des Presets fehlen also.

Im SoundFont haben Bassdrum und Snare je zwei Velocity-Stufen, gerendert bei Velocity 70 und 120. Die übrigen Pads haben eine Stufe, ihre Lautstärke folgt der Velocity.
