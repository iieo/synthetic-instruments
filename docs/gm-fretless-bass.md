# Fretless-Bass (aufgenommen)

Ein aufgenommener E-Bass ohne Bundstäbchen. Der Ton singt weich und rund, mit dem typischen Schmatzen beim Anschlag.

Aufgenommenes Instrument aus dem „MuseScore General SoundFont“ (Version 0.2) von S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill, MIT-Lizenz. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/gm-fretless-bass.mjs`: das Instrument
- `instruments/sampled/maps/gm-fretless-bass.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/gm-fretless-bass/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE mit dem MIT-Text und allen Copyright-Hinweisen
- `scripts/sample-defs/musescore.mjs`: welches Preset gerendert wird, `scripts/sample-defs/_sf2.mjs`: der SoundFont-Leser

## Aufruf

```js
import { render, meta } from './instruments/gm-fretless-bass.mjs';

const y = await render({ midi: 48, velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 67 (E1 bis G4) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Jeder Ton klingt frei aus, eine Haltedauer gibt es nicht. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: MuseScore General SoundFont, Version 0.2 vom 13. Mai 2020, https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/
- Urheber: S. Christian Collins (Bearbeitung für MuseScore), nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill
- Download: `MuseScore_General.sf2`, geprüft per SHA-256 `ee51d2c4b1525e70f19a45909c4fd7a2e26d91d115fa89dbf5a6bc413d8b9bf3`
- Preset: „Fretless Bass“, Bank 0, Programm 35
- Lizenz: MIT. Die Namensnennung ist Pflicht: Copyright-Hinweise und Lizenztext stehen in `samples/gm-fretless-bass/LICENSE`, in der README daneben und in `THIRD_PARTY_NOTICES.md`. `build-samples.mjs` prüft die Lizenzdatei vor jedem Download.

## Aufbereitung

7 Samples: 7 Stützpunkte (E1, G1, A#1, D2, G#2, C3, D4) mit einer Velocity-Stufe, zusammen 1,54 MB. Zwischen den Stützpunkten stimmt der Player um.

Die Samples liegen nicht als Dateien vor, sondern als Presets im SoundFont. `scripts/sample-defs/_sf2.mjs` liest die Datei ohne Abhängigkeiten, löst die Zonen des Presets auf (Tastenbereich, Velocity-Bereich, Grundton, Fein- und Grobstimmung, Schleife, Dämpfung, Tiefpass, Lautstärkehüllkurve) und rendert jeden Stützpunkt so, wie ein SoundFont-Player die Taste spielen würde. Alle Zonen, die bei dieser Taste klingen, werden zu Mono gemischt. Modulatoren und LFOs wertet der Leser nicht aus, Vibrato und Filterhüllkurven des Presets fehlen also.

Geloopte Samples des SoundFonts werden bis zur gewünschten Länge wiederholt und mit der Hüllkurve des Presets ausgeblendet, so wie ein Player sie spielt. Danach kürzt das Build-Skript den Ausklang und blendet aus.
