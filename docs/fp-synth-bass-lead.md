# Bass und Lead

General-MIDI-Klang 88, mit dem Synthesizer Surge gebaut. Ein Lead mit kräftigem Bassanteil, der Ton steht, solange die Note läuft.

Aufgenommenes Instrument aus „FreePats Synth Bass & Lead“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-synth-bass-lead.mjs`: das Instrument
- `instruments/sampled/maps/fp-synth-bass-lead.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-synth-bass-lead/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-synth-bass-lead.mjs';

const y = await render({ midi: 62, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 96 (E1 bis C7) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,12 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Synth Bass & Lead, http://freepats.zenvoid.org/Synthesizer/synth-lead.html
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Repository: https://github.com/freepats/synth-bass-lead
- Auswahl: `SynthBassLead 20200522.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

10 Samples: 10 Stützpunkte (F1, C2, G#2, E3, C4, G#4, E5, C6, G#6, G#7) mit einer Velocity-Stufe, zusammen 1,87 MB. Zwischen den Stützpunkten stimmt der Player um.

Gehaltene Töne laufen in einer überblendeten Schleife, die `scripts/build-samples.mjs` selbst setzt (höchstens 1,2 s lang). Die Schleifenpunkte der SFZ werden nicht genutzt. Wie lang jedes Sample vor der Schleife bleibt, steht pro Stützpunkt in der Tabelle `LOOP` in `scripts/sample-defs/freepats.mjs`: Das ist die Länge, bei der die Schleife am besten passt.
