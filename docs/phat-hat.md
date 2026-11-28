# Riesen-Hi-Hat (The Hat With The Phat)

`instruments/phat-hat.mjs` spielt The Hat With The Phat, eine übergroße Hi-Hat aus zwei 20-Zoll-Ride-Becken.

```js
import { render, meta } from './instruments/phat-hat.mjs';
// meta.voices: ["hihatClosed","hihatTight","hihatPedal","hihatHalf","hihatSizzle","hihatOpen","hihatSplash","hihatBell"]
const hit = render({ voice: 'hihatClosed', velocity: 0.8, seed: 1 });
```

| Pad | Klang | Stufen | Wechsel |
|---|---|---|---|
| `hihatClosed` | Hi-Hat zu | 2 | 2 |
| `hihatTight` | Hi-Hat gepresst | 2 | 2 |
| `hihatPedal` | Hi-Hat Pedal | 2 | 2 |
| `hihatHalf` | Hi-Hat halb offen | 2 | 1 |
| `hihatSizzle` | Hi-Hat zischend | 2 | 1 |
| `hihatOpen` | Hi-Hat offen | 2 | 1 |
| `hihatSplash` | Hi-Hat Splash | 2 | 1 |
| `hihatBell` | Hi-Hat Glocke | 2 | 1 |

Stufen sind die Velocity-Stufen, Wechsel die Zahl der Anschläge, die sich bei gleicher Stärke abwechseln (Round Robin).

## Aufnahme

Die Bibliothek enthält die Hi-Hat in vielen Stellungen von gepresst bis offen, mit Bogen, Kante und Glocke angeschlagen, dazu Pedalklänge. Jede Aufnahme gibt es auch eine Oktave tiefer gerechnet (`_down`). Ausgewählt sind die Bogenschläge in sechs Stellungen, der Glockenschlag geschlossen und der Pedal-Splash, ohne die tiefer gerechneten Kopien.

## Aufbereitung

8 Pads mit zusammen 22 Stereo-Samples (3,4 MB). Geschlossene, gepresste Hi-Hat und Pedal haben zwei Anschläge im Wechsel. Die offene Hi-Hat ist auf 2,2 s gekürzt.

Die Zonenkarte steht in `instruments/sampled/maps/phat-hat.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs phat-hat`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer The Hat With The Phat von Karoryfer Lecolds, https://github.com/sfzinstruments/Karoryfer.TheHatWithThePhat. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2020 Karoryfer Lecolds. Details und Quelldateien in `samples/phat-hat/README.md`.
