# Bandoneon (aufgenommen)

Ein aufgenommenes Bandoneon, das Knopfakkordeon des Tango. Durchschlagende Zungen geben einen leicht näselnden Ton, der steht, solange die Taste gehalten wird.

Aufgenommenes Instrument aus dem „MuseScore General SoundFont“ (Version 0.2) von S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill, MIT-Lizenz. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/gm-bandoneon.mjs`: das Instrument
- `instruments/sampled/maps/gm-bandoneon.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/gm-bandoneon/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE mit dem MIT-Text und allen Copyright-Hinweisen
- `scripts/sample-defs/musescore.mjs`: welches Preset gerendert wird, `scripts/sample-defs/_sf2.mjs`: der SoundFont-Leser

## Aufruf

```js
import { render, meta } from './instruments/gm-bandoneon.mjs';

const y = await render({ midi: 69, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 48 bis 90 (C3 bis F#6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,20 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: MuseScore General SoundFont, Version 0.2 vom 13. Mai 2020, https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/
- Urheber: S. Christian Collins (Bearbeitung für MuseScore), nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill
- Download: `MuseScore_General.sf2`, geprüft per SHA-256 `ee51d2c4b1525e70f19a45909c4fd7a2e26d91d115fa89dbf5a6bc413d8b9bf3`
- Preset: „Bandoneon“, Bank 0, Programm 23
- Lizenz: MIT. Die Namensnennung ist Pflicht: Copyright-Hinweise und Lizenztext stehen in `samples/gm-bandoneon/LICENSE`, in der README daneben und in `THIRD_PARTY_NOTICES.md`. `build-samples.mjs` prüft die Lizenzdatei vor jedem Download.

## Aufbereitung

8 Samples: 8 Stützpunkte (C3, F#3, C4, F#4, C5, F#5, C6, F#6) mit einer Velocity-Stufe, zusammen 1,84 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Samples liegen nicht als Dateien vor, sondern als Presets im SoundFont. `scripts/sample-defs/_sf2.mjs` liest die Datei ohne Abhängigkeiten, löst die Zonen des Presets auf (Tastenbereich, Velocity-Bereich, Grundton, Fein- und Grobstimmung, Schleife, Dämpfung, Tiefpass, Lautstärkehüllkurve) und rendert jeden Stützpunkt so, wie ein SoundFont-Player die Taste spielen würde. Alle Zonen, die bei dieser Taste klingen, werden zu Mono gemischt. Modulatoren und LFOs wertet der Leser nicht aus, Vibrato und Filterhüllkurven des Presets fehlen also.

Gehaltene Töne laufen in einer überblendeten Schleife. Die Schleifen des SoundFonts haben ganz unterschiedliche Längen und beginnen oft erst nach mehr als einer Sekunde, `build-samples.mjs` setzt aber höchstens 1,2 s lange Schleifen kurz nach dem Einschwingen. Deshalb sucht `prepareLoop` in `_sf2.mjs` im gerenderten Ton eine Stelle, an der eine 1,13 bis 1,27 s lange Schleife am besten passt (Wellenform und Pegel an beiden Enden), blendet sie über 0,2 s über und wiederholt sie. Die Schleife des Build-Skripts fällt dann genau auf diese Periode.
