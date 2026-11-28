# Besen-Schlagzeug (Swirly Drums)

`instruments/swirly-drums.mjs` spielt Swirly Drums, ein mit Besen gespieltes Jazz-Schlagzeug.

```js
import { render, meta } from './instruments/swirly-drums.mjs';
// meta.voices: ["kick","snare","hihatClosed","hihatPedal","tomLow","tomMid","tomHigh","crash","ride","brushStir","hihatHalf","hihatOpen"]
const hit = render({ voice: 'kick', velocity: 0.8, seed: 1 });
```

| Pad | Klang | Stufen | Wechsel |
|---|---|---|---|
| `kick` | Kick | 2 | 2 |
| `snare` | Snare | 2 | 2 |
| `hihatClosed` | Hi-Hat zu | 2 | 2 |
| `hihatPedal` | Hi-Hat Pedal | 2 | 1 |
| `tomLow` | Tom tief | 2 | 1 |
| `tomMid` | Tom mittel | 2 | 1 |
| `tomHigh` | Tom hoch | 2 | 1 |
| `crash` | Crash | 2 | 1 |
| `ride` | Ride | 2 | 1 |
| `brushStir` | Besen kreisend | 1 | 2 |
| `hihatHalf` | Hi-Hat halb offen | 2 | 1 |
| `hihatOpen` | Hi-Hat offen | 2 | 1 |

Stufen sind die Velocity-Stufen, Wechsel die Zahl der Anschläge, die sich bei gleicher Stärke abwechseln (Round Robin).

## Aufnahme

Grundlage ist `Programs/Basic_kit.sfz`: Marching-Bassdrum, Snare, drei Toms, Hi-Hat, Crash und Ride, jeweils trocken und mit Raum (`wet`) zu gleichen Teilen gemischt. Dazu kommt `brushStir`, das Kreisen des Besens auf der Snare. Halb offene und offene Hi-Hat hängen im Original am Pedal-Controller und werden nach Dateinamen ergänzt.

## Aufbereitung

12 Pads mit zusammen 30 Stereo-Samples (4,8 MB). Kick, Snare, geschlossene Hi-Hat und der Besenkreis haben zwei Anschläge im Wechsel, die übrigen einen. Becken sind auf 1,4 bis 1,8 s gekürzt.

Die Zonenkarte steht in `instruments/sampled/maps/swirly-drums.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs swirly-drums`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Swirly Drums von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.swirly-drums. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/swirly-drums/README.md`.
