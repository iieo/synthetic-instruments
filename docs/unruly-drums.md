# Schnarrendes Schlagzeug (Unruly Drums)

`instruments/unruly-drums.mjs` spielt Unruly Drums, ein Schlagzeug, bei dem jede Trommel einen Snareteppich trägt, auch die Bassdrum.

```js
import { render, meta } from './instruments/unruly-drums.mjs';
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

Grundlage ist `Programs/01-kit-sticks.sfz`: 20-Zoll-Bassdrum, 14-Zoll-Snare, Toms aus einer 22-, einer 14- und einer 13-Zoll-Snare, 14-Zoll-Hi-Hat, 16-Zoll-Crash und 20-Zoll-Ride, mit Stöcken gespielt. Nah- und Overhead-Mikrofone sind zusammengemischt. Beim tiefen Tom ist nur die saubere Variante dabei.

## Aufbereitung

13 Pads mit zusammen 32 Stereo-Samples (4,7 MB). Kick, Snare und geschlossene Hi-Hat haben zwei Anschläge im Wechsel, die übrigen Pads einen.

Die Zonenkarte steht in `instruments/sampled/maps/unruly-drums.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs unruly-drums`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Unruly Drums von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.unruly-drums. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/unruly-drums/README.md`.
