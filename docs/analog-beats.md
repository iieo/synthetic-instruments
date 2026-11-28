# Analog-Beats

Aufgenommen an einer kleinen analogen Drum-Machine: Kick kurz und lang, Snare, Clap, Claves, Agogo, Hi-Hats, zwei Toms und Crash. Clap, Claves, Agogo und Crash sind dort PCM-Klänge.

Die Aufnahmen hat lukesnc an seiner eigenen Korg Volca Beats gemacht, mit verschiedenen Einstellungen je Klang (24 Bit, 44,1 kHz, mono). Gewählt ist jeweils eine mittlere Einstellung. Korg und Volca sind Marken der Korg Inc., es besteht keine Verbindung zu ihr.

```js
import { render, meta } from './instruments/analog-beats.mjs';
const hit = await render({ voice: 'kick', velocity: 0.9, seed: 1 }); // Float32Array, mono, 48 kHz
```

`meta.voices` listet die Pads. Die Anschlagstärke steuert nur den Pegel.

## Pads

| Pad | Name | Quelldatei |
| --- | --- | --- |
| `kick` | Kick | `KICK7D5P5C.wav` |
| `kickLong` | Kick lang | `KICK9D5P5C.wav` |
| `snare` | Snare | `SNARE9D5P5S.wav` |
| `clap` | Clap | `CLAP4PCM.wav` |
| `claves` | Claves | `CLAVES5PCM.wav` |
| `agogo` | Agogo | `AGOGO5PCM.wav` |
| `hihatClosed` | Hi-Hat zu | `CLHAT7G2D.wav` |
| `hihatOpen` | Hi-Hat offen | `OPHAT6G7D.wav` |
| `tomLow` | Tom tief | `LOTOM7D5P.wav` |
| `tomHigh` | Tom hoch | `HITOM9D5P.wav` |
| `crash` | Crash | `CRASH4PCM.wav` |

## Herkunft und Lizenz

- Bibliothek: Korg Volca Beats Sample Pack (https://github.com/lukesnc/volca-beats)
- Urheber: lukesnc
- Lizenz: CC0 1.0 Universal (CC0-1.0), Namensnennung nicht verpflichtend
- Größe im Repo: 0,62 MB in `samples/analog-beats/`, Zonenkarte in `instruments/sampled/maps/analog-beats.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs analog-beats`
