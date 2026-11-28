# Analog-Kit

Aufgenommen an einem analogen Nachbau der 808: kurze und lange Kick, Snare, Clap, Hi-Hats, zwei Toms und ein Becken. Etwas rauer als das 808-Kit.

Die Aufnahmen hat MckAudio an einem Behringer RD-6 gemacht, einem analogen Nachbau der 808. Die Dateien der Bibliothek sind nur nummeriert, die Auswahl folgt Länge und Klangfarbe. Behringer und RD-6 sind Marken ihres Inhabers, es besteht keine Verbindung zu ihm.

```js
import { render, meta } from './instruments/kit-analog.mjs';
const hit = await render({ voice: 'kick', velocity: 0.9, seed: 1 }); // Float32Array, mono, 48 kHz
```

`meta.voices` listet die Pads. Die Anschlagstärke steuert nur den Pegel.

## Pads

| Pad | Name | Quelldatei |
| --- | --- | --- |
| `kick` | Kick | `002.wav` |
| `kickLong` | Kick lang | `005.wav` |
| `snare` | Snare | `001.wav` |
| `clap` | Clap | `002.wav` |
| `hihatClosed` | Hi-Hat zu | `001.wav` |
| `hihatOpen` | Hi-Hat offen | `007.wav` |
| `tomLow` | Tom tief | `002.wav` |
| `tomHigh` | Tom hoch | `007.wav` |
| `crash` | Crash | `013.wav` |

## Herkunft und Lizenz

- Bibliothek: MckSamplePacks (https://github.com/MckAudio/MckSamplePacks)
- Urheber: MckAudio
- Lizenz: CC0 1.0 Universal (CC0-1.0), Namensnennung nicht verpflichtend
- Größe im Repo: 0,55 MB in `samples/kit-analog/`, Zonenkarte in `instruments/sampled/maps/kit-analog.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs kit-analog`
