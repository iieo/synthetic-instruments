# Schlagzeug (Big Rusty Drums)

`instruments/big-rusty-drums.mjs` spielt Big Rusty Drums, ein großes altes Schlagzeug mit 24-Zoll-Bassdrum und rostigen Becken.

```js
import { render, meta } from './instruments/big-rusty-drums.mjs';
// meta.voices: ["kick","snare","rim","crossstick","hihatClosed","hihatPedal","hihatOpen","tomLow","tomMid","tomHigh","crash","ride","rideBell"]
const hit = render({ voice: 'kick', velocity: 0.8, seed: 1 });
```

| Pad | Klang | Stufen | Wechsel |
|---|---|---|---|
| `kick` | Kick | 2 | 2 |
| `snare` | Snare | 2 | 2 |
| `rim` | Rimshot | 2 | 1 |
| `crossstick` | Cross-Stick | 2 | 1 |
| `hihatClosed` | Hi-Hat zu | 2 | 2 |
| `hihatPedal` | Hi-Hat Pedal | 2 | 1 |
| `hihatOpen` | Hi-Hat offen | 2 | 1 |
| `tomLow` | Tom tief | 2 | 1 |
| `tomMid` | Tom mittel | 2 | 1 |
| `tomHigh` | Tom hoch | 2 | 1 |
| `crash` | Crash | 2 | 1 |
| `ride` | Ride | 2 | 1 |
| `rideBell` | Ride-Glocke | 2 | 1 |

Stufen sind die Velocity-Stufen, Wechsel die Zahl der Anschläge, die sich bei gleicher Stärke abwechseln (Round Robin).

## Aufnahme

Grundlage ist `Programs/02-basic.sfz` mit Bassdrum, 14-Zoll-Snare, Toms in 18, 15 und 14 Zoll, 14-Zoll-Hi-Hat, 17-Zoll-Crash und 22-Zoll-Ride. Nahmikrofone und Overheads einer Region sind zu gleichen Teilen gemischt, so wie das Programm sie ohne Regler spielt.

## Aufbereitung

13 Pads mit zusammen 32 Stereo-Samples (4,6 MB). Kick, Snare und geschlossene Hi-Hat haben zwei Anschläge im Wechsel, die übrigen Pads einen. Becken sind auf 1,3 bis 1,8 s gekürzt.

Die Zonenkarte steht in `instruments/sampled/maps/big-rusty-drums.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs big-rusty-drums`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Big Rusty Drums von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.big-rusty-drums. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/big-rusty-drums/README.md`.
