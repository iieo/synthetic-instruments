# Synth-Percussion (FreePats)

Analog klingende Drum-Sounds aus Yoshimi und Geonkick: Kicks, Snares, Hi-Hats, Becken, Toms, Clap, Shaker und Claves. Passt zu Techno und Elektro.

Aufgenommenes Instrument aus „FreePats Synthesizer Percussion“ von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples der Pads ab.

Dateien:

- `instruments/fp-synth-percussion.mjs`: das Instrument
- `instruments/sampled/maps/fp-synth-percussion.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-synth-percussion/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-synth-percussion.mjs';

const y = await render({ voice: 'kick', velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `voice` | siehe unten | `'kick'` | Pad |
| `velocity` | 0 bis 1 | 0,8 | Anschlagstärke, wählt auch die Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | wählt unter den abwechselnden Anschlägen |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Ein unbekannter Pad oder eine nicht endliche Zahl wirft einen Fehler.

## Pads

| Pad | Name | Velocity-Stufen | Anschläge pro Stufe |
|---|---|---|---|
| `kick` | Kick | 1 | 1 |
| `kick2` | Kick 2 | 1 | 1 |
| `snare` | Snare | 1 | 1 |
| `snare2` | Snare 2 | 1 | 1 |
| `hihatClosed` | Hi-Hat zu | 1 | 1 |
| `hihatClosed2` | Hi-Hat zu 2 | 1 | 1 |
| `hihatOpen` | Hi-Hat offen | 1 | 1 |
| `crash` | Crash | 1 | 3 |
| `cymbal2` | Becken 2 | 1 | 1 |
| `tomLow` | Tom tief | 1 | 1 |
| `tomMid` | Tom mittel | 1 | 1 |
| `tomHigh` | Tom hoch | 1 | 1 |
| `clap` | Clap | 1 | 1 |
| `shaker` | Shaker | 1 | 1 |
| `shakerLong` | Shaker lang | 1 | 1 |
| `claves` | Claves | 1 | 1 |

Quelle der Pads sind die Tasten der SFZ-Datei. Pro Pad sind bis zu zwei Velocity-Stufen übernommen, die meisten Tasten haben nur eine, und bis zu drei abwechselnde Anschläge.

## Herkunft

- Bibliothek: FreePats Synthesizer Percussion, http://freepats.zenvoid.org/Percussion/electric-percussion.html
- Urheber: Roberto (FreePats)
- Repository: https://github.com/freepats/synthesizer-percussion
- Auswahl: `SynthesizerPercussion-20220718.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

18 Samples, zusammen 1,19 MB.
