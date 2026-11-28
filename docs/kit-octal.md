# Techno-Kit (Octal)

Ein Kit für House und Techno mit vier Kicks (Punch, Sub, Deep, Tight), zwei Snares, Clap, Hi-Hats, Toms, Shaker, Blip, Tick, Riser und Rauschen. Das Octal-Projekt hat die Klänge per Code nach den Vorbildern 808 und 909 erzeugt, es sind keine Aufnahmen.

Die Klänge stammen aus dem Paket house-core des Projekts Octal, die Herkunft jeder Datei steht dort in LICENSES.md. Die Becken des Pakets fehlen hier, weil sie aus uzu-drumkit stammen und das Elektro-Kit (uzu) sie schon direkt enthält.

```js
import { render, meta } from './instruments/kit-octal.mjs';
const hit = await render({ voice: 'kick', velocity: 0.9, seed: 1 }); // Float32Array, mono, 48 kHz
```

`meta.voices` listet die Pads. Die Anschlagstärke steuert nur den Pegel. Pads mit mehreren Quelldateien wechseln je nach `seed` zwischen ihnen.

## Pads

| Pad | Name | Quelldatei |
| --- | --- | --- |
| `kick` | Kick | `punch-01.wav` |
| `kickSub` | Kick Sub | `sub-01.wav` |
| `kickDeep` | Kick Deep | `deep-01.wav` |
| `kickTight` | Kick Tight | `tight-01.wav` |
| `snare` | Snare | `snap-01.wav` |
| `snareBody` | Snare Body | `body-01.wav` |
| `clap` | Clap | `classic-01.wav`, `classic-02.wav` |
| `hihatClosed` | Hi-Hat zu | `closed-01.wav`, `closed-02.wav` |
| `hihatOpen` | Hi-Hat offen | `open-01.wav` |
| `tomLow` | Tom tief | `tom-01.wav` |
| `tomMid` | Tom mittel | `tom-02.wav` |
| `tomHigh` | Tom hoch | `tom-03.wav` |
| `shaker` | Shaker | `shaker-01.wav` |
| `blip` | Blip | `blip-01.wav` |
| `tick` | Tick | `tick-01.wav` |
| `riser` | Riser | `riser-01.wav` |
| `noise` | Rauschen | `noise-01.wav` |

## Herkunft und Lizenz

- Bibliothek: octal-samples (house-core) (https://github.com/octalmusic/octal-samples)
- Urheber: Octal (octalmusic)
- Lizenz: CC0 1.0 Universal (CC0-1.0), Namensnennung nicht verpflichtend
- Größe im Repo: 0,85 MB in `samples/kit-octal/`, Zonenkarte in `instruments/sampled/maps/kit-octal.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs kit-octal`
