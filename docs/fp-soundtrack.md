# Soundtrack

General-MIDI-Klang 98 (Synth FX 2, soundtrack) aus ZynAddSubFX. Eine breite Fläche mit langem Ausklang beim Loslassen.

Aufgenommenes Instrument aus „FreePats Synth Soundtrack“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-soundtrack.mjs`: das Instrument
- `instruments/sampled/maps/fp-soundtrack.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-soundtrack/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-soundtrack.mjs';

const y = await render({ midi: 55, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 24 bis 85 (C1 bis C#6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 1 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Soundtrack, http://freepats.zenvoid.org/Synthesizer/synth-effects.html
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Repository: https://github.com/freepats/synth-soundtrack
- Auswahl: `SynthSoundtrack 20200521.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

8 Samples: 8 Stützpunkte (C1, G#1, E2, C3, G#3, E4, C5, G#5) mit einer Velocity-Stufe, zusammen 2,13 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.

Die Samples klingen eine Oktave tiefer, als ihre Dateinamen sagen. Das Build-Skript hat die Benennung nach der gemessenen Tonhöhe um zwölf Halbtöne korrigiert.
