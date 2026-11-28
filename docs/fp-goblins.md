# Goblins

General-MIDI-Klang 102 (Synth FX 6, goblins) aus ZynAddSubFX. Eine Effektfläche für Filmmusik und Ambient.

Aufgenommenes Instrument aus „FreePats Synth Goblins“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-goblins.mjs`: das Instrument
- `instruments/sampled/maps/fp-goblins.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-goblins/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-goblins.mjs';

const y = await render({ midi: 70, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 104 (C2 bis G#7) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 1 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Goblins, http://freepats.zenvoid.org/Synthesizer/synth-effects.html
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Repository: https://github.com/freepats/synth-goblins
- Auswahl: `SynthGoblins 20200612.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

9 Samples: 9 Stützpunkte (C2, G#2, E3, C4, G#4, E5, C6, G#6, E7) mit einer Velocity-Stufe, zusammen 2,03 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.
