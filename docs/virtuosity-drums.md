# Schlagzeug (Virtuosity)

`instruments/virtuosity-drums.mjs` spielt Virtuosity Drums, ein aufgenommenes Jazz-Schlagzeug mit Kick, Snare, Hi-Hat, zwei Toms, Ride und Crash.

```js
import { render, meta } from './instruments/virtuosity-drums.mjs';
// meta.voices: ["kick","snare","rim","crossstick","hihatClosed","hihatPedal","hihatHalf","hihatOpen","tomLow","tomHigh","ride","rideBell","crash"]
const hit = render({ voice: 'kick', velocity: 0.8, seed: 1 });
```

| Pad | Klang | Stufen | Wechsel |
|---|---|---|---|
| `kick` | Kick | 2 | 2 |
| `snare` | Snare | 2 | 2 |
| `rim` | Rimshot | 2 | 2 |
| `crossstick` | Cross-Stick | 2 | 2 |
| `hihatClosed` | Hi-Hat zu | 2 | 2 |
| `hihatPedal` | Hi-Hat Pedal | 2 | 2 |
| `hihatHalf` | Hi-Hat halb offen | 2 | 1 |
| `hihatOpen` | Hi-Hat offen | 2 | 1 |
| `tomLow` | Tom tief | 2 | 2 |
| `tomHigh` | Tom hoch | 2 | 2 |
| `ride` | Ride | 2 | 1 |
| `rideBell` | Ride-Glocke | 2 | 1 |
| `crash` | Crash | 2 | 1 |

Stufen sind die Velocity-Stufen, Wechsel die Zahl der Anschläge, die sich bei gleicher Stärke abwechseln (Round Robin).

## Aufnahme

Nur die Teile des Schlagzeugs, keine Zusatzpercussion. Kick, Snare, Rimshot und Cross-Stick mischen das Nahmikrofon mit dem Overhead-Paar (Overheads mit Faktor 0,8), Hi-Hat, Toms und Becken kommen nur von den Overheads. Die Auswahl geht nach den Dateinamen, nicht über eine SFZ-Datei.

Die Snare hat in der Bibliothek 36 Anschlagstufen ohne Round Robins. Genommen sind die Stufen 14 und 16 für leise und 30 und 32 für laute Schläge, die jeweils beiden wechseln sich ab. Rimshot, Cross-Stick und Toms sind ebenso fein abgestuft, dort dienen benachbarte Stufen als Wechsel. Kick und Hi-Hat haben eigene Round Robins.

## Aufbereitung

13 Pads mit zusammen 42 Stereo-Samples (9,5 MB). Die Klänge sind je nach Pad gekürzt, von 0,6 s (Cross-Stick, geschlossene Hi-Hat und Pedal) bis 3,2 s (Crash). Ride und Ride-Glocke sind auf 2,8 s gekürzt.

Die Zonenkarte steht in `instruments/sampled/maps/virtuosity-drums.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs virtuosity-drums`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Virtuosity Drums von Versilian Studios und Karoryfer Lecolds (Schlagzeug: Austin McMahon), https://github.com/sfzinstruments/virtuosity_drums. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/virtuosity-drums/README.md`.
