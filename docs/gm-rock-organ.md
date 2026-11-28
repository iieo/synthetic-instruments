# Rockorgel (aufgenommen)

Eine aufgenommene elektromechanische Orgel mit Zugriegeln, wie man sie aus Rock und Soul kennt. Der Ton steht, solange die Taste gehalten wird.

Aufgenommenes Instrument aus dem „MuseScore General SoundFont“ (Version 0.2) von S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill, MIT-Lizenz. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/gm-rock-organ.mjs`: das Instrument
- `instruments/sampled/maps/gm-rock-organ.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/gm-rock-organ/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE mit dem MIT-Text und allen Copyright-Hinweisen
- `scripts/sample-defs/musescore.mjs`: welches Preset gerendert wird, `scripts/sample-defs/_sf2.mjs`: der SoundFont-Leser

## Aufruf

```js
import { render, meta } from './instruments/gm-rock-organ.mjs';

const y = await render({ midi: 59, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 82 (C2 bis A#5) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,20 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: MuseScore General SoundFont, Version 0.2 vom 13. Mai 2020, https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/
- Urheber: S. Christian Collins (Bearbeitung für MuseScore), nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill
- Download: `MuseScore_General.sf2`, geprüft per SHA-256 `ee51d2c4b1525e70f19a45909c4fd7a2e26d91d115fa89dbf5a6bc413d8b9bf3`
- Preset: „Rock Organ“, Bank 0, Programm 18
- Lizenz: MIT. Die Namensnennung ist Pflicht: Copyright-Hinweise und Lizenztext stehen in `samples/gm-rock-organ/LICENSE`, in der README daneben und in `THIRD_PARTY_NOTICES.md`. `build-samples.mjs` prüft die Lizenzdatei vor jedem Download.

## Aufbereitung

7 Samples: 7 Stützpunkte (G#1, E2, C3, A3, D#4, A4, F5) mit einer Velocity-Stufe, zusammen 1,47 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Samples liegen nicht als Dateien vor, sondern als Presets im SoundFont. `scripts/sample-defs/_sf2.mjs` liest die Datei ohne Abhängigkeiten, löst die Zonen des Presets auf (Tastenbereich, Velocity-Bereich, Grundton, Fein- und Grobstimmung, Schleife, Dämpfung, Tiefpass, Lautstärkehüllkurve) und rendert jeden Stützpunkt so, wie ein SoundFont-Player die Taste spielen würde. Alle Zonen, die bei dieser Taste klingen, werden zu Mono gemischt. Modulatoren und LFOs wertet der Leser nicht aus, Vibrato und Filterhüllkurven des Presets fehlen also.

Gehaltene Töne laufen in einer überblendeten Schleife. Die Schleifen des SoundFonts haben ganz unterschiedliche Längen und beginnen oft erst nach mehr als einer Sekunde, `build-samples.mjs` setzt aber höchstens 1,2 s lange Schleifen kurz nach dem Einschwingen. Deshalb sucht `prepareLoop` in `_sf2.mjs` im gerenderten Ton eine Stelle, an der eine 1,13 bis 1,27 s lange Schleife am besten passt (Wellenform und Pegel an beiden Enden), blendet sie über 0,2 s über und wiederholt sie. Die Schleife des Build-Skripts fällt dann genau auf diese Periode.

Die Orgel spielt mit einem 16-Fuß-Zugriegel, ihr tiefster Ton liegt eine Oktave unter der Taste des SoundFonts. Das Build-Skript misst diese Tonhöhe und ordnet alle Stützpunkte eine Oktave tiefer ein, damit `midi` die klingende Höhe ist.
